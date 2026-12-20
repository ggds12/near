import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore, read, write, PERSONAL } from "../server/store.ts";
import { runSchedules } from "../server/recurring.ts";
import { applySnapshot } from "../server/github.ts";
import { metrics, nextDate, csv, type Rule } from "../src/planning.ts";
import { newIssue, emptyWorkspace } from "../src/workspace.ts";
function rule(options: Partial<Rule> = {}): Rule {
  return {
    enabled: true,
    id: "id",
    name: "QA",
    event: "created",
    match: "",
    project: "",
    action: "priority",
    value: "High",
    ...options,
  };
}
test("rules apply once in order, respect scopes and never chain", () => {
  const db = openStore(".", true);
  try {
    const data = emptyWorkspace();
    data.rules = [
      rule({ project: "Not this one", value: "No priority" }),
      rule({ enabled: false, value: "Low" }),
      rule(),
      rule({ value: "Urgent" }),
      rule({ action: "due", value: "3" }),
      rule({
        event: "priority",
        match: "High",
        action: "status",
        value: "Done",
      }),
    ];
    data.issues = [{ ...newIssue(1), title: "One" }];
    write(db, PERSONAL, 0, data, "2028-02-27");
    const item = read(db).data.issues[0];
    assert.equal(item.priority, "High");
    assert.equal(item.status, "Todo");
    assert.equal(item.due, "2028-03-01");
    assert.equal(item.activity.length, 2);
    write(db, PERSONAL, 1, data, "2028-02-28");
    assert.deepEqual(read(db).data.issues[0], item);
  } finally {
    db.close();
  }
});
test("GitHub updates run status and unblock triggers. Only real completions acquire a date", () => {
  const db = openStore(".", true);
  try {
    const data = emptyWorkspace();
    data.rules = [
      rule({ event: "status", match: "Done", action: "label", value: "Bug" }),
      rule({ event: "unblocked", action: "assignee", value: "Me" }),
    ];
    data.issues = [
      { ...newIssue(1), title: "Prepare" },
      { ...newIssue(2), title: "Release", blockedBy: "1" },
    ];
    write(db, PERSONAL, 0, data);
    applySnapshot(db, {
      repo: "a/b",
      account: "a",
      limited: false,
      branches: [],
      pulls: [
        {
          number: 1,
          title: "NEA-1",
          headRefName: "feat/ui",
          isDraft: false,
          isCrossRepository: false,
          reviewDecision: null,
          state: "MERGED",
        },
      ],
    });
    const saved = read(db);
    assert.ok(saved.data.issues[0].completedOn);
    assert.equal(saved.data.issues[0].label, "Bug");
    assert.equal(saved.data.issues[1].assignee, "Me");
    saved.data.issues[0].status = "Todo";
    write(db, PERSONAL, saved.rev, saved.data);
    assert.equal(read(db).data.issues[0].completedOn, undefined);
  } finally {
    db.close();
  }
});
test("recurrence handles leap days, restarts, skipped months, independence and duplicate runs", () => {
  const db = openStore(".", true);
  try {
    const data = emptyWorkspace();
    data.rules = [rule()];
    data.issues = [
      {
        ...newIssue(1),
        title: "Payroll",
        status: "Done",
        blockedBy: "4",
        cycle: "C",
        repeat: { frequency: "Monthly", next: "2028-01-31", anchor: 31 },
      },
      {
        ...newIssue(2),
        title: "No copy",
        archived: true,
        repeat: { frequency: "Weekly", next: "2028-01-31", anchor: 31 },
      },
    ];
    write(db, PERSONAL, 0, data, "2028-01-15");
    assert.equal(runSchedules(db, "2028-01-30"), 0);
    assert.equal(runSchedules(db, "2028-01-31"), 1);
    assert.equal(runSchedules(db, "2028-01-31"), 0);
    let { data: updated } = read(db);
    assert.equal(updated.issues[1].repeat?.next, "2028-02-29");
    assert.equal(updated.issues[0].repeat, undefined);
    assert.equal(updated.issues[0].cycle, "");
    assert.equal(updated.issues[0].blockedBy, "");
    assert.equal(updated.issues[0].source, 1);
    assert.equal(updated.issues[0].status, "Todo");
    assert.equal(runSchedules(db, "2028-03-20"), 1);
    assert.equal(read(db).data.issues[0].due, "2028-02-29");
    assert.equal(read(db).data.issues[2].repeat?.next, "2028-03-31");
    assert.equal(runSchedules(db, "2028-09-01"), 1);
    assert.equal(read(db).data.issues[0].due, "2028-08-31");
    assert.equal(read(db).data.issues[0].priority, "High");
    assert.equal(read(db, 1).rev, 0);
    assert.equal(nextDate("2028-02-28", "Daily"), "2028-02-29");
    assert.equal(nextDate("2027-12-31", "Every two weeks"), "2028-01-14");
  } finally {
    db.close();
  }
});
test("metrics keep missing dates out of averages and neutralize CSV formulas", () => {
  const rows = [
    {
      ...newIssue(1),
      status: "Done",
      created: "2027-03-01",
      completedOn: "2027-03-04",
      due: "2027-03-04",
    },
    { ...newIssue(2), status: "Done" },
    { ...newIssue(3), status: "Canceled" },
    { ...newIssue(4), due: "2027-03-05", blockedBy: "5" },
    newIssue(5),
  ];
  const result = metrics(rows, rows, "2027-03-06");
  assert.equal(result.lead, 3);
  assert.equal(result.onTime.length, 1);
  assert.equal(result.percent, 50);
  assert.equal(result.blocked.length, 1);
  assert.equal(result.overdue.length, 1);
  assert.equal(
    csv([["=x", 'one,"two"', " +SUM(A1)"]]),
    '\ufeff"\'=x","one,""two""","\' +SUM(A1)"',
  );
});
