import { backup, DatabaseSync } from "node:sqlite";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { today } from "../src/workspace.ts";

/** One consistent copy, checked before it counts as a backup. */
async function save(db: DatabaseSync, dir: string, name: string) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const draft = join(dir, "draft.tmp");
  rmSync(draft, { force: true });
  await backup(db, draft);
  chmodSync(draft, 0o600);
  const copy = new DatabaseSync(draft, { readOnly: true });
  const state = copy.prepare("PRAGMA integrity_check").get()?.integrity_check;
  copy.close();
  if (state !== "ok") throw new Error("Backup failed its integrity check");
  renameSync(draft, join(dir, name));
}
export async function dailyBackup(db: DatabaseSync, dir: string, keep = 14) {
  const name = "near-" + today() + ".sqlite";
  if (existsSync(join(dir, name))) return;
  await save(db, dir, name);
  for (const old of readdirSync(dir)
    .filter((f) => /^near-\d{4}-\d{2}-\d{2}\.sqlite$/.test(f))
    .sort()
    .slice(0, -keep))
    rmSync(join(dir, old));
  return name;
}
/** Copies the database before a new release opens it and may convert it. */
export async function releaseBackup(data: string, release: string, keep = 5) {
  const file = join(data, "workspace.sqlite"),
    mark = join(data, "release.txt"),
    dir = join(data, "backups");
  if (existsSync(mark) && readFileSync(mark, "utf8") === release) return;
  let name: string | undefined;
  if (existsSync(file)) {
    name = "before-" + release + ".sqlite";
    const db = new DatabaseSync(file, { readOnly: true });
    try {
      await save(db, dir, name);
    } finally {
      db.close();
    }
    const time = (f: string) => statSync(join(dir, f)).mtimeMs;
    for (const old of readdirSync(dir)
      .filter((f) => /^before-\w+\.sqlite$/.test(f))
      .sort((a, b) => time(a) - time(b))
      .slice(0, -keep))
      rmSync(join(dir, old));
  } else mkdirSync(data, { recursive: true, mode: 0o700 });
  writeFileSync(mark, release);
  return name;
}
