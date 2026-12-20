import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { resolve } from "node:path";
import { newIssue } from "../src/workspace.ts";
import { openStore, read, write, PERSONAL } from "../server/store.ts";
import {
  applySnapshot,
  connection,
  disconnect,
  validRepo,
  type Snapshot,
} from "../server/github.ts";

function setup() {
  const db = openStore(".", true);
  const { data } = read(db);
  data.issues = [1, 10, 11, 12, 13, 14].map(newIssue);
  data.issues[3].archived = true;
  data.issues[4].status = "Canceled";
  data.issues[5].status = "Done";
  write(db, PERSONAL, 0, data);
  const snap: Snapshot = {
    repo: "example/one",
    account: "example",
    limited: false,
    pulls: [],
    branches: [
      {
        name: "feature/nea-1-ui",
        target: { oid: "123456789", messageHeadline: "Fix UI" },
      },
    ],
  };
  const get = (id = 1) => read(db).data.issues.find((i) => i.id === id)!;
  const pr: Snapshot["pulls"][number] = {
    number: 42,
    title: "Update UI",
    headRefName: "feature/nea-1-ui",
    isCrossRepository: false,
    state: "OPEN",
    isDraft: false,
    reviewDecision: null,
  };
  return { db, snap, get, pr };
}
test("branch, review, change request, merge and idempotent resync", () => {
  const { db, snap, get, pr } = setup();
  const sync = () => applySnapshot(db, snap);
  sync();
  assert.equal(get().status, "In Progress");
  assert.equal(get(10).status, "Todo");
  const rev = read(db).rev;
  sync();
  assert.equal(read(db).rev, rev);
  snap.pulls = [pr];
  sync();
  assert.equal(get().status, "In Review");
  pr.reviewDecision = "CHANGES_REQUESTED";
  sync();
  assert.equal(get().status, "In Progress");
  pr.reviewDecision = "APPROVED";
  sync();
  assert.equal(get().status, "In Review");
  pr.state = "MERGED";
  sync();
  assert.equal(get().status, "Done");
  assert.equal(get().github?.links[0].path, "pull/42");
  assert.equal(get().activity.length, 5);
  assert.equal(read(db, 1).rev, 0);
  disconnect(db);
  assert.equal(connection(db), null);
  assert.equal(get().github, undefined);
  assert.equal(get().status, "Done");
  db.close();
});
test("manual override, draft, closed, multiple PRs and invalid targets", () => {
  const { db, snap, get, pr } = setup();
  const sync = () => applySnapshot(db, snap);
  pr.title = "NEA-10 NEA-12 NEA-13 NEA-14 NEA-11x";
  pr.isDraft = true;
  snap.pulls = [pr];
  sync();
  assert.equal(get(10).status, "In Progress");
  assert.equal(get(11).status, "Todo");
  assert.equal(get(12).status, "Todo");
  assert.equal(get(13).status, "Canceled");
  assert.equal(get(14).status, "Done");
  const { data, rev } = read(db);
  data.issues[0].status = "Backlog";
  write(db, PERSONAL, rev, data);
  snap.branches[0].target.oid = "cccccc";
  sync();
  assert.equal(get().status, "Backlog");
  pr.isDraft = false;
  sync();
  assert.equal(get().status, "In Review");
  snap.pulls.push({ ...pr, number: 44, state: "MERGED" });
  sync();
  assert.equal(get().status, "In Review");
  snap.pulls.pop();
  pr.state = "CLOSED";
  sync();
  assert.notEqual(get().status, "Done");
  assert.throws(() => applySnapshot(db, { ...snap, repo: "other/repo" }));
  assert.throws(() => applySnapshot(db, { ...snap, account: "another" }));
  for (const bad of [
    "--foo/../",
    "a/..",
    "a/b/c",
    "a/b && echo",
    "user/name?x=0",
    "a/--x\n",
  ])
    assert.equal(validRepo(bad), false);
  db.close();
});
test("fork pull requests do not move tasks", () => {
  const { db, snap, get, pr } = setup();
  snap.branches = [];
  snap.pulls = [{ ...pr, isCrossRepository: true, state: "MERGED" }];
  applySnapshot(db, snap);
  assert.equal(get().status, "Todo");
  db.close();
});
test("MCP over stdio supports real reads and guarded writes in memory", async () => {
  const client = new Client({ name: "integration-test", version: "1" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [resolve("server/mcp.ts"), "--memory"],
  });
  await client.connect(transport);
  try {
    const tools = await client.listTools();
    assert.equal(tools.tools.length, 8);
    async function call(
      name: string,
      args: Record<string, unknown>,
      error = false,
    ) {
      const value = await client.callTool({ name, arguments: args });
      const text = (value.content as { text: string }[])[0].text;
      assert.equal(Boolean(value.isError), error, text);
      return error ? text : JSON.parse(text);
    }
    const initial = await call("near_workspace", {});
    assert.equal(initial.revision, 0);
    await call("near_create_project", { revision: 0, name: "QA" });
    await call("near_create_issue", { revision: 0, title: "Stale" }, true);
    await call(
      "near_create_issue",
      { revision: 1, title: "First", project: "Missing" },
      true,
    );
    await call("near_create_issue", {
      revision: 1,
      title: "First",
      project: "QA",
    });
    await call("near_create_issue", {
      revision: 2,
      title: "Next",
      blockedBy: 1,
    });
    await call("near_update_issue", { revision: 3, id: 1, blockedBy: 2 }, true);
    await call(
      "near_update_issue",
      { revision: 3, id: 1, status: "Oops" },
      true,
    );
    await call("near_update_issue", {
      revision: 3,
      id: 1,
      status: "In Review",
    });
    await call("near_comment", { revision: 4, id: 1, text: "Review please" });
    const { issue } = await call("near_get_issue", { id: 1 });
    assert.equal(issue.status, "In Review");
    assert.equal(issue.activity.at(-1).comment, true);
    assert.equal((await call("near_list_issues", { query: "NEA-1" })).total, 1);
  } finally {
    await client.close();
  }
});

test("review fallback works without a protected branch", () => {
  const { db, snap, get, pr } = setup();
  snap.pulls = [pr];
  applySnapshot(db, snap);
  assert.equal(get().status, "In Review");
  pr.latestReviews = { nodes: [{ state: "CHANGES_REQUESTED" }] };
  applySnapshot(db, snap);
  assert.equal(get().status, "In Progress");
  db.close();
});
