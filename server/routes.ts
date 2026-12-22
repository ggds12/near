import { setupInbox, receipts, acknowledge } from "./inbox.ts";
import { binary, download, upload } from "./files.ts";
import { history } from "./audit.ts";
import { assistant, localModel } from "./assistant.ts";
import { channelInfo, configure, deliver, sendTest } from "./channels.ts";
import { profiles, sendAvatar, sessionCount } from "./profile.ts";
import { runSchedules } from "./recurring.ts";
import {
  account,
  authentication,
  ApiError,
  firstRun,
  session,
  sessionKey,
  setupAccounts,
} from "./auth.ts";
import { membership, teamInfo, teamAction } from "./teams.ts";
import { teamRead, teamWrite } from "./teamData.ts";
import { liveUpdates } from "./live.ts";
import type { ViteDevServer } from "vite";
import { openStore, read, write, PERSONAL } from "./store.ts";
import {
  applySnapshot,
  connection,
  disconnect,
  fetchRepo,
  validRepo,
} from "./github.ts";
import type { IncomingMessage, ServerResponse } from "node:http";

async function body(req: IncomingMessage, limit: number) {
  let raw = "";
  req.setEncoding("utf8");
  for await (const part of req) {
    raw += part;
    if (raw.length > limit) throw new Error("Too large");
  }
  return JSON.parse(raw);
}
/** npm start and the tests: the API runs inside the Vite server. */
export function setup(server: ViteDevServer) {
  const api = createApi(server.config.root);
  server.httpServer?.once("listening", api.sync);
  server.httpServer?.once("close", () => {
    api.stop();
    api.db.close();
  });
  server.middlewares.use("/api", api.handle);
}
export function createApi(root: string) {
  const test = !!process.env.NEAR_TEST;
  const db = openStore(root, test);
  setupAccounts(db);
  setupInbox(db);
  const auth = authentication(db);
  const profile = profiles(db);
  const live = liveUpdates(db);
  let syncing = false,
    stopped = false,
    failure = "";
  async function sync(repo: string) {
    if (syncing || stopped) return;
    syncing = true;
    try {
      const snap = await fetchRepo(repo);
      if (!stopped) {
        applySnapshot(db, snap);
        live.publish();
      }
      failure = "";
    } catch (e) {
      failure = e instanceof Error ? e.message : "Sync failed";
    } finally {
      syncing = false;
    }
  }
  function tick() {
    if (stopped || test) return;
    const current = connection(db);
    if (current) void sync(current.repo);
  }
  function recurring() {
    if (!stopped && runSchedules(db)) live.publish();
  }
  const helper = assistant(() => (test ? undefined : localModel(root)));
  let posting = false;
  const courier = setInterval(async () => {
    if (posting || stopped || test) return;
    posting = true;
    try {
      await deliver(db, fetch, () => stopped);
    } catch {
      // Never log the error. It could include the webhook address.
      console.error("NEAR could not process a channel notification.");
    } finally {
      posting = false;
    }
  }, 2000);
  const scheduler = setInterval(recurring, 60000);
  recurring();
  const timer = setInterval(tick, 120000);
  function stop() {
    stopped = true;
    clearInterval(timer);
    clearInterval(scheduler);
    clearInterval(courier);
    live.close();
  }
  async function handle(req: IncomingMessage, res: ServerResponse) {
    function send(status: number, value: unknown = {}) {
      res.statusCode = status;
      res.end(JSON.stringify(value));
    }
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    const host = req.headers.host ?? "";
    if (
      !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host) ||
      req.headers["sec-fetch-site"] === "cross-site"
    )
      return send(403);
    const url = new URL(req.url || "/", "http://localhost");

    const info = () => ({
      connection: connection(db),
      syncing,
      error: failure,
    });
    try {
      const path = url.pathname;
      const key = sessionKey(req);
      const uploading = path === "/files" && req.method === "POST";
      const isGet = req.method === "GET";
      if (
        !isGet &&
        (req.headers.origin !== "http://" + host ||
          req.headers["content-type"] !==
            (uploading ? "application/octet-stream" : "application/json"))
      )
        return send(403);
      if (isGet && path === "/health") return send(200, { service: "NEAR" });
      if (path === "/session" && req.method === "POST") {
        const result = await auth(req, res, await body(req, 4096));
        live.publish();
        return send(200, result);
      }
      if (!key && !isGet) return send(401);
      if (uploading && !account(db, key)) return send(401);
      const input = uploading
        ? await binary(req)
        : isGet
          ? null
          : await body(
              req,
              path === "/workspace" || path === "/inbox"
                ? 4000000
                : path === "/profile"
                  ? 130000
                  : 4096,
            );
      const user = account(db, key);
      if (isGet && path === "/session")
        return send(
          200,
          user ? session(db, user) : { user: null, first: firstRun(db) },
        );
      if (!user) return send(401, { error: "Sign in to continue." });
      if (
        req.headers["x-near-user"] &&
        req.headers["x-near-user"] !== String(user.id)
      )
        return send(401);
      if (isGet && path === "/avatar")
        return sendAvatar(
          db,
          user.id,
          Number(url.searchParams.get("user")),
          res,
        );
      if (path === "/profile") {
        if (isGet) return send(200, { sessions: sessionCount(db, user) });
        const result = await profile(user, key, input);
        if (stopped) return;
        live.publish();
        return send(200, result);
      }
      if (path === "/teams" && req.method === "POST") {
        const result = teamAction(db, user, input);
        live.publish();
        return send(200, result);
      }
      const teamId = Number(url.searchParams.get("team"));
      const team = teamId ? membership(db, teamId, user.id) : undefined;
      if (url.searchParams.has("team") && !team)
        return send(403, { error: "Team unavailable." });
      // The fictional workspace only exists for the automated tests.
      const fictional = !team && url.searchParams.get("space") === "demo";
      if (fictional && !test) return send(404, { error: "Not found." });
      const id = team?.id ?? (fictional ? user.demo : user.personal);
      if (path === "/inbox" && req.method === "POST") {
        const current = team ? teamRead(db, id, user.id) : read(db, id);
        const seen = acknowledge(
          db,
          id,
          user.id,
          current.data,
          team ? user.name : undefined,
          input,
        );
        live.inbox(id, user.id, seen);
        return send(200);
      }
      if (isGet && path === "/files")
        return download(db, id, user.id, url, res);
      if (uploading) {
        if (team?.role === "viewer") return send(403);
        return send(
          201,
          upload(db, id, user.id, url.searchParams.get("name") || "", input),
        );
      }
      if (isGet && path === "/teams" && team)
        return send(200, teamInfo(db, team));
      if (isGet && path === "/events") {
        if (Number(url.searchParams.get("user")) !== user.id) return send(401);
        return live.connect({
          key,
          user: user.id,
          workspace: id,
          team: !!team,
          res,
        });
      }
      if (isGet && path === "/history")
        return send(
          200,
          history(
            db,
            id,
            Number(url.searchParams.get("before")) || Number.MAX_SAFE_INTEGER,
            url.searchParams.get("kind") ?? "",
            (url.searchParams.get("find") ?? "").trim().slice(0, 120),
          ),
        );
      if (path === "/assistant") {
        if (isGet) return send(200, await helper.info());
        const { data } = team ? teamRead(db, id, user.id) : read(db, id);
        const answer = await helper.ask(data, input, user.name);
        if (!stopped) send(200, answer);
        return;
      }
      if (path === "/channels") {
        if (team ? team.role !== "owner" : id !== user.personal)
          return send(403, {
            error: team
              ? "Only the team owner can manage channels."
              : "Channels are available in personal and team workspaces.",
          });
        if (isGet) return send(200, channelInfo(db, id));
        if (input.action === "test") {
          if (test)
            return send(403, {
              error: "External connections disabled in tests.",
            });
          const result = await sendTest(
            db,
            id,
            user.name,
            input,
            fetch,
            () => stopped,
          );
          if (!stopped) send(200, result);
          return;
        }
        return send(200, configure(db, id, user.name, input));
      }
      if (req.method === "GET") {
        if (url.pathname === "/workspace") {
          if (req.headers["if-none-match"]) {
            const rev = db
              .prepare("SELECT rev FROM workspace WHERE id=?")
              .get(id)?.rev;
            if (req.headers["if-none-match"] === '"' + rev + '"') {
              res.writeHead(304);
              res.end();
              return;
            }
          }
          const current = team ? teamRead(db, id, user.id) : read(db, id);
          res.setHeader("ETag", '"' + current.rev + '"');
          return send(200, {
            ...current,
            workspaceId: id,
            seen: receipts(
              db,
              id,
              user.id,
              current.data,
              team ? user.name : undefined,
            ),
          });
        }
        if (url.pathname === "/github" && id === PERSONAL)
          return send(200, info());
        return send(404);
      }
      if (url.pathname === "/workspace" && req.method === "PUT") {
        const { rev, data, workspaceId } = input;
        if (workspaceId !== id)
          return send(409, { error: "Workspace changed." });
        if (team) {
          teamWrite(db, id, user, rev, data);
          live.publish();
          return send(200, teamRead(db, id, user.id));
        }
        if (
          !Number.isInteger(rev) ||
          ![
            "issues",
            "projects",
            "views",
            "people",
            "cycles",
            "labels",
            "documents",
            "initiatives",
            "read",
            "favorites",
          ].every((k) => Array.isArray(data[k]))
        )
          return send(400);
        try {
          const next = write(db, id, rev, data, undefined, user.id, user.name);
          live.publish();
          return send(200, { rev: next, data });
        } catch (e) {
          return send(String(e).includes("size limit") ? 413 : 409);
        }
      }
      if (
        url.pathname !== "/github" ||
        id !== PERSONAL ||
        req.method !== "POST"
      )
        return send(404);
      if (syncing)
        return send(409, {
          error: "A sync is running. Try again in a moment.",
        });
      const { action, repo } = input;
      const current = connection(db);
      if (action === "disconnect") {
        disconnect(db);
        live.publish();
        failure = "";
        return send(200, info());
      }
      if (action !== "sync" && action !== "connect") return send(400);
      if (action === "connect" && current)
        return send(409, { error: "Disconnect the current repository first." });
      const target = action === "sync" ? current?.repo : repo;
      if (typeof target !== "string" || !validRepo(target))
        return send(400, { error: "Enter a repository as owner/name." });
      if (test)
        return send(403, { error: "External connections disabled in tests." });
      await sync(target);
      if (!stopped) send(failure ? 502 : 200, info());
    } catch (e) {
      if (e instanceof ApiError) return send(e.status, { error: e.message });
      send(400, { error: "Invalid request." });
    }
  }
  return { db, handle, sync: tick, stop };
}
