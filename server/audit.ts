import type { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import type { Workspace } from "../src/workspace.ts";

export function setupLog(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT, space INTEGER NOT NULL, rev INTEGER, actor TEXT, at INTEGER, kind TEXT, subject TEXT, detail TEXT);
 CREATE INDEX IF NOT EXISTS history ON audit(space,id);`);
}
export function record(
  db: DatabaseSync,
  space: number,
  actor: string,
  kind: string,
  subject: string,
  detail: string,
  rev: number | null = null,
) {
  db.prepare(
    "INSERT INTO audit(space,rev,actor,at,kind,subject,detail) VALUES(?,?,?,?,?,?,?)",
  ).run(
    space,
    rev,
    actor,
    Date.now(),
    kind,
    subject.slice(0, 220),
    detail.slice(0, 900),
  );
}
export function history(
  db: DatabaseSync,
  space: number,
  before: number,
  kind = "",
  find = "",
) {
  return db
    .prepare(
      "SELECT id,rev,actor,at,kind,subject,detail FROM audit WHERE space=? AND id<? AND (?='' OR kind=?) AND (?='' OR instr(lower(subject||' '||actor||' '||detail),lower(?))>0) ORDER BY id DESC LIMIT 100",
    )
    .all(space, before, kind, kind, find, find);
}
const lists = {
  issues: "Issue",
  projects: "Project",
  documents: "Document",
  customers: "Customer",
  requests: "Request",
  people: "Member",
  templates: "Template",
  cycles: "Cycle",
  labels: "Label",
  views: "View",
  rules: "Rule",
  presets: "Report",
  initiatives: "Initiative",
} as const;
type Item = {
  id?: number | string;
  name?: string;
  title?: string;
  issue?: number;
};
function identity(i: Item) {
  return i.id ?? i.name;
}
// The shared record form also submits fields that a record type does not use.
const used: Partial<Record<keyof typeof lists, string[]>> = {
  projects: [
    "name",
    "description",
    "color",
    "initiative",
    "startDate",
    "targetDate",
    "icon",
    "content",
    "status",
    "lead",
    "members",
    "milestones",
    "links",
  ],
  documents: ["name", "body", "project", "icon", "files"],
  initiatives: ["name", "description", "targetDate", "owner"],
  cycles: ["name", "start", "end"],
  labels: ["name", "color"],
  people: ["name"],
};
const wording: Record<string, string> = {
  blockedBy: "blocked by",
  body: "content",
  completedOn: "completion date",
  otherLabels: "more labels",
  otherBlockers: "more blockers",
  duplicateOf: "duplicate of",
  due: "due date",
  files: "attachments",
  github: "GitHub links",
  repeat: "recurrence",
  sla: "SLA",
  trackSla: "SLA tracking",
  startDate: "start date",
  targetDate: "target date",
};
const detailed = [
  "status",
  "priority",
  "assignee",
  "project",
  "label",
  "cycle",
  "start",
  "end",
  "due",
  "startDate",
  "targetDate",
  "initiative",
  "archived",
  "triage",
  "enabled",
  "parent",
  "blockedBy",
  "otherLabels",
  "otherBlockers",
  "milestone",
  "lead",
  "duplicateOf",
  "title",
];
const show = (v: unknown) => String(v ?? "").slice(0, 90) || "None";
function changes(kind: keyof typeof lists, a: Item, b: Item) {
  const fields = used[kind] ?? [
    ...new Set([...Object.keys(a), ...Object.keys(b)]),
  ];
  const parts: string[] = [];
  for (const k of fields) {
    const x = Reflect.get(a, k) || undefined,
      y = Reflect.get(b, k) || undefined;
    if (isDeepStrictEqual(x, y)) continue;
    const title = wording[k] ?? k;
    if (k === "activity") {
      if (
        Array.isArray(y) &&
        y.slice(x?.length ?? 0).some((v: { comment?: boolean }) => v.comment)
      )
        parts.push("comment added");
    } else if (detailed.includes(k))
      parts.push(title + " · " + show(x) + " → " + show(y));
    else parts.push(title);
  }
  return parts.join(" · ");
}
export function recordRevision(
  db: DatabaseSync,
  space: number,
  rev: number,
  actor: string,
  old: Workspace,
  data: Workspace,
) {
  const add = (kind: string, name: string, detail: string) =>
    record(db, space, actor, kind, name, detail, rev);
  for (const key of Object.keys(lists) as (keyof typeof lists)[]) {
    const previous = new Map((old[key] ?? []).map((i) => [identity(i), i]));
    const subject = (i: Item) =>
      key === "issues"
        ? "NEA-" + i.id + " · " + i.title
        : (i.name ?? "NEA-" + i.issue);
    for (const i of data[key] ?? []) {
      const prior = previous.get(identity(i));
      const change = prior ? changes(key, prior, i) : "";
      if (!prior || change)
        add(lists[key], subject(i), prior ? "Updated · " + change : "Created");
      previous.delete(identity(i));
    }
    for (const i of previous.values()) add(lists[key], subject(i), "Removed");
  }
  if (old.teamIcon !== data.teamIcon)
    add("Settings", "Team icon", data.teamIcon ? "Updated" : "Removed");
  if (!isDeepStrictEqual(old.policy, data.policy))
    add("Settings", "Workflow and SLA", "Updated");
  db.prepare(
    "DELETE FROM audit WHERE space=? AND id <= (SELECT id FROM audit WHERE space=? ORDER BY id DESC LIMIT 1 OFFSET 5000)",
  ).run(space, space);
}
