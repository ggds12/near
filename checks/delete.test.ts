import test from "node:test";
import assert from "node:assert/strict";
import { setupAccounts } from "../server/auth.ts";
import { openStore, PERSONAL, read, write } from "../server/store.ts";
import { teamWrite } from "../server/teamData.ts";
import {
  demo,
  emptyWorkspace,
  newIssue,
  nextId,
  removeIssue,
  type Workspace,
} from "../src/workspace.ts";

const [c1, r1, r2] = [1, 2, 3].map(() => crypto.randomUUID());
const three = (): Workspace => ({
  ...demo(),
  customers: [{ id: c1, name: "Acme", email: "", notes: "" }],
  requests: [
    { id: r1, customer: c1, text: "One", issue: 3, created: "2026-01-01" },
    { id: r2, customer: c1, text: "Two", issue: 1, created: "2026-01-01" },
  ],
  read: [3],
  issues: [
    { ...newIssue(1), title: "A", parent: "3", blockedBy: "3" },
    {
      ...newIssue(2),
      title: "B",
      blockedBy: "3",
      otherBlockers: ["1"],
      duplicateOf: "3",
    },
    { ...newIssue(3), title: "C" },
  ],
});
test("deleting an issue clears every link and keeps its number", () => {
  const db = openStore("", true);
  const { rev } = read(db, PERSONAL);
  const next = write(db, PERSONAL, rev, three(), undefined, 1, "Ada");
  // Even a client that only drops the issue leaves a consistent workspace.
  const raw = read(db, PERSONAL).data;
  raw.issues = raw.issues.filter((i) => i.id !== 3);
  write(db, PERSONAL, next, raw, undefined, 1, "Ada");
  const { data } = read(db, PERSONAL);
  const [a, b] = data.issues;
  assert.deepEqual([a.parent, a.blockedBy], ["", ""]);
  assert.deepEqual(
    [b.blockedBy, b.otherBlockers, b.duplicateOf],
    ["1", undefined, undefined],
  );
  assert.deepEqual(
    data.requests?.map((r) => r.id),
    [r2],
  );
  assert.deepEqual(data.read, []);
  assert.equal(nextId(data), 4);
  assert.deepEqual(
    removeIssue(three(), 3).issues.map((i) => i.id),
    [1, 2],
  );
  const log = db
    .prepare("SELECT * FROM audit ORDER BY id DESC LIMIT 3")
    .all()
    .map((r) => JSON.stringify(r));
  assert.ok(log.some((r) => r.includes("NEA-3") && r.includes("Removed")));
  db.close();
});
test("a team deletes one issue at a time and viewers none", () => {
  const db = openStore("", true);
  setupAccounts(db);
  db.exec(`INSERT INTO workspace VALUES(10,0,'${JSON.stringify(emptyWorkspace())}');
    INSERT INTO teams(id,name) VALUES(10,'Team');
    INSERT INTO accounts VALUES(1,'Ada','a@example.test','x','x',2,1),(2,'Bia','b@example.test','x','x',10,10);
        INSERT INTO memberships(team,account,role,prefs) VALUES(10,1,'editor','{"read":[],"favorites":[]}'),(10,2,'viewer','{"read":[],"favorites":[]}');
`);
  const users = db
    .prepare("SELECT * FROM accounts ORDER BY id")
    .all() as never[];
  const start = write(db, 10, 0, { ...three(), read: [] });
  const without = (...ids: number[]) => {
    const { data } = read(db, 10);
    data.issues = data.issues.filter((i) => !ids.includes(i.id));
    return JSON.parse(JSON.stringify(data));
  };
  assert.throws(
    () => teamWrite(db, 10, users[1], start, without(3)),
    /Read-only/,
  );
  assert.throws(
    () => teamWrite(db, 10, users[0], start, without(2, 3)),
    /one issue at a time/,
  );
  const next = teamWrite(db, 10, users[0], start, {
    ...without(3),
    lastIssue: 0,
  });
  assert.equal(nextId(read(db, 10).data), 4);
  assert.equal(read(db, 10).data.issues.length, 2);
  assert.ok(next > start);
  db.close();
});
