import type {
  Attachment,
  Customer,
  Template,
  RequestItem,
  Policy,
} from "./operations.ts";
import type { Rule, Repeat, Preset } from "./planning.ts";
export const statuses = [
  "In Progress",
  "In Review",
  "Todo",
  "Backlog",
  "Done",
  "Canceled",
];
export const priorities = ["No priority", "Urgent", "High", "Medium", "Low"];
export type Issue = {
  id: number;
  title: string;
  description: string;
  status: string;
  priority: string;
  assignee: string;
  label: string;
  project: string;
  cycle: string;
  due: string;
  created: string;
  start?: string;
  completedOn?: string;
  repeat?: Repeat;
  source?: number;
  external?: string;
  // The first label and blocker live in `label` and `blockedBy`.
  otherLabels?: string[];
  otherBlockers?: string[];
  milestone?: string;
  duplicateOf?: string;
  archived: boolean;
  parent: string;
  blockedBy: string;
  files?: Attachment[];
  triage?: boolean;
  trackSla?: boolean;
  sla?: { start: number; hours: number; end?: number };
  github?: { repo: string; links: { label: string; path: string }[] };
  creator?: string;
  activity: {
    author?: string;
    text: string;
    date: string;
    comment?: boolean;
    reply?: boolean;
    files?: Attachment[];
  }[];
};
export const projectStatuses = [
  "Backlog",
  "Planned",
  "In Progress",
  "Completed",
  "Canceled",
];
export type Milestone = { name: string; date: string; description?: string };
export type Link = { title: string; url: string; group?: string };
export const fields = [
  "status",
  "priority",
  "assignee",
  "label",
  "project",
  "cycle",
  "due",
  "parent",
  "blockedBy",
] as const;
export type Field = (typeof fields)[number];
export const fieldTitle: Record<Field, string> = {
  status: "Status",
  priority: "Priority",
  assignee: "Assignee",
  label: "Label",
  project: "Project",
  cycle: "Cycle",
  due: "Due date",
  parent: "Parent issue",
  blockedBy: "Blocked by",
};
export type Filters = Partial<
  Record<Field | "blocked" | "overdue" | "soon", string>
>;
export type View = {
  name: string;
  description?: string;
  filters: Filters;
  scope: string;
  tab: string;
  board: boolean;
  group?: Field;
  order?: string;
};
export type Workspace = {
  teamName?: string;
  teamIcon?: string;
  about?: string;
  links?: Link[];
  customers?: Customer[];
  requests?: RequestItem[];
  templates?: Template[];
  policy?: Policy;
  rules?: Rule[];
  presets?: Preset[];
  /** The highest number of a deleted issue. Numbers are never used again. */
  lastIssue?: number;
  issues: Issue[];
  projects: {
    name: string;
    color: string;
    description: string;
    initiative: string;
    startDate?: string;
    targetDate?: string;
    icon?: string;
    content?: string;
    status?: string;
    lead?: string;
    members?: string[];
    milestones?: Milestone[];
    links?: Link[];
  }[];
  people: { name: string; photo?: string }[];
  labels: { name: string; color: string }[];
  cycles: { name: string; start: string; end: string }[];
  views: View[];
  documents: {
    name: string;
    body: string;
    project: string;
    icon?: string;
    files?: Attachment[];
  }[];
  initiatives: {
    name: string;
    description: string;
    targetDate?: string;
    owner?: string;
  }[];
  read: number[];
  favorites: string[];
};
export function today(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function dateLabel(date: string) {
  return date
    ? new Date(date + "T12:00:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        ...(date.slice(0, 4) !== today().slice(0, 4)
          ? { year: "numeric" }
          : {}),
      })
    : "";
}
export function newIssue(id: number): Issue {
  return {
    id,
    title: "",
    description: "",
    created: today(),
    status: "Todo",
    priority: "No priority",
    project: "",
    label: "",
    cycle: "",
    due: "",
    assignee: "",
    archived: false,
    parent: "",
    blockedBy: "",
    activity: [],
  };
}
const seed: [string, number, number, number, number, number, number?][] = [
  ["Rework command menu navigation", 0, 2, 0, 1, 0, 2],
  ["Add keyboard shortcuts to the editor", 0, 3, 1, 2, 1],
  ["Fix layout shift when opening the sidebar", 0, 1, 3, 0, 0, 1],
  ["Sync offline changes on reconnect", 0, 3, 2, 3, 2],
  ["Polish dark mode color tokens", 1, 3, 1, 1, 0],
  ["Update empty states for new workspaces", 1, 4, 4, 1, 1, 4],
  ["Handle expired session redirects", 1, 2, 2, 0, 2],
  ["Support drag and drop for attachments", 2, 2, 3, 2, 1, 6],
  ["Improve search ranking for recent issues", 2, 3, 0, 3, 0],
  ["Add a compact layout for issue lists", 2, 0, -1, 2, 0],
  ["Fix incorrect unread badge count", 2, 3, 4, 0, 2],
  ["Document the new editor API", 2, 4, 0, 4, 1],
  ["Create onboarding checklist", 2, 0, -1, 1, 0],
  ["Explore calendar view for projects", 3, 0, 1, 2, 0],
  ["Add support for custom themes", 3, 4, -1, 1, 0],
  ["Improve caching for workspace data", 3, 3, 2, 3, 2],
  ["Add saved templates for documents", 3, 0, -1, 2, 1],
  ["Migrate legacy icons to SVG", 4, 4, 4, 1, 0],
  ["Restore scroll position across pages", 4, 2, 3, 0, 0],
  ["Add quick actions to the toolbar", 4, 3, 0, 2, 1],
  ["Reduce time to first sync", 4, 2, 2, 3, 2],
];
export function demo(): Workspace {
  const people = [
    { name: "Alex Morgan", photo: "alex" },
    { name: "Sofia Chen", photo: "sam" },
    { name: "Leo Torres", photo: "leo" },
    { name: "June Carter", photo: "june" },
    { name: "Max Park", photo: "max" },
  ];
  const labels = [
    { name: "Bug", color: "#ed6068" },
    { name: "Design", color: "#b480fa" },
    { name: "Feature", color: "#639cfa" },
    { name: "Improvement", color: "#51bf9a" },
    { name: "Docs", color: "#eab554" },
  ];
  const projects = [
    {
      name: "Workspace redesign",
      color: "#a598ff",
      description:
        "Make navigation faster and give every workspace a consistent appearance.",
      initiative: "Product experience",
    },
    {
      name: "Editor 2.0",
      color: "#60c3e8",
      description: "Build a more capable editor for issues and documents.",
      initiative: "Product experience",
    },
    {
      name: "Sync engine",
      color: "#eda763",
      description:
        "Keep changes consistent across devices and offline sessions.",
      initiative: "Reliability",
    },
  ];
  const cycles = [
    { name: "Cycle 24", start: today(-6), end: today(7) },
    { name: "Cycle 25", start: today(8), end: today(21) },
  ];
  const issues = seed.map(([title, s, p, a, l, pr, d], i) => ({
    ...newIssue(148 - i),
    title,
    status: statuses[s],
    priority: priorities[p],
    assignee: people[a]?.name || "",
    label: labels[l].name,
    project: projects[pr].name,
    created: today(
      -[
        1, 1, 2, 4, 4, 4, 5, 6, 7, 7, 9, 10, 10, 10, 11, 13, 13, 15, 17, 20, 21,
      ][i],
    ),
    ...(s === 4 ? { completedOn: today(-[1, 4, 6, 9][i - 17]) } : {}),
    ...(s === 0 || s === 1 || s === 4
      ? {
          start: today(
            -[
              1, 1, 2, 4, 4, 4, 5, 6, 7, 7, 9, 10, 10, 10, 11, 13, 13, 12, 14,
              16, 19,
            ][i],
          ),
        }
      : {}),
    due: d
      ? today(d)
      : s === 4
        ? today(-[2, 3, 6, 8][i - 17])
        : i === 3
          ? today(11)
          : i === 4
            ? today(-1)
            : i === 6
              ? today(-2)
              : "",
    cycle: s === 3 ? "" : cycles[s === 2 ? 1 : 0].name,
    blockedBy: i === 9 ? "148" : "",
    description:
      i === 0
        ? "Make it possible to navigate the command menu using only the keyboard. Keep the current selection visible while scrolling and return focus to the trigger on close."
        : "",
    activity:
      i === 0
        ? [
            {
              text: "Check arrow keys, Enter and Escape in both themes.",
              date: today(),
              comment: true,
            },
          ]
        : [],
  }));
  return {
    issues,
    projects,
    people,
    labels,
    cycles,
    read: [],
    favorites: projects.slice(0, 2).map((p) => p.name),
    initiatives: [
      { name: "Product experience", description: "Simplify everyday work." },
      { name: "Reliability", description: "Improve sync and recovery." },
    ],
    views: [
      {
        name: "Blocked issues",
        filters: { blocked: "yes" },
        scope: "Issues",
        tab: "All issues",
        board: false,
      },
      {
        name: "Open bugs",
        filters: { label: "Bug" },
        scope: "Issues",
        tab: "Active",
        board: false,
      },
    ],
    documents: [
      {
        name: "Design principles",
        project: projects[0].name,
        body: "Keep the interface quiet. Prioritize readable content, efficient keyboard navigation and predictable interactions.",
      },
    ],
  };
}
export const closed = (i: Issue) => ["Done", "Canceled"].includes(i.status);
export const active = (i: Issue) => !closed(i) && i.status !== "Backlog";
export const labelsOf = (i: Issue) =>
  [i.label, ...(i.otherLabels ?? [])].filter(Boolean);
export const blockersOf = (i: Issue) =>
  [i.blockedBy, ...(i.otherBlockers ?? [])].filter(Boolean);
export function withLabels(i: Issue, names: string[]): Issue {
  const [label = "", ...rest] = new Set(names.filter(Boolean));
  return { ...i, label, otherLabels: rest.length ? rest : undefined };
}
export function withBlockers(i: Issue, ids: string[]): Issue {
  const [blockedBy = "", ...rest] = new Set(ids.filter(Boolean));
  return { ...i, blockedBy, otherBlockers: rest.length ? rest : undefined };
}
export const nextId = (db: Workspace) =>
  db.issues.reduce((high, i) => Math.max(high, i.id), db.lastIssue ?? 0) + 1;
/** Clears what pointed to issues that no longer exist. */
export function forget(db: Workspace, gone: number[]): Workspace {
  if (!gone.length) return db;
  const ids = new Set(gone.map(String));
  const points = (i: Issue) =>
    ids.has(i.parent) ||
    ids.has(i.duplicateOf ?? "") ||
    blockersOf(i).some((b) => ids.has(b));
  return {
    ...db,
    lastIssue: Math.max(db.lastIssue ?? 0, ...gone),
    issues: db.issues.map((i) =>
      points(i)
        ? {
            ...withBlockers(
              i,
              blockersOf(i).filter((b) => !ids.has(b)),
            ),
            parent: ids.has(i.parent) ? "" : i.parent,
            duplicateOf: ids.has(i.duplicateOf ?? "")
              ? undefined
              : i.duplicateOf,
          }
        : i,
    ),
    read: db.read.filter((id) => !ids.has(String(id))),
    ...(db.requests && {
      requests: db.requests.filter((r) => !ids.has(String(r.issue))),
    }),
  };
}
export const removeIssue = (db: Workspace, id: number) =>
  forget({ ...db, issues: db.issues.filter((i) => i.id !== id) }, [id]);
// Keep the first value filled, drop repeats and milestones of other projects.
export function tidy(db: Workspace, item: Issue): Issue {
  const i = withBlockers(withLabels(item, labelsOf(item)), blockersOf(item));
  if (
    i.milestone &&
    !db.projects
      .find((p) => p.name === i.project)
      ?.milestones?.some((m) => m.name === i.milestone)
  )
    i.milestone = undefined;
  return i;
}
// Choosing a label in a menu adds it, or removes it when already there.
export function choose(i: Issue, f: Field, v: string): Issue {
  if (f !== "label") return { ...i, [f]: v };
  const now = labelsOf(i);
  return withLabels(
    i,
    !v ? [] : now.includes(v) ? now.filter((l) => l !== v) : [...now, v],
  );
}
export function matches(i: Issue, filters: Filters, issues: Issue[]) {
  return Object.entries(filters).every(([k, v]) =>
    k === "blocked"
      ? issues.some(
          (o) =>
            blockersOf(i).includes(String(o.id)) && !o.archived && !closed(o),
        )
      : k === "overdue"
        ? i.due && i.due < today() && !closed(i)
        : k === "soon"
          ? active(i) &&
            (["In Progress", "In Review"].includes(i.status) ||
              (!!i.due && i.due <= today(7)))
          : k === "label" && v
            ? labelsOf(i).includes(v)
            : i[k as Field] === v,
  );
}
export function hasLoop(issues: Issue[], draft: Issue) {
  const seen = new Set<string>();
  const visit = (id: string): boolean => {
    if (!id || seen.has(id)) return false;
    if (id === String(draft.id)) return true;
    seen.add(id);
    const next = issues.find((i) => String(i.id) === id);
    return !!next && (blockersOf(next).some(visit) || visit(next.parent));
  };
  return blockersOf(draft).some(visit) || visit(draft.parent);
}

import { teamId } from "./access.ts";
export const personal =
  !teamId &&
  new URLSearchParams(globalThis.location?.search).get("space") !== "demo";
export const endpoint = teamId
  ? "/api/workspace?team=" + teamId
  : "/api/workspace?space=" + (personal ? "personal" : "demo");
export function emptyWorkspace(): Workspace {
  return {
    ...demo(),
    issues: [],
    projects: [],
    cycles: [],
    people: [{ name: "Me" }],
    favorites: [],
    documents: [],
    initiatives: [],
  };
}
