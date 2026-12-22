import { readdirSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join } from "node:path";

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
export const security = {
  "Content-Security-Policy":
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};
/** Serves the compiled interface, on a server and in the installed app. */
export function compiled(dist: string) {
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
  const index = pages.get("/index.html");
  if (!index) throw new Error("Run npm run build first.");
  pages.set("/", index);
  return (path: string, req: IncomingMessage, res: ServerResponse) => {
    const page = pages.get(path);
    if (!page || (req.method !== "GET" && req.method !== "HEAD")) {
      res.statusCode = 404;
      return void res.end("Not found");
    }
    res.setHeader("Content-Type", page.type);
    res.setHeader("Content-Length", page.body.length);
    res.setHeader(
      "Cache-Control",
      path.startsWith("/assets/")
        ? "public, max-age=31536000, immutable"
        : "no-cache",
    );
    res.end(req.method === "HEAD" ? undefined : page.body);
  };
}
