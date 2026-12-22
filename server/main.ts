// Production server: the compiled interface, the API and MCP on one port.
// HTTPS ends at the proxy in front of it.
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { firstRun } from "./auth.ts";
import { releaseBackup } from "./backup.ts";
import { cloud, origin } from "./config.ts";
import { createSetupCode } from "./invites.ts";
import { compiled, security } from "./pages.ts";
import { remoteMcp } from "./remote.ts";
import { createApi } from "./routes.ts";
import { dataDir } from "./store.ts";

if (!cloud) throw new Error("Set NEAR_ORIGIN, e.g. https://near.example.com");
const root = resolve(import.meta.dirname, "..");
const page = compiled(join(root, "dist"));
const headers = {
  ...security,
  ...(origin.startsWith("https:") && {
    "Strict-Transport-Security": "max-age=31536000",
  }),
};
// deploy/vertra.ts writes this file, to know when its release is the one answering.
const mark = join(root, "dist/release.txt");
const release = existsSync(mark) ? readFileSync(mark, "utf8").trim() : "";
if (release)
  try {
    const copy = await releaseBackup(dataDir(root), release);
    if (copy) console.log("Database copied to backups/" + copy);
  } catch (e) {
    console.error("NEAR could not copy the database before this release.", e);
  }
const api = createApi(root);
const mcp = remoteMcp(api.db);
const server = createServer(async (req, res) => {
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  const path = (req.url ?? "/").split("?")[0];
  try {
    if (path === "/healthz") {
      api.db.prepare("SELECT 1").get();
      res.setHeader("Cache-Control", "no-store");
      return void res.end(("ok " + release).trim());
    }
    if (path.startsWith("/api/")) {
      req.url = req.url!.slice(4);
      return await api.handle(req, res);
    }
    if (path === "/mcp") return await mcp(req, res);
    page(path, req, res);
  } catch (e) {
    console.error("NEAR could not answer a request.", e);
    if (!res.headersSent) res.statusCode = 500;
    res.end();
  }
});
server.requestTimeout = 120000;
server.listen(
  Number(process.env.PORT) || 8080,
  process.env.HOST || "127.0.0.1",
  () => {
    console.log("NEAR is ready for " + origin);
    if (firstRun(api.db))
      console.log(
        "Create the first account (works once, for 7 days): " +
          origin +
          "/#invite=" +
          createSetupCode(api.db),
      );
    api.sync();
  },
);
function shutdown() {
  api.stop();
  server.close(() => {
    api.db.close();
    process.exit();
  });
  server.closeIdleConnections();
  setTimeout(() => server.closeAllConnections(), 5000).unref();
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
