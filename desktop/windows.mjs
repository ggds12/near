// The Windows app: a shortcut that starts the local server without a console,
// opens NEAR in its own Edge window and stops the server when it closes.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(import.meta.url);
const root = dirname(dirname(script));
const url = "http://127.0.0.1:5184/";
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** Where Edge and Chrome install themselves. Edge comes with Windows. */
export function browsers(env) {
  const roots = [
    env["ProgramFiles(x86)"],
    env.ProgramFiles,
    env.LOCALAPPDATA,
  ].filter(Boolean);
  return [
    ...(env.NEAR_BROWSER ? [env.NEAR_BROWSER] : []),
    ...[
      "Microsoft/Edge/Application/msedge.exe",
      "Google/Chrome/Application/chrome.exe",
    ].flatMap((file) => roots.map((r) => join(r, file))),
  ];
}

// Values travel in the environment, so no path is ever parsed as a command.
function powershell(command, env) {
  return spawnSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", command],
    { env: { ...process.env, ...env }, encoding: "utf8", windowsHide: true },
  );
}

export function install() {
  const result = powershell(
    `$ErrorActionPreference = 'Stop'
    $shell = New-Object -ComObject WScript.Shell
    foreach ($place in 'Desktop', 'Programs') {
      $path = Join-Path ([Environment]::GetFolderPath($place)) 'NEAR.lnk'
      $link = $shell.CreateShortcut($path)
      $link.TargetPath = Join-Path $env:SystemRoot 'System32\\conhost.exe'
      $link.Arguments = '--headless "' + $env:NEAR_NODE + '" "' + $env:NEAR_SCRIPT + '"'
      $link.WorkingDirectory = $env:NEAR_ROOT
      $link.IconLocation = $env:NEAR_ICON
      $link.Description = 'NEAR'
      $link.Save()
      Write-Output $path
    }`,
    {
      NEAR_NODE: process.execPath,
      NEAR_SCRIPT: script,
      NEAR_ROOT: root,
      NEAR_ICON: join(root, "public", "favicon.ico"),
    },
  );
  if (result.status !== 0) {
    console.error(result.stderr || "The shortcuts could not be created.");
    process.exit(1);
  }
  console.log("NEAR is on the Desktop and in the Start menu:");
  console.log(result.stdout.trim());
}

/** True for NEAR, false for nothing, and an error for another service. */
async function ready() {
  let health;
  try {
    health = await fetch(url + "api/health", {
      redirect: "error",
      signal: AbortSignal.timeout(2000),
    });
  } catch (error) {
    if (error.cause?.code === "ECONNREFUSED") return false;
    if (error.name === "TimeoutError") return false;
    throw error;
  }
  const body = await health.json().catch(() => ({}));
  if (body.service !== "NEAR")
    throw new Error(
      "Another service is using port 5184. Free the port and try again.",
    );
  return true;
}

async function open() {
  const browser = browsers(process.env).find((path) => existsSync(path));
  if (!browser) throw new Error("NEAR needs Microsoft Edge or Google Chrome.");
  let server;
  try {
    if (!(await ready())) {
      // The server exits when this pipe closes, even if this process crashes.
      server = spawn(process.execPath, [join(root, "start.mjs")], {
        cwd: root,
        env: { ...process.env, NEAR_DESKTOP: "1" },
        stdio: ["pipe", "ignore", "ignore"],
        windowsHide: true,
      });
      const deadline = Date.now() + 30000;
      while (!(await ready())) {
        if (server.exitCode !== null)
          throw new Error(
            "The local server exited during startup. Run npm start in the project folder for details.",
          );
        if (Date.now() > deadline)
          throw new Error("The local server did not respond. Try again.");
        await wait(200);
      }
    }
    // A profile of its own keeps this process alive until the window closes.
    const profile = join(
      process.env.LOCALAPPDATA ?? tmpdir(),
      "NEAR",
      "Window",
    );
    const view = spawn(
      browser,
      [
        "--app=" + url,
        "--user-data-dir=" + profile,
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-mode",
        "--window-size=1280,860",
      ],
      { stdio: "ignore" },
    );
    await new Promise((done, fail) => {
      view.once("error", fail);
      view.once("exit", done);
    });
  } finally {
    server?.stdin.end();
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === script)
  open().catch((error) => {
    console.error(error.message);
    // There is no console to read when NEAR starts from the shortcut.
    if (process.platform === "win32")
      powershell(
        "Add-Type -AssemblyName PresentationFramework; [void][Windows.MessageBox]::Show($env:NEAR_MESSAGE, 'NEAR')",
        { NEAR_MESSAGE: error.message },
      );
    process.exitCode = 1;
  });
