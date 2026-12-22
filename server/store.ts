import { setupLog, recordRevision } from "./audit.ts";
import { setupChannels, enqueue } from "./channels.ts";
import { applyService } from "./operations.ts";
import { setupFiles, linkFiles } from "./files.ts";
import { setupRepos } from "./github.ts";
import { applyRules } from "./automation.ts";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, chmodSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  type Workspace,
  emptyWorkspace,
  demo,
  forget,
} from "../src/workspace.ts";

export const PERSONAL = 2;
export const dataDir = (root: string) =>
  process.env.NEAR_DATA || join(root, ".near");
export function openStore(root: string, memory = false) {
  const path = join(dataDir(root), "workspace.sqlite");
  if (!memory) {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    chmodSync(dirname(path), 0o700);
  }
  const db = new DatabaseSync(memory ? ":memory:" : path);
  if (!memory) chmodSync(path, 0o600);
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS workspace(id INTEGER PRIMARY KEY,rev INTEGER NOT NULL,content TEXT NOT NULL);
    INSERT OR IGNORE INTO workspace VALUES(1,0,'null'),(2,0,'null');`);
  setupRepos(db);
  setupFiles(db);
  setupLog(db);
  setupChannels(db);
  return db;
}
export function read(db: DatabaseSync, id = PERSONAL) {
  const row = db
    .prepare("SELECT rev,content FROM workspace WHERE id=?")
    .get(id)!;
  const data: Workspace =
    JSON.parse(String(row.content)) ??
    (id === PERSONAL ? emptyWorkspace() : demo());
  return { rev: Number(row.rev), data };
}
export function write(
  db: DatabaseSync,
  id: number,
  rev: number,
  data: Workspace,
  now?: string,
  user?: number,
  actor = "NEAR",
  // Identity updates are not edits: no rules, notifications or per-issue history.
  quiet = false,
): number {
  if (!db.isTransaction)
    return transaction(db, () =>
      write(db, id, rev, data, now, user, actor, quiet),
    );
  const previous = read(db, id);
  if (previous.rev !== rev)
    throw new Error(
      "Workspace changed. Read the latest revision before saving.",
    );
  // Deleting keeps the number taken and leaves no link to a missing issue.
  const kept = new Set(data.issues.map((i) => i.id));
  data.lastIssue = previous.data.lastIssue;
  Object.assign(
    data,
    forget(
      data,
      previous.data.issues.flatMap((i) => (kept.has(i.id) ? [] : i.id)),
    ),
  );
  if (!quiet) applyRules(previous.data, data, now);
  applyService(previous.data, data);
  linkFiles(db, id, data, user);
  const json = JSON.stringify(data);
  if (json.length > 3999900) throw new Error("Workspace size limit exceeded");
  const updated = db
    .prepare("UPDATE workspace SET content=?, rev=rev+1 WHERE id=? AND rev=?")
    .run(json, id, rev);
  if (!updated.changes)
    throw new Error(
      "Workspace changed. Read the latest revision before saving.",
    );
  if (quiet) return rev + 1;
  recordRevision(db, id, rev + 1, actor, previous.data, data);
  enqueue(db, id, previous.data, data);
  return rev + 1;
}
export function transaction<T>(db: DatabaseSync, fn: () => T) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
