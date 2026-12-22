import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { ApiError, digest, token } from "./auth.ts";

export const DAY = 86400000;
export function setupInvites(db: DatabaseSync) {
  // Early versions could not invite owners. SQLite cannot change a CHECK in place.
  const { sql } = db
    .prepare("SELECT sql FROM sqlite_master WHERE name='invites'")
    .get() as { sql: string };
  if (!sql.includes("'owner'"))
    db.exec(`BEGIN IMMEDIATE;
      ALTER TABLE invites RENAME TO invites_old;
      CREATE TABLE invites(
        id INTEGER PRIMARY KEY AUTOINCREMENT,team INTEGER NOT NULL REFERENCES teams(id),
        role TEXT NOT NULL CHECK(role IN ('owner','editor','viewer')),digest TEXT UNIQUE NOT NULL,expires INTEGER NOT NULL
      );
      INSERT INTO invites SELECT id,team,role,digest,expires FROM invites_old;
      DROP TABLE invites_old;
      COMMIT;`);
  // A claim lets one person set the email and password of an existing account.
  db.exec(`CREATE TABLE IF NOT EXISTS claims(
    digest TEXT PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL)`);
  // The one code that opens an empty server, for whoever can read its log.
  db.exec(
    "CREATE TABLE IF NOT EXISTS setup(digest TEXT PRIMARY KEY, expires INTEGER NOT NULL)",
  );
}
/** Accepts the bare code or the whole invitation link. */
export const codeDigest = (raw: unknown) =>
  digest(z.string().trim().max(400).parse(raw).split("#invite=").at(-1)!);

export type Admission =
  | { account: number; team?: undefined; role?: undefined }
  | { team: number; role: string; account?: undefined }
  | { account?: undefined; team?: undefined; role?: undefined };
export function admission(db: DatabaseSync, hash: string) {
  const claim = db
    .prepare("SELECT account FROM claims WHERE digest=? AND expires>?")
    .get(hash, Date.now());
  // Stops working as soon as any account exists.
  const first = db
    .prepare(
      "SELECT 1 FROM setup WHERE digest=? AND expires>? AND NOT EXISTS(SELECT 1 FROM accounts)",
    )
    .get(hash, Date.now());
  if (first) return {};
  const found =
    claim ??
    db
      .prepare("SELECT team,role FROM invites WHERE digest=? AND expires>?")
      .get(hash, Date.now());
  if (!found)
    throw new ApiError(404, "Invalid, expired or already used invitation.");
  return found as unknown as Admission;
}
export function createClaim(db: DatabaseSync, account: number, days = 7) {
  const code = token();
  db.prepare("DELETE FROM claims WHERE account=? OR expires<=?").run(
    account,
    Date.now(),
  );
  db.prepare("INSERT INTO claims VALUES(?,?,?)").run(
    digest(code),
    account,
    Date.now() + days * DAY,
  );
  return code;
}
/** For a server with no accounts yet. A new code replaces the one before. */
export function createSetupCode(db: DatabaseSync, days = 7) {
  const code = token();
  db.prepare("DELETE FROM setup").run();
  db.prepare("INSERT INTO setup VALUES(?,?)").run(
    digest(code),
    Date.now() + days * DAY,
  );
  return code;
}
