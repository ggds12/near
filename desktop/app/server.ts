// NEAR on this computer, for the installed app: the compiled interface and the
// API on one local port. It runs in a process of its own.
import { createServer } from "node:http";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { compiled, security } from "../../server/pages.ts";
import { createApi } from "../../server/routes.ts";

declare const process: NodeJS.Process & {
  parentPort: {
    postMessage(value: unknown): void;
    on(event: "message", listener: () => void): void;
  };
};
const [home, dist, version] = process.argv.slice(2);

// A new version may change the database, so it starts from a copy.
const data = join(home, ".near", "workspace.sqlite");
const mark = join(home, ".near", "version");
const before = existsSync(mark) ? readFileSync(mark, "utf8") : "";
if (before !== version && existsSync(data)) {
  const folder = join(home, "backups");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const copy = join(folder, `${Date.now()}-before-${version}.sqlite`);
  const db = new DatabaseSync(data);
  db.prepare("VACUUM INTO ?").run(copy);
  db.close();
  for (const old of readdirSync(folder).sort().slice(0, -5))
    rmSync(join(folder, old));
}

const page = compiled(dist);
const api = createApi(home);
writeFileSync(mark, version);
const server = createServer((req, res) => {
  for (const [k, v] of Object.entries(security)) res.setHeader(k, v);
  const path = (req.url ?? "/").split("?")[0];
  if (path.startsWith("/api/")) {
    req.url = req.url!.slice(4);
    return void api.handle(req, res);
  }
  // Another site must not reach NEAR through a name that points here.
  if (!/^127\.0\.0\.1:\d+$/.test(req.headers.host ?? "")) {
    res.statusCode = 404;
    return void res.end("Not found");
  }
  page(path, req, res);
});

// The port stays the same between launches, because the browser keeps the
// theme and drafts per address. The next ones serve if another app has it.
let port = 5284;
server.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code !== "EADDRINUSE" || ++port > 5294) throw error;
  server.listen(port, "127.0.0.1");
});
server.on("listening", () => {
  api.sync();
  process.parentPort.postMessage({ port });
});
server.listen(port, "127.0.0.1");

process.parentPort.on("message", () => {
  api.stop();
  server.close();
  server.closeAllConnections();
  api.db.close();
  process.exit();
});
