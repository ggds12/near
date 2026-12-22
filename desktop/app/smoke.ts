// Uses the real app like a person would: first launch, data, an update, a
// restart and a broken update. Everything happens in a temporary folder.
//   node desktop/app/smoke.ts [installed executable] [screenshot folder]
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";

const here = import.meta.dirname;
const [installed, shots] = process.argv.slice(2);
const home = mkdtempSync(join(tmpdir(), "near-app-"));
const pack = JSON.parse(
  gunzipSync(readFileSync(join(here, "out/release/near-update.gz"))).toString(),
);
const { shell } = JSON.parse(atob(pack["manifest.json"]));

// A release feed on this computer.
let feed = { version: "0.0.0", file: Buffer.alloc(0) };
function publish(version: string, change: Record<string, string> = {}) {
  const files = {
    ...pack,
    "manifest.json": btoa(JSON.stringify({ version, shell })),
  };
  for (const [name, text] of Object.entries(change)) files[name] = btoa(text);
  feed = { version, file: gzipSync(JSON.stringify(files)) };
}
publish("0.0.0");
const releases = createServer((req, res) => {
  if (req.url === "/latest/download/update.json")
    return void res.end(
      JSON.stringify({
        version: feed.version,
        shell,
        sha256: createHash("sha256").update(feed.file).digest("hex"),
        notes: ["Fictional note"],
      }),
    );
  if (req.url === `/download/v${feed.version}/near-update.gz`)
    return void res.end(feed.file);
  res.statusCode = 404;
  res.end();
});
await new Promise<void>((ok) => releases.listen(0, "127.0.0.1", ok));
const { port } = releases.address() as { port: number };

const debug = 9341;
function launch() {
  const child = spawn(
    installed || createRequire(import.meta.url)("electron"),
    [...(installed ? [] : [here]), "--remote-debugging-port=" + debug],
    {
      stdio: "ignore",
      env: {
        ...process.env,
        NEAR_HOME: home,
        NEAR_FEED: "http://127.0.0.1:" + port,
      },
    },
  );
  child.on("error", (error) => {
    throw error;
  });
}
const until = async <T>(what: string, look: () => Promise<T>) => {
  const end = Date.now() + 30_000;
  let last: unknown;
  while (Date.now() < end) {
    try {
      const value = await look();
      if (value) return value;
    } catch (error) {
      last = error;
    }
    await new Promise((ok) => setTimeout(ok, 150));
  }
  throw new Error("Timed out: " + what + " " + String(last ?? ""));
};
type Target = { url: string; type: string; webSocketDebuggerUrl: string };
/** Sends one command to the app's bar (0) or to the NEAR page (1). */
async function send(page: 0 | 1, method: string, params: object) {
  const list: Target[] = await (
    await fetch(`http://127.0.0.1:${debug}/json/list`)
  ).json();
  const target = list.find((t) =>
    page
      ? t.url.startsWith("http://127.0.0.1:52")
      : t.url.endsWith("/shell.html"),
  );
  if (!target) throw new Error("No page " + page);
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  try {
    return await new Promise<any>((ok, fail) => {
      const late = setTimeout(() => fail(new Error("No answer")), 8000);
      socket.onopen = () =>
        socket.send(JSON.stringify({ id: 1, method, params }));
      socket.onerror = socket.onclose = () => fail(new Error("Closed"));
      socket.onmessage = ({ data }) => {
        clearTimeout(late);
        const { result, error } = JSON.parse(data);
        if (error || result.exceptionDetails)
          fail(new Error(JSON.stringify(error ?? result.exceptionDetails)));
        else ok(result);
      };
    });
  } finally {
    socket.close();
  }
}
const inside = async <T>(page: 0 | 1, expression: string): Promise<T> =>
  (
    await send(page, "Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    })
  ).result.value;
const bar = <T>(code: string) => inside<T>(0, code);
const near = <T>(code: string) => inside<T>(1, code);
const visible = (id: string) =>
  until(id, () => bar(`!document.getElementById("${id}").hidden`));
const status = (name: string) =>
  until("update " + name, () =>
    bar(`document.getElementById("update").dataset.status === "${name}"`),
  );
async function shot(name: string) {
  if (!shots) return;
  await new Promise((ok) => setTimeout(ok, 700));
  for (const [page, part] of [
    [0, "bar"],
    [1, "page"],
  ] as const) {
    const picture = await send(page, "Page.captureScreenshot", {}).catch(
      () => undefined,
    );
    if (picture)
      writeFileSync(
        join(shots, `${name}-${part}.png`),
        Buffer.from(picture.data, "base64"),
      );
  }
}
const state = () => {
  try {
    return JSON.parse(readFileSync(join(home, "versions/state.json"), "utf8"));
  } catch {
    return {};
  }
};
function running(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
/** Ends the app as a crash would. */
async function stop() {
  const { pid } = state();
  if (!pid || !running(pid)) return;
  process.kill(pid);
  await until("the app ends", async () => !running(pid));
}
const version = () => bar<string>(`document.getElementById("update").title`);
const inApp = (expression: string) => until(expression, () => near(expression));
const post = (path: string, body: object) =>
  `fetch(${JSON.stringify(path)}, { method: "POST", headers: { "Content-Type": "application/json" }, body: ${JSON.stringify(JSON.stringify(body))} }).then((r) => r.status)`;

try {
  launch();
  await visible("choose");
  await shot("choose");
  assert.match(
    await bar(`near.choose("127.0.0.1:1")`),
    /Could not reach/,
    "a wrong address explains itself",
  );
  await bar(`document.getElementById("local").click()`);
  await inApp(`!!document.querySelector("#auth-email")`);
  assert.equal(await near(`typeof window.near`), "undefined");
  assert.equal(
    await near(
      post("/api/session", {
        action: "register",
        name: "Ada Teste",
        email: "ada@example.test",
        password: "Only for this test 42",
      }),
    ),
    200,
  );
  await near(`location.reload()`).catch(() => {});
  await inApp(`!!document.querySelector("aside")`);
  await near(`localStorage.setItem("smoke", "kept")`);
  await status("current");
  await shot("near");
  console.log("ok first launch, account and page");

  publish("9.0.0");
  await bar(`near.update()`);
  await status("ready");
  await shot("ready");
  assert.match(await version(), /Restart to update to NEAR 9\.0\.0/);
  console.log("ok update downloaded, icon lit");

  // The button closes the app, which opens again in the new version.
  const before = state().pid;
  await bar(`document.getElementById("update").click()`).catch(() => {});
  await until("the app restarts", async () => state().good === "9.0.0");
  assert.notEqual(state().pid, before);
  await inApp(`!!document.querySelector("aside")`);
  assert.match(await version(), /Installed: 9\.0\.0/);
  assert.equal(await near(`localStorage.getItem("smoke")`), "kept");
  assert.equal(readdirSync(join(home, "backups")).length, 1);
  console.log("ok restarted in 9.0.0 with the account, settings and a backup");

  publish("9.0.1", { "app.cjs": "throw new Error('broken on purpose')" });
  await bar(`near.update()`);
  await status("ready");
  await stop();
  // It rejects the broken version and starts again by itself.
  launch();
  await until("the broken update is set aside", async () =>
    state().bad?.includes("9.0.1"),
  );
  await until(
    "the previous version is back",
    async () => state().good === "9.0.0" && running(state().pid),
  );
  await inApp(`!!document.querySelector("aside")`);
  assert.ok(existsSync(join(home, ".near/workspace.sqlite")));
  console.log("ok a broken update goes back to 9.0.0");
} finally {
  releases.close();
  await stop().catch(() => {});
  rmSync(home, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 300,
  });
}
process.exit();
