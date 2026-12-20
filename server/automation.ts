import { z } from "zod";
import {
  choices,
  actions,
  events,
  frequencies,
  latestOccurrence,
  nextDate,
  shift,
  type Rule,
} from "../src/planning.ts";
import {
  blockersOf,
  choose,
  labelsOf,
  closed,
  today,
  newIssue,
  type Workspace,
  type Issue,
} from "../src/workspace.ts";

export const isoOrBlank = z.union([z.iso.date(), z.literal("")]);
export const repeatSchema = z.object({
  frequency: z.enum(frequencies),
  next: z.iso.date().refine((d) => d >= "1900-01-01" && d < "9999-01-01"),
  anchor: z.number().int().min(1).max(31),
});
export const rulesSchema = z
  .array(
    z.object({
      id: z.string().min(1).max(80),
      name: z.string().trim().min(1).max(100),
      enabled: z.boolean(),
      event: z.enum(events),
      match: z.string(),
      project: z.string(),
      action: z.enum(actions),
      value: z.string(),
    }),
  )
  .max(100);
function triggered(
  rule: Rule,
  old: Issue | undefined,
  incoming: Issue,
  wasBlocked: boolean,
  isBlocked: boolean,
) {
  if (!rule.enabled || (rule.project && rule.project !== incoming.project))
    return false;
  const event = rule.event;
  if (event === "created") return !old;
  if (!old) return false;
  if (event === "unblocked")
    return wasBlocked && !isBlocked && !closed(incoming);
  if (event === "label" && rule.match)
    return (
      labelsOf(incoming).includes(rule.match) &&
      !labelsOf(old).includes(rule.match)
    );
  return incoming[event] !== old[event] && incoming[event] === rule.match;
}
function action(db: Workspace, rule: Rule, item: Issue, now: string) {
  const { action, value } = rule;
  if (action === "due") {
    if (!/^\d{1,3}$/.test(value)) return;
    const due = shift(now, Number(value));
    return !item.start || item.start <= due ? due : undefined;
  }
  if (!value && (action === "label" || action === "assignee")) return "";
  if (choices(db, action).includes(value)) return value;
}
// Evaluate a single snapshot, so an assignment made by a rule cannot recursively trigger others.
export function applyRules(before: Workspace, db: Workspace, now = today()) {
  const previous = new Map(before.issues.map((i) => [i.id, i]));
  const priorOpen = new Set(
    before.issues
      .filter((i) => !i.archived && !closed(i))
      .map((i) => String(i.id)),
  );
  const nextOpen = new Set(
    db.issues.filter((i) => !i.archived && !closed(i)).map((i) => String(i.id)),
  );
  const rules = rulesSchema.parse(db.rules ?? []);
  for (const issue of db.issues) {
    const old = previous.get(issue.id);
    if (issue.repeat) repeatSchema.parse(issue.repeat);
    if (!issue.archived) {
      const incoming = { ...issue };
      const applied = new Set<string>();
      for (const rule of rules) {
        if (
          applied.has(rule.action) ||
          !triggered(
            rule,
            old,
            incoming,
            !!old && blockersOf(old).some((b) => priorOpen.has(b)),
            blockersOf(incoming).some((b) => nextOpen.has(b)),
          )
        )
          continue;
        const value = action(db, rule, incoming, now);
        if (value === undefined) continue;
        applied.add(rule.action);
        if (
          rule.action === "label" && value
            ? labelsOf(issue).includes(value)
            : issue[rule.action] === value
        )
          continue;
        Object.assign(issue, choose(issue, rule.action, value));
        issue.activity.push({
          date: now,
          author: "Automation",
          text: rule.name + " · " + rule.action + " → " + (value || "None"),
        });
      }
    }
    // An imported issue keeps the completion date from its original tracker.
    if (!old && issue.external && issue.status === "Done") continue;
    if (issue.status !== "Done" || (old?.status === "Done" && !old.completedOn))
      delete issue.completedOn;
    else issue.completedOn = old?.status === "Done" ? old.completedOn : now;
  }
}
export function createOccurrences(db: Workspace, now: string) {
  let lastId = db.issues.reduce((high, i) => Math.max(i.id, high), 0);
  const copies: Issue[] = [];
  for (const issue of db.issues) {
    if (issue.archived || !issue.repeat || issue.status === "Canceled")
      continue;
    const repeat = issue.repeat;
    const due = latestOccurrence(repeat, now);
    if (!due) continue;
    const copy: Issue = {
      ...newIssue(++lastId),
      created: now,
      title: issue.title,
      description: issue.description,
      project: issue.project,
      priority: issue.priority,
      assignee: issue.assignee,
      label: issue.label,
      otherLabels: issue.otherLabels,
      milestone: issue.milestone,
      due,
      source: issue.id,
      creator: "Recurring issue",
      activity: [
        {
          date: now,
          author: "Automation",
          text: "Scheduled for " + due + " from NEA-" + issue.id,
        },
      ],
    };
    copies.push(copy);
    repeat.next = nextDate(due, repeat.frequency, repeat.anchor);
    issue.activity.push({
      date: now,
      author: "Automation",
      text: "Created NEA-" + copy.id + " for " + due,
    });
  }
  if (copies.length) db.issues.unshift(...copies);
  return copies.length;
}
