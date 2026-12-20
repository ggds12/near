import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import type { Workspace } from "../src/workspace.ts";
import { notice } from "../src/operations.ts";

export function setupInbox(db: DatabaseSync) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS inbox(space INTEGER, user INTEGER, receipts TEXT NOT NULL, PRIMARY KEY(space,user))",
  );
}
function save(
  db: DatabaseSync,
  space: number,
  user: number,
  seen: Record<number, string>,
) {
  db.prepare("INSERT OR REPLACE INTO inbox VALUES(?,?,?)").run(
    space,
    user,
    JSON.stringify(seen),
  );
}
export function receipts(
  db: DatabaseSync,
  space: number,
  user: number,
  data: Workspace,
  teamName?: string,
) {
  const row = db
    .prepare("SELECT receipts FROM inbox WHERE space=? AND user=?")
    .get(space, user);
  if (row) return JSON.parse(String(row.receipts)) as Record<number, string>;
  // Carry previous read flags forward only once, before the next comment arrives.
  const seen: Record<number, string> = {};
  if (data.read.length) {
    const old = new Set(data.read);
    for (const issue of data.issues) {
      if (!old.has(issue.id)) continue;
      const event = notice(
        issue,
        data,
        teamName ?? data.people[0].name,
        !!teamName,
      );
      if (event) seen[issue.id] = event.key;
    }
    save(db, space, user, seen);
  }
  return seen;
}
const input = z.record(z.string().regex(/^[1-9]\d*$/), z.string().max(60));
export function acknowledge(
  db: DatabaseSync,
  space: number,
  user: number,
  data: Workspace,
  teamName: string | undefined,
  raw: unknown,
) {
  const keys = input.parse(raw);
  const seen = receipts(db, space, user, data, teamName);
  for (const issue of data.issues) {
    if (!keys[issue.id]) continue;
    const event = notice(
      issue,
      data,
      teamName ?? data.people[0].name,
      !!teamName,
    );
    // Never acknowledge a later event if an old tab marks its inbox as read.
    if (event && keys[issue.id] === event.key) seen[issue.id] = event.key;
  }
  save(db, space, user, seen);
  return seen;
}
