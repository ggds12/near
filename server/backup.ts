import { backup, DatabaseSync } from "node:sqlite";
import { chmodSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { today } from "../src/workspace.ts";

const pattern = /^near-\d{4}-\d{2}-\d{2}\.sqlite$/;
/** One consistent copy per day, checked before it counts as a backup. */
export async function dailyBackup(db: DatabaseSync, dir: string, keep = 14) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const name = "near-" + today() + ".sqlite";
  if (readdirSync(dir).includes(name)) return;
  const draft = join(dir, "draft.tmp");
  rmSync(draft, { force: true });
  await backup(db, draft);
  chmodSync(draft, 0o600);
  const copy = new DatabaseSync(draft, { readOnly: true });
  const state = copy.prepare("PRAGMA integrity_check").get()?.integrity_check;
  copy.close();
  if (state !== "ok") throw new Error("Backup failed its integrity check");
  renameSync(draft, join(dir, name));
  for (const old of readdirSync(dir)
    .filter((f) => pattern.test(f))
    .sort()
    .slice(0, -keep))
    rmSync(join(dir, old));
  return name;
}
