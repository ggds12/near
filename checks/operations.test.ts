import test from "node:test";
import assert from "node:assert/strict";
import { newIssue, emptyWorkspace } from "../src/workspace.ts";
import { applyService } from "../server/operations.ts";
import { defaults, mentionParts, notice, slaInfo } from "../src/operations.ts";
import { openStore, write, read } from "../server/store.ts";
import { upload } from "../server/files.ts";
test("SLA uses server time, changing priority retains intake, closure freezes and reopening resumes", () => {
  const start = 1720000000000,
    h = 3600000;
  let before = emptyWorkspace();
  const data = emptyWorkspace();
  data.issues = [
    {
      ...newIssue(1),
      triage: true,
      priority: "Urgent",
      sla: { start: 0, hours: 42 },
    },
  ];
  const i = data.issues[0];
  applyService(before, data, start);
  assert.deepEqual(i.sla, { start, hours: 4 });
  assert.equal(slaInfo(i, start + 3.5 * h)?.state, "At risk");
  assert.equal(slaInfo(i, start + 5 * h)?.state, "Overdue");
  before = structuredClone(data);
  data.policy = { ...defaults, hours: { ...defaults.hours, Urgent: 24 } };
  applyService(before, data, start + 5 * h);
  assert.equal(i.sla?.hours, 4);
  before = structuredClone(data);
  i.status = "Done";
  applyService(before, data, start + 6 * h);
  assert.equal(i.triage, false);
  assert.equal(slaInfo(i, start + 8 * h)?.state, "Missed");
  before = structuredClone(data);
  i.status = "Todo";
  i.priority = "High";
  applyService(before, data, start + 7 * h);
  assert.deepEqual(i.sla, { start, hours: 12 });
  before = structuredClone(data);
  i.status = "Done";
  applyService(before, data, start + 8 * h);
  assert.equal(slaInfo(i, start + 80 * h)?.state, "Met");
});
test("mentions handle full names, literal punctuation, email and targeted inbox", () => {
  const db = emptyWorkspace();
  db.people = [{ name: "Ana" }, { name: "Ana M." }, { name: "A+B" }];
  assert.deepEqual(mentionParts("@Ana M. @A+B! mail@Ana", db.people), [
    "",
    "@Ana M.",
    " ",
    "@A+B",
    "! mail@Ana",
  ]);
  const i = newIssue(1);
  i.activity.push({
    comment: true,
    text: "@Ana M. can you test?",
    author: "A+B",
    date: "2026-01-01",
  });
  assert.equal(notice(i, db, "Ana", true), undefined);
  assert.match(notice(i, db, "Ana M.", true)!.label, /Mentioned/);
});
test("attachment drafts and references are scoped, transactional and cleaned on last detach", () => {
  const db = openStore("", true);
  try {
    const data = emptyWorkspace();
    const file = upload(db, 2, 1, "demo.txt", Buffer.from("demo"));
    data.issues = [{ ...newIssue(1), files: [file] }];
    assert.throws(() => write(db, 2, 0, data, undefined, 2));
    assert.throws(() => write(db, 1, 0, data, undefined, 1));
    assert.equal(read(db, 2).rev, 0);
    data.documents = [{ name: "Spec", body: "", project: "", files: [file] }];
    write(db, 2, 0, data, undefined, 1);
    data.issues[0].files = [];
    write(db, 2, 1, data);
    assert.equal(db.prepare("SELECT linked FROM uploads").get()?.linked, 1);
    data.documents = [];
    write(db, 2, 2, data);
    assert.equal(db.prepare("SELECT linked FROM uploads").get(), undefined);
  } finally {
    db.close();
  }
});
