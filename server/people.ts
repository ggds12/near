import { randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { demo, emptyWorkspace } from "../src/workspace.ts";
import { allocate, displayName, token } from "./auth.ts";
import { createClaim } from "./invites.ts";

/** An account nobody can sign in to until its invitation link is used. */
export function reserveAccount(db: DatabaseSync, rawName: string) {
  const name = displayName.parse(rawName);
  const id = Number(
    db
      .prepare(
        "INSERT INTO accounts(name,email,salt,verifier,personal,demo) VALUES(?,?,?,?,?,?)",
      )
      .run(
        name,
        "pending:" + token(),
        token(),
        randomBytes(64).toString("hex"),
        allocate(db, emptyWorkspace()),
        allocate(db, demo()),
      ).lastInsertRowid,
  );
  return { id, name };
}
export const claimLink = (db: DatabaseSync, account: number, origin: string) =>
  (origin || "http://127.0.0.1:5184") + "/#invite=" + createClaim(db, account);
