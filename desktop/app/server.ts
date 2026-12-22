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
import { extname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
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

const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};
// Only files listed here can be served, so no request path reaches the disk.
const pages = new Map<string, { type: string; body: Buffer }>();
for (const entry of readdirSync(dist, {
  recursive: true,
  withFileTypes: true,
})) {
  if (!entry.isFile()) continue;
  const path = join(entry.parentPath, entry.name);
  pages.set(path.slice(dist.length).replaceAll("\\", "/"), {
    type: types[extname(path)] ?? "application/octet-stream",
    body: readFileSync(path),
  });
}
pages.set("/", pages.get("/index.html")!);

const api = createApi(home);
writeFileSync(mark, version);
const server = createServer((req, res) => {
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  const path = (req.url ?? "/").split("?")[0];
  if (path.startsWith("/api/")) {
    req.url = req.url!.slice(4);
    return void api.handle(req, res);
  }
  const page = pages.get(path);
  // Another site must not reach NEAR through a name that points here.
  const local = /^127\.0\.0\.1:\d+$/.test(req.headers.host ?? "");
  if (!page || !local || (req.method !== "GET" && req.method !== "HEAD")) {
    res.statusCode = 404;
    return void res.end("Not found");
  }
  res.setHeader("Content-Type", page.type);
  res.setHeader("Cache-Control", "no-cache");
  res.end(req.method === "HEAD" ? undefined : page.body);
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
