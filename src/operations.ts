import { type Issue, type Workspace, priorities } from "./workspace.ts";

export type Attachment = {
  id: string;
  name: string;
  size: number;
  type: string;
};
export type TaskDetail = {
  title: string;
  description: string;
  priority: string;
  status: string;
  milestone?: string;
  after: string[];
};
export type Template = {
  id: string;
  kind: "Issue" | "Project" | "Document";
  name: string;
  summary?: string;
  icon?: string;
  labels?: string[];
  project?: string;
  status?: string;
  milestones?: string[];
  // Extra data for tasks, matched by title.
  details?: TaskDetail[];
  title: string;
  description: string;
  priority: string;
  tasks: string[];
};
export type Customer = {
  id: string;
  name: string;
  email: string;
  notes: string;
};
export type RequestItem = {
  id: string;
  customer: string;
  text: string;
  issue: number;
  created: string;
};
export type Policy = {
  order: string[];
  names: Partial<Record<string, string>>;
  initial: string;
  hours: Record<string, number>;
};
export const defaults: Policy = {
  order: ["Backlog", "Todo", "In Progress", "In Review", "Done", "Canceled"],
  names: {},
  initial: "Todo",
  hours: Object.fromEntries(
    priorities.map((p, i) => [p, [72, 4, 12, 24, 72][i]]),
  ),
};
export function stage(db: Workspace, status: string) {
  return db.policy?.names[status] || status;
}
export function slaInfo(issue: Issue, now = Date.now()) {
  const sla = issue.sla;
  if (!sla) return;
  const deadline = sla.start + sla.hours * 3600000;
  const left = deadline - (sla.end ?? Math.max(now, sla.start));
  const late = left < 0;
  const amount = Math.ceil(Math.abs(left) / 60000);
  const duration =
    amount < 60
      ? amount + "m"
      : Math.floor(amount / 60) + "h " + (amount % 60) + "m";
  const state =
    issue.status === "Canceled"
      ? "Canceled"
      : sla.end
        ? late
          ? "Missed"
          : "Met"
        : late
          ? "Overdue"
          : left <= sla.hours * 720000
            ? "At risk"
            : "On track";
  return {
    deadline,
    state,
    label:
      state + (sla.end ? "" : " · " + duration + (late ? " late" : " left")),
  };
}

export function mentionParts(text: string, people: Workspace["people"]) {
  const names = people
    .map((p) => p.name)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (!names.length) return [text];
  const pattern = names
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  return text.split(
    new RegExp(
      "(?<![\\p{L}\\p{N}_])(@(?:" + pattern + "))(?![\\p{L}\\p{N}_])",
      "giu",
    ),
  );
}
export function notice(i: Issue, db: Workspace, me: string, team: boolean) {
  const assigned = i.assignee === me;
  const review = i.status === "In Review";
  const discussion =
    !team ||
    assigned ||
    i.creator === me ||
    i.activity.some((a) => a.comment && a.author === me);
  for (let n = i.activity.length - 1; n >= 0; n--) {
    const a = i.activity[n];
    if (!a.comment || (team && a.author === me)) continue;
    const mention = mentionParts(a.text, db.people).some(
      (v, j) => j % 2 === 1 && v.toLowerCase() === "@" + me.toLowerCase(),
    );
    if (mention || discussion)
      return {
        label:
          (mention ? "Mentioned you · " : "") +
          (a.author ? a.author + " · " : "") +
          a.text,
        key: [n, assigned, review].join("/"),
      };
  }
  if (assigned || review)
    return {
      label: review ? "Ready for review" : "Assigned to you",
      key: [assigned, review, i.activity.length].join("/"),
    };
}
