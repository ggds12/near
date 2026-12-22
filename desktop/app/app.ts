// The installed app: one window with a slim bar of its own and NEAR below it.
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeTheme,
  net,
  powerMonitor,
  session,
  shell as system,
  utilityProcess,
  WebContentsView,
  type MenuItemConstructorOptions,
  type UtilityProcess,
  type WebContents,
} from "electron";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { newer, notice, unpack, type Notice } from "./update.ts";

type Boot = {
  shell: number;
  home: string;
  store: string;
  dir: string;
  version: string;
  isBad(version: string): boolean;
  confirm(): void;
};
type Settings = {
  mode?: "local" | "server";
  server?: string;
  color?: string;
  bounds?: Electron.Rectangle;
  maximized?: boolean;
};
type Update = {
  status:
    "current" | "checking" | "downloading" | "ready" | "installer" | "offline";
  version?: string;
  notes?: string[];
  progress?: number;
};
const mac = process.platform === "darwin";
const bar = 36;
const marker = 'name="application-name" content="NEAR"';
// Tests may point to a feed on this computer, and nowhere else.
const local = process.env.NEAR_FEED;
const releases =
  local && /^http:\/\/127\.0\.0\.1:\d+$/.test(local)
    ? local
    : "https://github.com/ggds12/near/releases";

export function start(boot: Boot) {
  const file = join(boot.home, "app.json");
  let settings: Settings = {};
  try {
    settings = JSON.parse(readFileSync(file, "utf8"));
  } catch {}
  function remember(change: Settings) {
    settings = { ...settings, ...change };
    writeFileSync(file, JSON.stringify(settings));
  }

  let win: BrowserWindow;
  let page: WebContentsView;
  let screen: "choose" | "loading" | "error" | "near" = "loading";
  let message = "";
  let update: Update = { status: "current" };
  /** Only this address may load in the page. */
  let origin = "";
  let leaving = false;

  function paint() {
    if (!win || win.isDestroyed()) return;
    const base = settings.color ?? "#000000";
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(base.slice(i, i + 2), 16));
    const light = 0.2126 * r + 0.7152 * g + 0.0722 * b > 128;
    nativeTheme.themeSource = light ? "light" : "dark";
    win.setBackgroundColor(base);
    if (!mac)
      win.setTitleBarOverlay({
        color: base,
        symbolColor: light ? "#1b1b1d" : "#e6e6ea",
        height: bar,
      });
    page.setVisible(screen === "near");
    win.webContents.send("state", {
      screen,
      message,
      update,
      version: boot.version,
      server: settings.mode === "server" ? settings.server : "",
      base,
      light,
      mac,
    });
  }
  function show(next: typeof screen, text = "") {
    screen = next;
    message = text;
    paint();
  }
  function layout() {
    const [width, height] = win.getContentSize();
    page.setBounds({ x: 0, y: bar, width, height: Math.max(0, height - bar) });
  }

  // NEAR on this computer.
  let server: UtilityProcess | undefined;
  function serve() {
    return new Promise<string>((done, fail) => {
      const extra = mac
        ? ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"]
        : [];
      const child = utilityProcess.fork(
        join(boot.dir, "server.mjs"),
        [boot.home, join(boot.dir, "dist"), boot.version],
        {
          serviceName: "NEAR server",
          stdio: "pipe",
          env: {
            ...process.env,
            // Apps opened from the Dock do not see the terminal's PATH.
            ...(extra.length && {
              PATH: [process.env.PATH, ...extra].filter(Boolean).join(":"),
            }),
            NEAR_ASSISTANT: join(process.resourcesPath, "assistant"),
            // These belong to a server and would change where the data lives.
            NEAR_ORIGIN: "",
            NEAR_DATA: "",
            NEAR_LIVE_PADDING: "",
          },
        },
      );
      server = child;
      let log = "";
      child.stderr?.on("data", (part) => (log = (log + part).slice(-2000)));
      child.once("message", ({ port }) => done("http://127.0.0.1:" + port));
      child.once("exit", () => {
        if (server === child) server = undefined;
        console.error(log);
        fail(new Error("NEAR could not open its data on this computer."));
        if (!leaving && screen === "near")
          show("error", "NEAR stopped on this computer.");
      });
    });
  }
  function stop() {
    return new Promise<void>((done) => {
      if (!server) return done();
      const child = server;
      server = undefined;
      child.once("exit", () => done());
      child.postMessage("stop");
      setTimeout(() => (child.kill(), done()), 3000);
    });
  }

  /** Accepts an address or a whole invitation link. */
  async function connect(text: string) {
    const typed = text.trim();
    let url: URL;
    try {
      url = new URL(/^https?:\/\//i.test(typed) ? typed : "https://" + typed);
    } catch {
      throw new Error("Enter an address like near.example.com.");
    }
    if (url.protocol !== "https:" && url.hostname !== "127.0.0.1")
      throw new Error("The address must start with https://.");
    let html = "";
    try {
      const answer = await net.fetch(url.origin + "/", {
        signal: AbortSignal.timeout(15000),
      });
      html = await answer.text();
    } catch {
      throw new Error("Could not reach " + url.host + ".");
    }
    if (!html.includes(marker))
      throw new Error("There is no NEAR at " + url.host + ".");
    return url;
  }
  async function open(hash = "") {
    show("loading");
    try {
      if (settings.mode === "server") origin = settings.server!;
      else origin = await serve();
      await page.webContents.loadURL(origin + "/" + hash);
      show("near");
      page.webContents.focus();
    } catch (error) {
      // NEAR may replace its own first page, which cancels this load.
      if ((error as { code?: string }).code === "ERR_ABORTED")
        return show("near");
      show(
        "error",
        settings.mode === "server"
          ? "Could not reach " + new URL(origin).host + "."
          : (error as Error).message,
      );
    }
  }

  async function unsaved() {
    if (screen !== "near") return false;
    const answer = page.webContents
      .executeJavaScript(
        "!!document.querySelector('.saving,.error,[data-editing],dialog[open]:not(.search)')",
      )
      .catch(() => false);
    return Promise.race([
      answer,
      new Promise<boolean>((done) => setTimeout(done, 1500, false)),
    ]);
  }
  /** Asks before losing work. True means go ahead. */
  async function discard(action: string) {
    if (!(await unsaved())) return true;
    win.show();
    const { response } = await dialog.showMessageBox(win, {
      type: "warning",
      message: action + " with an open editor or unsaved changes?",
      detail: "Changes that were not saved will be lost.",
      buttons: [action, "Cancel"],
      defaultId: 1,
      cancelId: 1,
    });
    return response === 0;
  }
  async function leave(again = false) {
    if (leaving || !(await discard(again ? "Restart" : "Quit"))) return;
    leaving = true;
    await stop();
    if (again) app.relaunch();
    app.quit();
  }
  async function move() {
    if (!(await discard("Leave"))) return;
    await stop();
    await page.webContents.loadURL("about:blank").catch(() => {});
    show("choose");
    win.webContents.focus();
  }

  // Updates download by themselves and wait for the person to restart.
  let checking = false;
  let last = 0;
  let pause = 60_000;
  function changed(next: Update) {
    update = next;
    paint();
  }
  async function get(path: string) {
    const answer = await net.fetch(releases + path, {
      cache: "no-store",
      signal: AbortSignal.timeout(300_000),
    });
    if (!answer.ok) throw new Error("GitHub answered " + answer.status);
    return answer;
  }
  async function download(release: Notice) {
    const news = { version: release.version, notes: release.notes };
    if (existsSync(join(boot.store, release.version, "manifest.json")))
      return changed({ status: "ready", ...news });
    changed({ status: "downloading", progress: 0, ...news });
    const answer = await get(`/download/v${release.version}/near-update.gz`);
    const size = Number(answer.headers.get("content-length"));
    const chunks: Uint8Array[] = [];
    let got = 0;
    let shown = 0;
    for await (const chunk of answer.body!) {
      chunks.push(chunk);
      got += chunk.length;
      if (got > 100_000_000) throw new Error("The download is too large.");
      if (size && got / size - shown > 0.05) {
        shown = got / size;
        changed({ status: "downloading", progress: shown, ...news });
      }
    }
    unpack(Buffer.concat(chunks), release, boot.store);
    changed({ status: "ready", ...news });
  }
  async function check(asked = false) {
    if (checking) return;
    checking = true;
    last = Date.now();
    const before = update;
    if (asked && before.status !== "ready") changed({ status: "checking" });
    try {
      const release = notice(
        await (await get("/latest/download/update.json")).json(),
      );
      pause = 60_000;
      const known = before.status === "ready" ? before.version! : boot.version;
      if (!newer(release.version, known) || boot.isBad(release.version))
        changed(before.status === "ready" ? before : { status: "current" });
      else if (release.shell > boot.shell)
        changed({
          status: "installer",
          version: release.version,
          notes: release.notes,
        });
      else await download(release);
    } catch (error) {
      console.error("NEAR could not check for updates.", error);
      pause = Math.min(pause * 2, 900_000);
      changed(before.status === "ready" ? before : { status: "offline" });
    } finally {
      checking = false;
    }
  }
  function act() {
    if (update.status === "ready") return void leave(true);
    if (update.status === "installer")
      return void system.openExternal(releases + "/latest");
    void check(true);
  }
  async function ask() {
    await check(true);
    const text = {
      current: "NEAR is up to date.",
      offline: "Could not check for updates.",
      ready: `NEAR ${update.version} is ready.`,
      installer: `NEAR ${update.version} needs a new installer.`,
      checking: "Checking for updates…",
      downloading: `Downloading NEAR ${update.version}…`,
    }[update.status];
    const more = {
      ready: "Restart now",
      installer: "Open download page",
    }[update.status as string];
    const { response } = await dialog.showMessageBox(win, {
      message: text,
      detail: "Installed version: " + boot.version,
      buttons: more ? [more, "Later"] : ["OK"],
      cancelId: more ? 1 : 0,
    });
    if (more && response === 0) act();
  }

  function outside(address: string) {
    if (/^(https?|mailto):/i.test(address)) void system.openExternal(address);
  }
  const inside = (address: string) =>
    !!origin && URL.canParse(address) && new URL(address).origin === origin;
  /** NEAR pages stay in the app. Everything else opens in the browser. */
  function guard(contents: WebContents) {
    const keep = (event: Electron.Event, address: string) => {
      if (inside(address) || address === "about:blank") return;
      event.preventDefault();
      outside(address);
    };
    contents.on("will-navigate", (e) => keep(e, e.url));
    contents.on("will-redirect", (e) => {
      if (e.isMainFrame && !inside(e.url)) e.preventDefault();
    });
    contents.setWindowOpenHandler(({ url }) => {
      if (inside(url))
        return {
          action: "allow",
          overrideBrowserWindowOptions: {
            title: "Attachment",
            width: 820,
            height: 620,
            autoHideMenuBar: true,
          },
        };
      outside(url);
      return { action: "deny" };
    });
    contents.on("did-create-window", (child) => guard(child.webContents));
    contents.on("will-prevent-unload", (event) => {
      if (leaving) return event.preventDefault();
      const answer = dialog.showMessageBoxSync(win, {
        type: "warning",
        message: "Leave with unsaved changes?",
        buttons: ["Leave", "Cancel"],
        defaultId: 1,
        cancelId: 1,
      });
      if (answer === 0) event.preventDefault();
    });
    contents.on("context-menu", (_, at) => {
      const items: MenuItemConstructorOptions[] = [
        ...at.dictionarySuggestions.map((word) => ({
          label: word,
          click: () => contents.replaceMisspelling(word),
        })),
        ...(at.isEditable
          ? ([{ role: "cut" }, { role: "copy" }, { role: "paste" }] as const)
          : at.selectionText
            ? ([{ role: "copy" }] as const)
            : []),
      ];
      if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
    });
  }

  function menu() {
    const zoom = (step: number) => () => {
      const now = page.webContents.getZoomFactor();
      page.webContents.setZoomFactor(
        step ? Math.min(2, Math.max(0.6, now + step)) : 1,
      );
    };
    const about: MenuItemConstructorOptions[] = [
      { label: "Check for Updates…", click: () => void ask() },
      { label: "Change Where NEAR Runs…", click: () => void move() },
    ];
    return Menu.buildFromTemplate([
      mac
        ? {
            label: "NEAR",
            submenu: [
              { role: "about" },
              ...about,
              { type: "separator" },
              { role: "hide" },
              { role: "hideOthers" },
              { type: "separator" },
              { role: "quit" },
            ],
          }
        : {
            label: "NEAR",
            submenu: [...about, { type: "separator" }, { role: "quit" }],
          },
      { role: "editMenu" },
      {
        label: "View",
        submenu: [
          {
            label: "Reload",
            accelerator: "CmdOrCtrl+R",
            click: () =>
              screen === "near" ? page.webContents.reload() : void open(),
          },
          {
            label: "Open in Browser",
            enabled: true,
            click: () => origin && outside(origin),
          },
          { type: "separator" },
          {
            label: "Actual Size",
            accelerator: "CmdOrCtrl+0",
            click: zoom(0),
          },
          { label: "Zoom In", accelerator: "CmdOrCtrl+=", click: zoom(0.1) },
          { label: "Zoom Out", accelerator: "CmdOrCtrl+-", click: zoom(-0.1) },
          { type: "separator" },
          { role: "togglefullscreen" },
        ],
      },
      { role: "windowMenu" },
    ]);
  }

  function create() {
    const pages = session.fromPartition("persist:near");
    // The page may copy to the clipboard. It gets no other permission.
    const allowed = (name: string) => name === "clipboard-sanitized-write";
    pages.setPermissionRequestHandler((_, name, answer) =>
      answer(allowed(name)),
    );
    pages.setPermissionCheckHandler((_, name) => allowed(name));
    win = new BrowserWindow({
      width: 1280,
      height: 860,
      ...settings.bounds,
      minWidth: 480,
      minHeight: 420,
      show: false,
      title: "NEAR",
      titleBarStyle: "hidden",
      trafficLightPosition: { x: 14, y: 11 },
      ...(!mac && { titleBarOverlay: { height: bar } }),
      backgroundColor: settings.color ?? "#000000",
      webPreferences: { preload: join(boot.dir, "preload.cjs") },
    });
    page = new WebContentsView({ webPreferences: { session: pages } });
    page.setBackgroundColor("#00000000");
    win.contentView.addChildView(page);
    guard(page.webContents);
    win.webContents.on("will-navigate", (event) => event.preventDefault());
    layout();
    win.on("resize", layout);
    win.on("focus", () => {
      if (screen === "near") page.webContents.focus();
      if (Date.now() - last > 20_000) void check();
    });
    if (settings.maximized) win.maximize();
    page.webContents.on("did-change-theme-color", (_, color) => {
      if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return;
      remember({ color });
      paint();
    });
    page.webContents.on("did-fail-load", (_, code, __, ___, main) => {
      if (main && code !== -3 && screen === "near")
        show("error", "The connection to NEAR was lost.");
    });
    page.webContents.on("render-process-gone", () => {
      if (!leaving) page.webContents.reload();
    });
    win.on("close", (event) => {
      remember({
        bounds: win.getNormalBounds(),
        maximized: win.isMaximized(),
      });
      if (leaving) return;
      event.preventDefault();
      // On a Mac the app stays in the Dock, so an accidental close loses nothing.
      if (mac) win.hide();
      else void leave();
    });
    win.once("ready-to-show", () => {
      win.show();
      boot.confirm();
    });
    return win.loadFile(join(boot.dir, "shell.html"));
  }

  const own = (event: Electron.IpcMainInvokeEvent) => {
    if (event.sender !== win.webContents) throw new Error("Not allowed");
  };
  ipcMain.handle("ready", (event) => (own(event), paint()));
  ipcMain.handle("update", (event) => (own(event), act()));
  ipcMain.handle("retry", (event) => (own(event), open()));
  ipcMain.handle("move", (event) => (own(event), move()));
  ipcMain.handle("menu", (event) => {
    own(event);
    Menu.getApplicationMenu()?.popup({ window: win, x: 8, y: bar });
  });
  ipcMain.handle("choose", async (event, address: unknown) => {
    own(event);
    if (typeof address !== "string") {
      remember({ mode: "local" });
      void open();
      return "";
    }
    try {
      const url = await connect(address);
      remember({ mode: "server", server: url.origin });
      void open(url.hash);
      return "";
    } catch (error) {
      return (error as Error).message;
    }
  });

  app.on("second-instance", () => {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });
  app.on("activate", () => win?.show());
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", (event) => {
    if (leaving) return;
    event.preventDefault();
    void leave();
  });
  void app.whenReady().then(async () => {
    app.setAboutPanelOptions({
      applicationName: "NEAR",
      applicationVersion: boot.version,
      version: "",
    });
    Menu.setApplicationMenu(menu());
    await create();
    if (settings.mode) void open();
    else show("choose");
    void check();
    powerMonitor.on("resume", () => void check());
    setInterval(() => {
      if (Date.now() - last >= pause) void check();
    }, 5000);
  });
}
