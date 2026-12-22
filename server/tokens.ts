import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { type Account, ApiError, digest, token } from "./auth.ts";

export function setupTokens(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS tokens(
    id INTEGER PRIMARY KEY AUTOINCREMENT, account INTEGER NOT NULL REFERENCES accounts(id),
    name TEXT NOT NULL, digest TEXT UNIQUE NOT NULL, created INTEGER NOT NULL, used INTEGER)`);
}
export function listTokens(db: DatabaseSync, user: Account) {
  return db
    .prepare(
      "SELECT id,name,created,used FROM tokens WHERE account=? ORDER BY id DESC",
    )
    .all(user.id);
}
export function tokenAction(
  db: DatabaseSync,
  user: Account,
  input: Record<string, unknown>,
) {
  if (input.action === "revoke") {
    db.prepare("DELETE FROM tokens WHERE account=? AND id=?").run(
      user.id,
      z.number().int().parse(input.id),
    );
    return { tokens: listTokens(db, user) };
  }
  if (input.action !== "create") throw new ApiError(400, "Invalid action.");
  const name = z.string().trim().min(1).max(60).parse(input.name);
  if (listTokens(db, user).length >= 10)
    throw new ApiError(400, "Revoke an access key before creating another.");
  const secret = "near_" + token();
  db.prepare(
    "INSERT INTO tokens(account,name,digest,created) VALUES(?,?,?,?)",
  ).run(user.id, name, digest(secret), Date.now());
  return { secret, tokens: listTokens(db, user) };
}
export function tokenAccount(db: DatabaseSync, header = "") {
  const secret = /^Bearer (near_[\w-]{20,100})$/.exec(header)?.[1];
  if (!secret) return;
  const user = db
    .prepare(
      "SELECT a.id,a.name,a.email,a.personal,a.demo,t.id token FROM tokens t JOIN accounts a ON a.id=t.account WHERE t.digest=?",
    )
    .get(digest(secret)) as (Account & { token: number }) | undefined;
  if (user)
    db.prepare("UPDATE tokens SET used=? WHERE id=?").run(
      Date.now(),
      user.token,
    );
  return user;
}
