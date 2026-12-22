import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import {
  blockersOf,
  labelsOf,
  closed,
  priorities,
  today,
  type Issue,
  type Workspace,
} from "../src/workspace.ts";
import { stage } from "../src/operations.ts";
import { ApiError } from "./auth.ts";

// The on-device model has a small window shared by context, question and answer.
const budget = 5200;
export const question = z.object({
  question: z.string().trim().min(2).max(600),
});

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const clean = (s: string, size: number) =>
  s.replace(/\s+/g, " ").trim().slice(0, size);

function line(i: Issue, db: Workspace, body: number) {
  return [
    "NEA-" + i.id,
    clean(i.title, 110),
    "status " + stage(db, i.status),
    i.priority !== "No priority" && "priority " + i.priority,
    i.assignee && "assignee " + i.assignee,
    i.project && "project " + i.project,
    i.due &&
      "due " + i.due + (i.due < today() && !closed(i) ? " (overdue)" : ""),
    blockersOf(i).length &&
      "blocked by " +
        blockersOf(i)
          .map((b) => "NEA-" + b)
          .join(", "),
    body && i.description && "description: " + clean(i.description, body),
  ]
    .filter(Boolean)
    .join(" | ");
}
// Rank records on the server and send only what the question is likely to need.
export function buildPrompt(db: Workspace, ask: string, me: string) {
  const issues = db.issues.filter((i) => !i.archived);
  const open = issues.filter((i) => !closed(i));
  const ids = new Set(
    [...ask.matchAll(/\bNEA-(\d+)\b/gi)].map((m) => Number(m[1])),
  );
  const terms = [
    ...new Set(plain(ask).match(/[\p{L}\p{N}]{4,}/gu) ?? []),
  ].slice(0, 24);
  const hits = (text: string) => {
    const t = plain(text);
    return terms.filter((w) => t.includes(w)).length;
  };
  const ranked = issues
    .map((i) => ({
      i,
      score:
        (ids.has(i.id) ? 1000 : 0) +
        hits([i.title, i.project, ...labelsOf(i), i.assignee].join(" ")) * 12 +
        hits(i.description) * 3 +
        (closed(i) ? 0 : 4) +
        (i.due && i.due < today() && !closed(i) ? 4 : 0) +
        ({ Urgent: 3, High: 2 }[i.priority] ?? 0) +
        (i.status === "In Progress" ? 2 : 0) +
        (i.assignee === me ? 1 : 0),
    }))
    .sort((a, b) => b.score - a.score || b.i.id - a.i.id);
  const counts = Object.entries(
    Object.groupBy(issues, (i) => stage(db, i.status)),
  ).map(([k, v]) => k + " " + v!.length);
  const parts = [
    "Today: " + today() + ". The user is " + clean(me, 60) + ".",
    "Totals computed by NEAR: " +
      issues.length +
      " issues, " +
      open.length +
      " open, " +
      open.filter((i) => i.due && i.due < today()).length +
      " overdue. By status: " +
      (counts.join(", ") || "none") +
      ".",
  ];
  const projects = db.projects.slice(0, 12).map((p) => {
    const rows = issues.filter((i) => i.project === p.name);
    return (
      clean(p.name, 60) +
      " (" +
      rows.filter((i) => i.status === "Done").length +
      "/" +
      rows.length +
      " done" +
      (p.targetDate ? ", target " + p.targetDate : "") +
      ")"
    );
  });
  if (projects.length) parts.push("Projects: " + projects.join("; ") + ".");
  // Small models are unreliable with dates and sorting, so NEAR computes both.
  const label = (i: Issue) => "NEA-" + i.id + " " + clean(i.title, 70);
  const urgency = (i: Issue) => priorities.indexOf(i.priority) || 5;
  const blocked = (i: Issue) =>
    open.some((o) => blockersOf(i).includes(String(o.id)));
  const late = open
    .filter((i) => i.due && i.due < today())
    .sort((a, b) => a.due.localeCompare(b.due));
  const queue = open
    .filter((i) => !blocked(i) && i.status !== "Backlog")
    .sort(
      (a, b) =>
        Number(late.includes(b)) - Number(late.includes(a)) ||
        urgency(a) - urgency(b) ||
        (a.due || "z").localeCompare(b.due || "z"),
    );
  parts.push(
    "Overdue issues computed by NEAR: " +
      (late
        .slice(0, 8)
        .map((i) => label(i) + " (due " + i.due + ")")
        .join("; ") || "none") +
      ".",
    "Blocked issues computed by NEAR: " +
      (open
        .filter(blocked)
        .slice(0, 6)
        .map(
          (i) =>
            label(i) +
            " (waits for " +
            blockersOf(i)
              .filter((b) => open.some((o) => String(o.id) === b))
              .map((b) => "NEA-" + b)
              .join(", ") +
            ")",
        )
        .join("; ") || "none") +
      ".",
    "Recommended work order computed by NEAR: " +
      (queue.slice(0, 5).map(label).join("; ") || "none") +
      ".",
  );
  let used = parts.join("\n").length;
  const doc = db.documents
    .map((d) => ({ d, score: hits(d.name) * 3 + hits(d.body) }))
    .filter((d) => d.score > 0)
    .sort((a, b) => b.score - a.score)[0]?.d;
  const extract = doc
    ? "Document " + clean(doc.name, 80) + ": " + clean(doc.body, 1100)
    : "";
  used += extract.length;
  const rows: string[] = [];
  for (const { i, score } of ranked) {
    const row = line(i, db, score >= 1000 ? 900 : rows.length < 6 ? 160 : 0);
    if (used + row.length > budget) break;
    used += row.length + 1;
    rows.push(row);
  }
  parts.push(
    "Issue records, " + rows.length + " of " + issues.length + ":",
    ...rows,
  );
  if (extract) parts.push(extract);
  return {
    included: rows.length,
    total: issues.length,
    prompt:
      "<records>\n" +
      parts.join("\n").replace(/<\/?records>/gi, "") +
      "\n</records>\n\nQuestion from the user: " +
      ask,
  };
}

export const drafting = (ask: string) =>
  /\b(write|draft|create|plan|checklist|break down|rewrite|escrev|redij|cri[ea]|rascunh|planej|divid|quebr|reescrev)/i.test(
    ask,
  );
export type Run = (args: string[], input: string) => Promise<string>;
export function localModel(root: string): Run | undefined {
  // The installed app brings its own copy.
  const binary = process.env.NEAR_ASSISTANT || join(root, ".near", "assistant");
  if (process.platform !== "darwin" || !existsSync(binary)) return;
  return (args, input) =>
    new Promise((ok, fail) => {
      const child = execFile(
        binary,
        args,
        { timeout: 60000, maxBuffer: 200000, env: {} },
        (error, out) => (error ? fail(error) : ok(out.trim())),
      );
      child.stdin?.on("error", () => {});
      child.stdin?.end(input);
    });
}
export function assistant(find: () => Run | undefined) {
  let busy = false;
  return {
    async info() {
      const run = find();
      if (!run)
        return {
          state: process.platform === "darwin" ? "missing" : "unsupported",
        };
      try {
        return { state: await run(["--check"], "") };
      } catch {
        return { state: "unavailable" };
      }
    },
    async ask(db: Workspace, input: unknown, me: string) {
      const run = find();
      if (!run)
        throw new ApiError(503, "The on-device assistant is not installed.");
      const { question: ask } = question.parse(input);
      if (busy)
        throw new ApiError(
          429,
          "Another answer is in progress. Try again soon.",
        );
      busy = true;
      try {
        const { prompt, included, total } = buildPrompt(db, ask, me);
        const answer = await run(drafting(ask) ? ["--draft"] : [], prompt);
        if (!answer || answer === "unavailable") throw new Error();
        return { answer, included, total };
      } catch {
        throw new ApiError(
          502,
          "The on-device model could not answer. Try a shorter or more specific question.",
        );
      } finally {
        busy = false;
      }
    },
  };
}
