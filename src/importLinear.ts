import Papa from "papaparse";
import {
  hasLoop,
  newIssue,
  withBlockers,
  withLabels,
  blockersOf,
  priorities,
  statuses,
  type Issue,
  type Workspace,
} from "./workspace.ts";

type Row = Record<string, string>;
export type Source = {
  rows: Row[];
  repeated: number;
  statuses: { name: string; count: number; guess: string }[];
  people: { name: string; count: number }[];
  teams: string[];
  archived: number;
};
export type Choices = {
  statuses: Record<string, string>;
  // An empty value means unassigned.
  people: Record<string, string>;
  team: string;
  archived: boolean;
};
// Saved workspaces may not exceed four million characters.
export const sizeLimit = 3900000;
const palette = [
  "#a598ff",
  "#60c3e8",
  "#eda763",
  "#51bf9a",
  "#ed6068",
  "#eab554",
];
const pad = (n: number) => String(n).padStart(2, "0");

export function day(value: string, utc = false) {
  const text = value?.trim() ?? "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(text))
    return Number.isNaN(Date.parse(text)) ? "" : text;
  const d = new Date(text);
  if (!text || Number.isNaN(d.getTime())) return "";
  const year = utc ? d.getUTCFullYear() : d.getFullYear();
  if (year < 1900 || year > 9998) return "";
  return utc
    ? year + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate())
    : year + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
function tally(values: string[]) {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count }));
}
function guess(name: string, rows: Row[]) {
  const exact = statuses.find((s) => s.toLowerCase() === name.toLowerCase());
  if (exact) return exact;
  const mine = rows.filter((r) => r.status === name);
  if (
    mine.some((r) => r.canceled) ||
    /cancel|duplicate|declin|won'?t/i.test(name)
  )
    return "Canceled";
  if (
    mine.some((r) => r.completed) ||
    /done|complete|closed|released|shipped|merged/i.test(name)
  )
    return "Done";
  if (/review|\bqa\b|test|approv|validat/i.test(name)) return "In Review";
  if (/progress|develop|doing|started|building/i.test(name))
    return "In Progress";
  if (/backlog|triage|icebox|idea/i.test(name)) return "Backlog";
  return "Todo";
}
export function parseLinear(text: string): Source {
  const { data, meta, errors } = Papa.parse<Row>(text.replace(/^\uFEFF/, ""), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim().toLowerCase(),
  });
  const missing = ["id", "title", "status"].filter(
    (k) => !meta.fields?.includes(k),
  );
  if (missing.length)
    throw new Error(
      "This is not a Linear issue export. Missing columns: " +
        missing.join(", ") +
        ".",
    );
  if (errors.some((e) => e.type === "Quotes"))
    throw new Error("The file is damaged or incomplete. Export it again.");
  const seen = new Set<string>();
  const rows: Row[] = [];
  let repeated = 0;
  for (const raw of data) {
    const row: Row = Object.fromEntries(
      Object.entries(raw).map(([k, v]) => [
        k,
        typeof v !== "string" ? "" : k === "description" ? v : v.trim(),
      ]),
    );
    if (!/^[A-Z0-9_]{1,30}-\d{1,12}$/i.test(row.id)) continue;
    row.id = row.id.toUpperCase();
    if (seen.has(row.id)) repeated++;
    else {
      seen.add(row.id);
      rows.push(row);
    }
  }
  if (!rows.length) throw new Error("The file has no issues to import.");
  return {
    rows,
    repeated,
    statuses: tally(rows.map((r) => r.status)).map((s) => ({
      ...s,
      guess: guess(s.name, rows),
    })),
    people: tally(rows.map((r) => r.assignee)),
    teams: tally(rows.map((r) => r.team)).map((t) => t.name),
    archived: rows.filter((r) => r.archived).length,
  };
}
const split = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

// Build the next workspace in memory. The caller saves it as one revision.
export function planImport(db: Workspace, source: Source, choices: Choices) {
  const next = structuredClone(db);
  const known = new Map(
    db.issues.flatMap((i) => (i.external ? [[i.external, i.id] as const] : [])),
  );
  const chosen = source.rows.filter(
    (r) =>
      (!choices.team || r.team === choices.team) &&
      (choices.archived || !r.archived),
  );
  const fresh = chosen
    .filter((r) => !known.has(r.id))
    .map((r) => ({ r, created: day(r.created) }))
    .sort((a, b) => a.created.localeCompare(b.created));
  let id = Math.max(0, ...db.issues.map((i) => i.id));
  for (const { r } of fresh) known.set(r.id, ++id);

  const before = {
    projects: next.projects.length,
    labels: next.labels.length,
    cycles: next.cycles.length,
    initiatives: next.initiatives.length,
    people: next.people.length,
  };
  // Match names without case so "Bug" and "bug" stay one record.
  function named<T extends { name: string }>(
    list: T[],
    name: string,
    make: () => T,
  ) {
    if (!name) return "";
    const found = list.find((v) => v.name.toLowerCase() === name.toLowerCase());
    if (found) return found.name;
    list.push(make());
    return name;
  }
  const color = (n: number) => palette[n % palette.length];
  const colored = (name: string) =>
    named(next.labels, name, () => ({
      name,
      color: color(next.labels.length),
    }));
  const added: Issue[] = [];
  let unlinked = 0;
  for (const { r, created } of fresh) {
    const status = choices.statuses[r.status] ?? "Todo";
    const [label = "", ...otherLabels] = split(r.labels);
    const [, ...otherBlockers] = split(r["blocked by"]);
    const [initiative = "", ...otherInitiatives] = split(r.initiatives);
    const cycleTitle =
      r["cycle name"] ||
      (r["cycle number"] ? "Cycle " + r["cycle number"] : "");
    const cycle =
      cycleTitle && source.teams.length > 1
        ? r.team + " · " + cycleTitle
        : cycleTitle;
    const person = choices.people[r.assignee] ?? "";
    const started = day(r.started);
    const completed = day(r.completed);
    const issue: Issue = {
      ...newIssue(known.get(r.id)!),
      external: r.id,
      title: r.title || "Untitled",
      description: r.description ?? "",
      status,
      priority:
        priorities.find((p) => p.toLowerCase() === r.priority?.toLowerCase()) ??
        (/^[0-4]$/.test(r.priority)
          ? priorities[Number(r.priority)]
          : "No priority"),
      assignee: person && named(next.people, person, () => ({ name: person })),
      label: colored(label),
      project: named(next.projects, r.project ?? "", () => ({
        name: r.project,
        description: "",
        color: color(next.projects.length),
        initiative: named(next.initiatives, initiative, () => ({
          name: initiative,
          description: "",
        })),
      })),
      cycle: named(next.cycles, cycle, () => ({
        name: cycle,
        start: day(r["cycle start"]),
        end: day(r["cycle end"]),
      })),
      due: day(r["due date"], true),
      archived: !!r.archived,
    };
    if (created) issue.created = created;
    if (started) issue.start = started;
    if (status === "Done" && completed) issue.completedOn = completed;
    const links = {
      parent: r["parent issue"]?.toUpperCase(),
      blockedBy: split(r["blocked by"])[0]?.toUpperCase(),
    };
    const lost: string[] = [];
    Object.assign(
      issue,
      withLabels(issue, [issue.label, ...otherLabels.map(colored)]),
    );
    for (const key of ["parent", "blockedBy"] as const) {
      const target = links[key];
      if (!target) continue;
      if (known.has(target)) issue[key] = String(known.get(target));
      else lost.push((key === "parent" ? "Parent " : "Blocked by ") + target);
    }
    for (const b of otherBlockers.map((b) => b.toUpperCase())) {
      if (known.has(b))
        Object.assign(
          issue,
          withBlockers(issue, [...blockersOf(issue), String(known.get(b))]),
        );
      else lost.push("Blocked by " + b);
    }
    // NEAR has no estimate, so keep the rest as a note.
    const notes = [
      "Imported from Linear " + r.id,

      otherInitiatives.length &&
        "Other initiatives: " + otherInitiatives.join(", "),
      r.estimate && "Estimate: " + r.estimate,
      r["project milestone"] && "Milestone: " + r["project milestone"],
      r.creator && "Created by " + r.creator,
      r.assignee && !person && "Assignee: " + r.assignee,
      ...lost,
    ].filter(Boolean);
    unlinked += lost.length;
    issue.activity = [{ text: notes.join(" · "), date: issue.created }];
    added.push(issue);
  }
  next.issues = [...added.slice().reverse(), ...next.issues];
  for (const i of added)
    while (hasLoop(next.issues, i)) {
      unlinked++;
      if (i.blockedBy)
        Object.assign(i, withBlockers(i, blockersOf(i).slice(1)));
      else i.parent = "";
    }
  return {
    next,
    added,
    skipped: chosen.length - fresh.length,
    unlinked,
    size: JSON.stringify(next).length,
    created: {
      projects: next.projects.length - before.projects,
      labels: next.labels.length - before.labels,
      cycles: next.cycles.length - before.cycles,
      initiatives: next.initiatives.length - before.initiatives,
      people: next.people.length - before.people,
    },
  };
}
