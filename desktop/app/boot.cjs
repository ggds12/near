// The fixed part of the installed app. It starts the newest NEAR on this
// computer: the one that came with the installer or one downloaded later.
// Raise `shell` when an update needs a new installer, such as a new Electron.
const { app, dialog } = require("electron");
const fs = require("node:fs");
const { join } = require("node:path");
const shell = 1;

app.setName("NEAR");
app.setPath(
  "userData",
  process.env.NEAR_HOME || join(app.getPath("appData"), "NEAR"),
);
const home = app.getPath("userData");
const store = join(home, "versions");
const bundled = app.isPackaged
  ? join(process.resourcesPath, "payload")
  : join(__dirname, "out", "payload");
const file = join(store, "state.json");

function json(path) {
  try {
    return JSON.parse(fs.readFileSync(path, "utf8"));
  } catch {
    return {};
  }
}
function save(state) {
  fs.mkdirSync(store, { recursive: true });
  fs.writeFileSync(file + ".new", JSON.stringify(state));
  fs.renameSync(file + ".new", file);
}
const parts = (v) => v.split(".").map(Number);
function newer(a, b) {
  const [x, y] = [parts(a), parts(b)];
  const at = x.findIndex((n, i) => n !== y[i]);
  return at >= 0 && x[at] > y[at];
}
function choose() {
  const { bad = [] } = json(file);
  let best = { dir: bundled, ...json(join(bundled, "manifest.json")) };
  let names = [];
  try {
    names = fs.readdirSync(store);
  } catch {}
  for (const name of names) {
    if (!/^\d+\.\d+\.\d+$/.test(name) || bad.includes(name)) continue;
    const dir = join(store, name);
    const found = json(join(dir, "manifest.json"));
    if (found.version !== name || !(found.shell <= shell)) continue;
    if (newer(name, best.version)) best = { dir, ...found };
  }
  return best;
}
function reject(version) {
  const { bad = [] } = json(file);
  save({ bad: [...new Set([...bad, version])].slice(-20) });
}

if (!app.requestSingleInstanceLock()) app.exit();
else {
  let current = choose();
  // An update that never got its window up twice in a row is set aside.
  const { trying, tries = 0 } = json(file);
  if (trying === current.version && tries >= 2 && current.dir !== bundled) {
    reject(current.version);
    current = choose();
  }
  const fresh = json(file);
  save({
    ...fresh,
    trying: current.version,
    tries: fresh.trying === current.version ? (fresh.tries ?? 0) + 1 : 1,
  });
  try {
    require(join(current.dir, "app.cjs")).start({
      shell,
      home,
      store,
      dir: current.dir,
      version: current.version,
      isBad: (version) => (json(file).bad ?? []).includes(version),
      // The window is up: keep this version and forget the older ones.
      confirm() {
        save({
          bad: json(file).bad ?? [],
          good: current.version,
          pid: process.pid,
        });
        for (const name of fs.readdirSync(store))
          if (/^\d/.test(name) && newer(current.version, name))
            fs.rmSync(join(store, name), { recursive: true, force: true });
      },
    });
  } catch (error) {
    if (current.dir === bundled) {
      dialog.showErrorBox(
        "NEAR could not start",
        String(error?.stack ?? error),
      );
      app.exit(1);
    } else {
      reject(current.version);
      app.relaunch();
      app.exit();
    }
  }
}
