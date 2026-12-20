import {
  type Workspace,
  type Issue,
  priorities,
  statuses,
  closed,
  matches,
} from "./workspace.ts";

export const frequencies = [
  "Daily",
  "Weekly",
  "Every two weeks",
  "Monthly",
] as const;
export type Frequency = (typeof frequencies)[number];
export type Repeat = { frequency: Frequency; next: string; anchor: number };
export const events = [
  "created",
  "status",
  "label",
  "priority",
  "assignee",
  "unblocked",
] as const;
export const actions = [
  "priority",
  "status",
  "assignee",
  "label",
  "due",
] as const;
export type Rule = {
  id: string;
  name: string;
  enabled: boolean;
  event: (typeof events)[number];
  match: string;
  project: string;
  action: (typeof actions)[number];
  value: string;
};
export function choices(db: Workspace, key: string) {
  if (key === "status") return statuses;
  if (key === "priority") return priorities;
  if (key === "assignee") return db.people.map((p) => p.name);
  if (key === "label") return db.labels.map((p) => p.name);
  return [];
}

const day = 86400000;
export function distance(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / day);
}
export function shift(iso: string, offset: number) {
  return new Date(Date.parse(iso) + day * offset).toISOString().slice(0, 10);
}
function month(iso: string, offset: number, anchor: number) {
  const d = new Date(iso);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + offset + 1, 0);
  d.setUTCDate(Math.min(d.getUTCDate(), anchor));
  return d.toISOString().slice(0, 10);
}
export function nextDate(
  date: string,
  frequency: Frequency,
  anchor = Number(date.slice(-2)),
) {
  if (frequency === "Monthly") return month(date, 1, anchor);
  return shift(
    date,
    frequency === "Daily" ? 1 : frequency === "Weekly" ? 7 : 14,
  );
}
export function latestOccurrence(repeat: Repeat, now: string) {
  if (repeat.next > now) return null;
  const { frequency, next, anchor } = repeat;
  if (frequency === "Monthly") {
    const months =
      (Number(now.slice(0, 4)) - Number(next.slice(0, 4))) * 12 +
      Number(now.slice(5, 7)) -
      Number(next.slice(5, 7));
    const candidate = month(next, months, anchor);
    return candidate <= now ? candidate : month(next, months - 1, anchor);
  }
  const step = distance(next, nextDate(next, frequency));
  return shift(next, Math.floor(distance(next, now) / step) * step);
}
export function metrics(items: Issue[], all: Issue[], now: string) {
  const open = items.filter((i) => !closed(i));
  const done = items.filter((i) => i.status === "Done");
  const overdue = open.filter((i) => i.due && i.due < now);
  const blocked = open.filter((i) => matches(i, { blocked: "yes" }, all));
  const timed = done.filter((i) => i.completedOn && i.completedOn >= i.created);
  const onTime = timed.filter((i) => i.due && i.completedOn! <= i.due);
  const withDue = timed.filter((i) => i.due);
  const lead = timed.length
    ? timed.reduce((sum, i) => sum + distance(i.created, i.completedOn!), 0) /
      timed.length
    : null;
  const denominator = open.length + done.length;
  return {
    open,
    done,
    overdue,
    blocked,
    lead,
    timed,
    onTime,
    withDue,
    percent: denominator ? Math.round((100 * done.length) / denominator) : null,
  };
}
export function csv(rows: (string | number)[][]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((value) => {
            const s = String(value);
            const safe =
              /^[\s\u0000-\u001f]*[=+@-]/.test(s) || /^[\t\r\n]/.test(s)
                ? "'" + s
                : s;
            return '"' + safe.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n")
  );
}

export const groupKeys = [
  "project",
  "assignee",
  "cycle",
  "priority",
  "label",
  "status",
] as const;
export const dateKeys = ["created", "due", "completedOn"] as const;
export const widgets = [
  "Totals",
  "Activity",
  "Status",
  "Projects",
  "Workload",
] as const;
export type Widget = (typeof widgets)[number];
export type Preset = {
  id: string;
  name: string;
  report: boolean;
  project: string;
  person: string;
  group: (typeof groupKeys)[number];
  date: (typeof dateKeys)[number];
  from: string;
  to: string;
  period: number;
  widgets: Widget[];
};
