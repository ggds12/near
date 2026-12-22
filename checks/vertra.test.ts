import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { publish } from "../deploy/vertra.ts";
import { releaseBackup } from "../server/backup.ts";

type Case = {
  /** What happens to the new release after the upload. */
  release?: "starts" | "fails" | "silent";
  snapshot?: "ready" | "job" | "failed" | "denied";
  busy?: number;
  refuse?: boolean;
};
/** A Vertra Cloud and a NEAR site that exist only for one test. */
async function attempt(given: Case) {
  const steps: string[] = [],
    lines: string[] = [];
  let busy = given.busy ?? 0,
    running = "old",
    uploaded = "";
  let releases = [{ id: "r1", status: "active" }];
  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, "http://local");
    const path = req.method + " " + url.pathname;
    const reply = (status: number, value: unknown) => {
      res.statusCode = status;
      res.end(JSON.stringify(value));
    };
    if (url.pathname === "/healthz") {
      if (!running) return reply(502, {});
      return void res.end(running === "old" ? "ok" : "ok " + running);
    }
    const parts: Buffer[] = [];
    for await (const part of req) parts.push(part);
    if (
      req.headers.authorization !== "Bearer secret-key" ||
      url.searchParams.get("workspace_id") !== "w1"
    )
      return reply(401, { code: "API_KEY_INVALID" });
    if (path === "GET /v1/apps/a1/releases")
      return reply(200, { response: { data: releases } });
    if (path === "POST /v1/users/a1/snapshots") {
      assert.equal(url.searchParams.get("scope"), "applications");
      if (busy-- > 0) return reply(409, { code: "OPERATION_IN_PROGRESS" });
      steps.push("snapshot");
      if (given.snapshot === "denied")
        return reply(403, { code: "PLAN_NOT_ALLOWED", message: "private" });
      if (given.snapshot === "job" || given.snapshot === "failed")
        return reply(202, { response: { job_id: "j1" } });
      return reply(201, { response: { id: "s1" } });
    }
    if (path === "GET /v1/users/a1/snapshots/jobs/j1") {
      steps.push("job");
      const last = given.snapshot === "failed" ? "failed" : "ready";
      const status = steps.length > 2 ? last : "running";
      return reply(200, { response: { status } });
    }
    if (path === "POST /v1/apps/a1/files/upload") {
      steps.push("upload");
      uploaded = Buffer.concat(parts).toString();
      assert.equal(url.searchParams.get("restart"), "true");
      if (given.refuse) return reply(400, { code: "MAIN_FILE_NOT_FOUND" });
      const starts = (given.release ?? "starts") === "starts";
      running = starts ? "abc123" : "";
      releases = [
        { id: "r2", status: given.release === "fails" ? "failed" : "active" },
        { id: "r1", status: "superseded" },
      ];
      return reply(200, { response: {} });
    }
    if (path === "POST /v1/apps/a1/releases/r1/rollback") {
      steps.push("rollback");
      assert.deepEqual(JSON.parse(Buffer.concat(parts).toString()), {
        restore_environment: false,
      });
      running = "old";
      return reply(200, { response: { id: "r3" } });
    }
    reply(404, { code: "NOT_FOUND" });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const { port } = server.address() as { port: number };
  let error = "";
  try {
    await publish({
      api: "http://127.0.0.1:" + port,
      site: "http://127.0.0.1:" + port,
      key: "secret-key",
      app: "a1",
      workspace: "w1",
      release: "abc123",
      message: "feat: something",
      zip: Buffer.from("zip bytes"),
      pause: 5,
      limit: 400,
      log: (line) => lines.push(line),
    });
  } catch (e) {
    error = (e as Error).message;
  } finally {
    server.closeAllConnections();
    await new Promise((ok) => server.close(ok));
  }
  assert.doesNotMatch(lines.join() + error, /secret-key|private|127\.0/);
  return { steps, error, running, uploaded };
}

test("the site is published only after its snapshot", async () => {
  const done = await attempt({ busy: 2 });
  assert.equal(done.error, "");
  assert.deepEqual(done.steps, ["snapshot", "upload"]);
  assert.match(done.uploaded, /zip bytes/);
  assert.match(done.uploaded, /feat: something/);
  const slow = await attempt({ snapshot: "job" });
  assert.equal(slow.error, "");
  assert.deepEqual(slow.steps, ["snapshot", "job", "job", "upload"]);
});
test("without a snapshot nothing is sent", async () => {
  for (const snapshot of ["denied", "failed"] as const) {
    const done = await attempt({ snapshot });
    assert.match(done.error, /PLAN_NOT_ALLOWED|not finished/);
    assert.ok(!done.steps.includes("upload"));
    assert.equal(done.running, "old");
  }
});
test("a release that does not start gives way to the previous one", async () => {
  for (const release of ["fails", "silent"] as const) {
    const done = await attempt({ release });
    assert.match(done.error, /previous release is back/);
    assert.deepEqual(done.steps, ["snapshot", "upload", "rollback"]);
    assert.equal(done.running, "old");
  }
});
test("a refused upload leaves the site alone", async () => {
  const done = await attempt({ refuse: true });
  assert.match(done.error, /Nothing was published: MAIN_FILE_NOT_FOUND/);
  assert.deepEqual(done.steps, ["snapshot", "upload"]);
});

test("a new release copies the database once before opening it", async () => {
  const data = mkdtempSync(join(tmpdir(), "near-release-"));
  try {
    assert.equal(await releaseBackup(data, "r0"), undefined);
    const db = new DatabaseSync(join(data, "workspace.sqlite"));
    db.exec("CREATE TABLE note(text TEXT); INSERT INTO note VALUES('kept')");
    db.close();
    assert.equal(await releaseBackup(data, "r0"), undefined);
    const dir = join(data, "backups");
    for (const n of [1, 2, 3, 4, 5, 6, 7]) {
      assert.equal(await releaseBackup(data, "r" + n), `before-r${n}.sqlite`);
      assert.equal(await releaseBackup(data, "r" + n), undefined);
      await new Promise((ok) => setTimeout(ok, 20));
      if (n === 1) writeFileSync(join(dir, "near-2026-01-01.sqlite"), "");
    }
    assert.deepEqual(
      readdirSync(dir).sort(),
      [3, 4, 5, 6, 7]
        .map((n) => `before-r${n}.sqlite`)
        .concat("near-2026-01-01.sqlite"),
    );
    const copy = new DatabaseSync(join(dir, "before-r7.sqlite"), {
      readOnly: true,
    });
    assert.equal(copy.prepare("SELECT text FROM note").get()!.text, "kept");
    copy.close();
  } finally {
    rmSync(data, { recursive: true, force: true });
  }
});
