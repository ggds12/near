import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { demo, newIssue } from "../src/workspace.ts";
import { digest, setupAccounts } from "../server/auth.ts";
import { setupInbox } from "../server/inbox.ts";
import { migrate } from "../server/migrate.ts";
import { claimLink } from "../server/people.ts";
import { openStore, PERSONAL, read, write } from "../server/store.ts";
import { upload } from "../server/files.ts";

const port = 5187;
const origin = "http://127.0.0.1:" + port;
const password = "Only for this test 42";
const folder = mkdtempSync(join(tmpdir(), "near-cloud-"));
const source = join(folder, "old"),
  target = join(folder, "new");
const links: Record<string, string> = {};
let server: ChildProcess | undefined;
let teams: Record<string, number> = {};
let expected: { issues: number; documents: number };

type Reply = {
  status: number;
  cookie: string;
  headers: NodeJS.Dict<string | string[]>;
  // Test replies have many shapes.
  // eslint-disable-next-line
  json: any;
};
function call(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
    cookie?: string;
  } = {},
) {
  return new Promise<Reply>((ok, fail) => {
    const req = request(
      origin + path,
      {
        method: options.method ?? (options.body ? "POST" : "GET"),
        headers: {
          ...(options.body
            ? { origin, "content-type": "application/json" }
            : {}),
          ...(options.cookie ? { cookie: options.cookie } : {}),
          ...options.headers,
        },
      },
      (res) => {
        let text = "";
        res.on("data", (d) => (text += d));
        res.on("end", () => {
          let json;
          try {
            json = JSON.parse(text);
          } catch {}
          ok({
            status: res.statusCode!,
            headers: res.headers,
            cookie: res.headers["set-cookie"]?.[0] ?? "",
            json,
          });
        });
      },
    );
    req.on("error", fail);
    req.end(options.body ? JSON.stringify(options.body) : undefined);
  });
}
const enter = (input: object, address = "198.51.100.1") =>
  call("/api/session", {
    body: input,
    headers: { "x-forwarded-for": "10.0.0.1, " + address },
  });
const jar = (r: Reply) => r.cookie.split(";")[0];

before(async () => {
  // A personal database like the one on the original computer.
  process.env.NEAR_DATA = source;
  const db = openStore("");
  setupAccounts(db);
  setupInbox(db);
  db.prepare(
    "INSERT INTO accounts(name,email,salt,verifier,personal,demo) VALUES('Gus','gus@example.test','x','y',2,1)",
  ).run();
  const { rev, data } = read(db);
  Object.assign(data, {
    ...demo(),
    people: [{ name: "Ana" }, { name: "Clara" }],
    favorites: [],
  });
  data.issues = [1, 2, 3].map((id) => ({
    ...newIssue(id),
    title: "Issue " + id,
  }));
  data.issues[1].assignee = "Clara";
  const file = upload(db, PERSONAL, 1, "brief.txt", Buffer.from("brief"));
  data.issues[0].files = [file];
  write(db, PERSONAL, rev, data, undefined, 1, "Gus");
  expected = { issues: 3, documents: data.documents.length };
  db.close();

  const summary = await migrate(join(source, "workspace.sqlite"), target, {
    team: "Main",
    projects: ["Shared"],
    people: [
      { name: "Clara", role: "owner", teams: ["Main", "Shared"] },
      { name: "Bruno", role: "editor", teams: ["Shared"] },
    ],
  });
  assert.equal(summary.issues, expected.issues);
  assert.equal(summary.documents, expected.documents);
  assert.equal(summary.attachments, 1);

  process.env.NEAR_DATA = target;
  const next = openStore("");
  setupAccounts(next);
  for (const r of next.prepare("SELECT id,name FROM accounts").all())
    links[String(r.name)] = claimLink(next, Number(r.id), origin);
  teams = Object.fromEntries(
    next
      .prepare("SELECT id,name FROM teams")
      .all()
      .map((r) => [String(r.name), Number(r.id)]),
  );
  next.close();

  assert.ok(existsSync(resolve("dist/index.html")), "Run npm run build first");
  server = spawn(process.execPath, ["server/main.ts"], {
    env: {
      ...process.env,
      NEAR_ORIGIN: origin,
      NEAR_DATA: target,
      PORT: String(port),
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise<void>((ok, fail) => {
    server!.stdout!.once("data", () => ok());
    server!.once("exit", () => fail(new Error("Server stopped")));
  });
});
after(async () => {
  // Windows cannot remove a database that the server still has open.
  if (server && server.exitCode === null && server.signalCode === null) {
    const closed = new Promise((ok) => server!.once("exit", ok));
    server.kill();
    await closed;
  }
  rmSync(folder, { recursive: true, force: true });
});

test("the source database is left untouched", () => {
  const db = new DatabaseSync(join(source, "workspace.sqlite"), {
    readOnly: true,
  });
  assert.equal(db.prepare("SELECT count(*) n FROM teams").get()!.n, 0);
  assert.equal(
    JSON.parse(
      String(
        db.prepare("SELECT content FROM workspace WHERE id=2").get()!.content,
      ),
    ).issues.length,
    3,
  );
  db.close();
});

test("strangers see the sign-in page and nothing else", async () => {
  const page = await call("/");
  assert.equal(page.status, 200);
  assert.match(String(page.headers["content-security-policy"]), /default-src/);
  // The policy blocks inline scripts, so the page may only point to files.
  const html = await (await fetch(origin + "/")).text();
  const scripts = [...html.matchAll(/<script([^>]*)>([^<]*)/g)];
  assert.ok(scripts.length > 1);
  for (const [, attributes, code] of scripts) {
    assert.equal(code.trim(), "");
    const src = /src="([^"]+)"/.exec(attributes)![1];
    assert.equal((await call(src)).status, 200, src);
  }
  for (const path of [
    "/.near/workspace.sqlite",
    "/server/auth.ts",
    "/src/main.tsx",
    "/../package.json",
    "/%2e%2e/package.json",
    "/package.json",
  ])
    assert.equal((await call(path)).status, 404, path);
  assert.equal((await call("/api/workspace")).status, 401);
  assert.equal(
    (await call("/api/session", { headers: { host: "evil.test" } })).status,
    403,
  );
  assert.equal(
    (
      await call("/api/session", {
        body: { action: "logout" },
        headers: { origin: "https://evil.test" },
      })
    ).status,
    403,
  );
  const { json } = await call("/api/session");
  assert.deepEqual(json, { user: null, first: false, cloud: true });
});

test("accounts need an invitation and each person gets only their teams", async () => {
  const bruno = {
    action: "register",
    name: "Bruno",
    email: "bruno@example.test",
    password,
  };
  assert.equal((await enter(bruno)).status, 400);
  assert.equal((await enter({ ...bruno, code: "guess" })).status, 404);
  const joined = await enter({ ...bruno, code: links.Bruno });
  assert.equal(joined.status, 200);
  assert.match(joined.cookie, /^__Host-near_session=.*HttpOnly.*Secure/);
  assert.deepEqual(
    joined.json.teams.map((t: { name: string; role: string }) => [
      t.name,
      t.role,
    ]),
    [["Shared", "editor"]],
  );
  // The link works once.
  assert.equal(
    (await enter({ ...bruno, email: "x@example.test", code: links.Bruno }))
      .status,
    404,
  );
  const cookie = jar(joined);
  for (const path of [
    "workspace",
    "history",
    "files",
    "events",
    "teams",
    "github",
  ])
    assert.equal(
      (await call(`/api/${path}?team=${teams.Main}&user=3`, { cookie })).status,
      403,
      path,
    );
  const shared = `/api/workspace?team=${teams.Shared}`;
  const space = (await call(shared, { cookie })).json;
  assert.deepEqual(
    space.data.projects.map((p: { name: string }) => p.name),
    ["Shared"],
  );
  space.data.issues.push({ ...newIssue(1), title: "From Bruno" });
  assert.equal(
    (await call(shared, { method: "PUT", body: space, cookie })).status,
    200,
  );
  const invite = { action: "invite", team: teams.Shared, role: "viewer" };
  assert.equal(
    (await call("/api/teams", { body: invite, cookie })).status,
    403,
  );

  const clara = await enter({
    ...bruno,
    name: "Clara",
    email: "clara@example.test",
    code: links.Clara,
  });
  assert.deepEqual(
    clara.json.teams.map((t: { role: string }) => t.role),
    ["owner", "owner"],
  );
  const main = (
    await call(`/api/workspace?team=${teams.Main}`, { cookie: jar(clara) })
  ).json;
  assert.equal(main.data.issues[1].assignee, "Clara");
  assert.equal(main.data.issues[0].files[0].name, "brief.txt");
  assert.equal(
    (
      await call(`/api/workspace?team=${teams.Main}`, {
        method: "PUT",
        body: main,
        cookie: jar(clara),
      })
    ).status,
    200,
  );
  // A co-owner can invite, but only the original account picks repositories.
  assert.equal(
    (await call("/api/teams", { body: invite, cookie: jar(clara) })).status,
    200,
  );
  assert.equal(
    (
      await call(`/api/github?team=${teams.Main}`, {
        body: { action: "connect", repo: "a/b" },
        cookie: jar(clara),
      })
    ).status,
    403,
  );
});

test("a new link recovers an account and ends its old access", async () => {
  const login = {
    action: "login",
    email: "bruno@example.test",
    password,
  };
  const old = jar(await enter(login, "198.51.100.2"));
  assert.ok(old);
  process.env.NEAR_DATA = target;
  const db = openStore("");
  const { id } = db
    .prepare("SELECT id FROM accounts WHERE name='Bruno'")
    .get() as { id: number };
  const code = claimLink(db, id, origin);
  db.close();
  const next = {
    action: "register",
    name: "Bruno",
    email: login.email,
    password: "A different password",
    code,
  };
  assert.equal((await enter(next, "198.51.100.2")).status, 200);
  assert.equal((await call("/api/workspace", { cookie: old })).status, 401);
  assert.equal((await enter(login, "198.51.100.2")).status, 401);
});

test("repeated failures block the address, not the person", async () => {
  const wrong = {
    action: "login",
    email: "clara@example.test",
    password: "wrong password",
  };
  for (let i = 0; i < 6; i++)
    assert.equal((await enter(wrong, "203.0.113.9")).status, 401);
  assert.equal((await enter(wrong, "203.0.113.9")).status, 429);
  assert.equal(
    (await enter({ ...wrong, password }, "203.0.113.10")).status,
    200,
  );
});

test("MCP over HTTPS follows the permissions of its owner", async () => {
  const signed = await enter(
    {
      action: "login",
      email: "bruno@example.test",
      password: "A different password",
    },
    "198.51.100.3",
  );
  const cookie = jar(signed);
  const { json } = await call("/api/tokens", {
    body: { action: "create", name: "Laptop" },
    cookie,
  });
  assert.match(json.secret, /^near_/);
  const db = new DatabaseSync(join(target, "workspace.sqlite"), {
    readOnly: true,
  });
  assert.equal(
    db.prepare("SELECT digest FROM tokens").get()!.digest,
    digest(json.secret),
  );
  db.close();
  assert.equal((await call("/mcp", { body: {} })).status, 401);
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(origin + "/mcp"), {
      requestInit: { headers: { Authorization: "Bearer " + json.secret } },
    }),
  );
  const run = async (name: string, args: object) => {
    const r = await client.callTool({ name, arguments: { ...args } });
    return {
      error: !!r.isError,
      text: (r.content as { text: string }[])[0].text,
    };
  };
  const list = await run("near_list_issues", { workspace: "Shared" });
  const { revision, total } = JSON.parse(list.text);
  assert.equal(total, 1);
  assert.ok((await run("near_list_issues", { workspace: "Main" })).error);
  assert.ok((await run("near_list_issues", {})).error);
  const created = await run("near_create_issue", {
    workspace: "Shared",
    revision,
    title: "From an agent",
    project: "Shared",
  });
  assert.equal(created.error, false, created.text);
  assert.ok(
    (
      await run("near_create_issue", {
        workspace: "Shared",
        revision,
        title: "Stale",
      })
    ).error,
  );
  await client.close();
  await call("/api/tokens", {
    body: { action: "revoke", id: json.tokens[0].id },
    cookie,
  });
  assert.equal(
    (
      await call("/mcp", {
        body: {},
        headers: { authorization: "Bearer " + json.secret },
      })
    ).status,
    401,
  );
});

test("a verified daily backup opens on its own", () => {
  const dir = join(target, "backups");
  const [file] = readdirSync(dir);
  assert.match(file, /^near-\d{4}-\d\d-\d\d\.sqlite$/);
  const db = new DatabaseSync(join(dir, file), { readOnly: true });
  assert.equal(db.prepare("SELECT count(*) n FROM accounts").get()!.n, 3);
  db.close();
});

test("an empty server gives its first account only to who reads the log", async () => {
  const empty = mkdtempSync(join(tmpdir(), "near-first-"));
  const address = "http://127.0.0.1:5188";
  const child = spawn(process.execPath, [resolve("server/main.ts")], {
    env: {
      ...process.env,
      NEAR_DATA: empty,
      NEAR_ORIGIN: address,
      PORT: "5188",
      HOST: "127.0.0.1",
      NEAR_LIVE_PADDING: "1000",
    },
  });
  try {
    const link = await new Promise<string>((ok, fail) => {
      let log = "";
      child.stdout.on("data", (part) => {
        log += part;
        const found = log.match(/http\S+#invite=\S+/);
        if (found) ok(found[0]);
      });
      child.once("exit", () => fail(new Error("Server stopped: " + log)));
    });
    const register = (email: string, code?: string) =>
      fetch(address + "/api/session", {
        method: "POST",
        headers: { origin: address, "content-type": "application/json" },
        body: JSON.stringify({
          action: "register",
          name: "Olga",
          email,
          password,
          code,
        }),
      });
    assert.equal((await register("no@example.test")).status, 400);
    assert.equal((await register("no@example.test", "wrong")).status, 404);
    const first = await register("olga@example.test", link);
    assert.equal(first.status, 200);
    const { user } = (await first.json()) as {
      user: { id: number; primary: boolean };
    };
    assert.equal(user.primary, true);
    assert.equal((await register("two@example.test", link)).status, 404);

    // Every event is followed by the padding.
    const stream = await fetch(address + "/api/events?user=" + user.id, {
      headers: { cookie: first.headers.get("set-cookie")!.split(";")[0] },
    });
    const reader = stream.body!.getReader();
    let text = "";
    while (!/data: [^\n]*\n\n: {1000}\n\n/.test(text)) {
      const { value, done } = await reader.read();
      assert.ok(!done);
      text += new TextDecoder().decode(value);
    }
    await reader.cancel();
  } finally {
    child.kill();
    await new Promise((done) => child.once("exit", done));
    rmSync(empty, { recursive: true, force: true });
  }
});
