import { scrypt, randomBytes, timingSafeEqual, createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";
import { transaction, PERSONAL } from "./store.ts";
import { emptyWorkspace, demo } from "../src/workspace.ts";
import type { User, Team, Session } from "../src/access.ts";
import { cloud } from "./config.ts";
import { admission, codeDigest, setupInvites } from "./invites.ts";
import { clientAddress, limiter } from "./limits.ts";
import { rename } from "./profile.ts";
import { joinTeam } from "./teams.ts";
import { setupTokens } from "./tokens.ts";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export function setupAccounts(db: DatabaseSync) {
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS accounts(
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT COLLATE NOCASE UNIQUE NOT NULL,
      salt TEXT NOT NULL, verifier TEXT NOT NULL, personal INTEGER UNIQUE NOT NULL REFERENCES workspace(id),
      demo INTEGER UNIQUE NOT NULL REFERENCES workspace(id)
    );
    CREATE TABLE IF NOT EXISTS sessions(
      digest TEXT PRIMARY KEY, account INTEGER REFERENCES accounts(id) NOT NULL, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS teams(id INTEGER PRIMARY KEY REFERENCES workspace(id),name TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS memberships(
      team INTEGER NOT NULL REFERENCES teams(id),account INTEGER NOT NULL REFERENCES accounts(id),
      role TEXT NOT NULL CHECK(role IN ('owner','editor','viewer')),
      prefs TEXT NOT NULL DEFAULT '{"read":[],"favorites":[]}', PRIMARY KEY(team,account)
    );
    CREATE TABLE IF NOT EXISTS invites(
      id INTEGER PRIMARY KEY AUTOINCREMENT,team INTEGER NOT NULL REFERENCES teams(id),
      role TEXT NOT NULL CHECK(role IN ('owner','editor','viewer')),digest TEXT UNIQUE NOT NULL,expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS avatars(account INTEGER PRIMARY KEY REFERENCES accounts(id),version TEXT NOT NULL,data BLOB NOT NULL);
    CREATE INDEX IF NOT EXISTS sessionExpiry ON sessions(expires);`);
  setupInvites(db);
  setupTokens(db);
}
export function token() {
  return randomBytes(32).toString("base64url");
}
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export function derive(password: string, salt: string) {
  return new Promise<Buffer>((ok, fail) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 },
      (err, bytes) => (err ? fail(err) : ok(bytes)),
    ),
  );
}
export type Account = Omit<User, "primary"> & {
  personal: number;
  demo: number;
};
const day = 86400000;
const credentials = z.object({
  email: z
    .email()
    .max(254)
    .transform((s) => s.toLowerCase()),
  password: z.string().min(10).max(256),
});
export const displayName = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u);
const register = credentials.extend({ name: displayName });
const cookieName = (req: IncomingMessage) =>
  cloud
    ? "__Host-near_session"
    : "near_session_" + req.headers.host?.split(":").at(-1);
export function sessionKey(req: IncomingMessage) {
  const prefix = cookieName(req) + "=";
  const secret = req.headers.cookie
    ?.split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(prefix))
    ?.slice(prefix.length);
  return secret ? digest(secret) : "";
}
export function account(db: DatabaseSync, key: string) {
  return db
    .prepare(
      "SELECT a.id,a.name,a.email,a.personal,a.demo FROM sessions s JOIN accounts a ON a.id=s.account WHERE s.digest=? AND s.expires>?",
    )
    .get(key, Date.now()) as Account | undefined;
}
export function photoPath(db: DatabaseSync, user: number) {
  const row = db
    .prepare("SELECT version FROM avatars WHERE account=?")
    .get(user);
  return row && "/api/avatar?user=" + user + "&v=" + row.version;
}
export function session(db: DatabaseSync, user: Account): Session {
  const teams = db
    .prepare(
      "SELECT t.id,t.name,m.role,json_extract(w.content,'$.teamIcon') icon FROM memberships m JOIN teams t ON m.team=t.id JOIN workspace w ON w.id=t.id WHERE m.account=? ORDER BY t.name",
    )
    .all(user.id) as Team[];
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      photo: photoPath(db, user.id),
      primary: user.personal === PERSONAL,
    },
    teams,
    cloud,
  };
}
export function firstRun(db: DatabaseSync) {
  return !db.prepare("SELECT 1 FROM accounts LIMIT 1").get();
}
export function allocate(db: DatabaseSync, data: unknown) {
  return Number(
    db
      .prepare("INSERT INTO workspace(rev,content) VALUES(0,?)")
      .run(JSON.stringify(data)).lastInsertRowid,
  );
}

export function authentication(db: DatabaseSync) {
  // By address and email, so a stranger cannot lock someone else out.
  const failures = limiter(6, 60000);
  const visitors = limiter(30, 15 * 60000);
  let busy = 0;
  return async (
    req: IncomingMessage,
    res: ServerResponse,
    body: Record<string, unknown>,
  ) => {
    const key = sessionKey(req);
    function setCookie(secret: string, seconds: number) {
      res.setHeader(
        "Set-Cookie",
        cookieName(req) +
          "=" +
          secret +
          "; HttpOnly; SameSite=Strict; " +
          (cloud ? "Secure; Path=/" : "Path=/api") +
          "; Max-Age=" +
          seconds,
      );
    }
    if (body.action === "logout") {
      db.prepare("DELETE FROM sessions WHERE digest=?").run(key);
      setCookie("", 0);
      return { user: null };
    }
    const signup = body.action === "register";
    if (!signup && body.action !== "login")
      throw new ApiError(400, "Invalid action.");
    const { email, password } = credentials.parse(body);
    const name = signup ? register.parse(body).name : "";
    const address = clientAddress(req);
    const attempt = address + " " + email;
    if (
      busy >= 2 ||
      failures.blocked(attempt) ||
      (cloud && visitors.blocked(address))
    )
      throw new ApiError(429, "Too many attempts. Try again later.");
    failures.add(attempt);
    visitors.add(address);
    // Refuse strangers before spending time and memory on their password.
    const invited = signup && (cloud || !!body.code);
    const code = invited ? codeDigest(body.code) : "";
    if (invited) admission(db, code);
    const stored = db
      .prepare("SELECT id,salt,verifier FROM accounts WHERE email=?")
      .get(email) as { id: number; salt: string; verifier: string } | undefined;
    const salt = signup || !stored ? token() : stored.salt;
    busy++;
    let hash: Buffer;
    try {
      hash = await derive(password, salt);
    } finally {
      busy--;
    }
    if (
      !signup &&
      (!stored || !timingSafeEqual(hash, Buffer.from(stored.verifier, "hex")))
    )
      throw new ApiError(401, "Incorrect email or password.");
    const secret = token();
    const result = transaction(db, () => {
      let id = stored?.id;
      const entry = invited ? admission(db, code) : undefined;
      if (entry?.account) {
        id = entry.account;
        if (stored && stored.id !== id)
          throw new ApiError(409, "Email already registered. Sign in instead.");
        db.prepare(
          "UPDATE accounts SET email=?,salt=?,verifier=? WHERE id=?",
        ).run(email, salt, hash.toString("hex"), id);
        for (const table of ["claims", "sessions", "tokens"])
          db.prepare(`DELETE FROM ${table} WHERE account=?`).run(id);
        const owner = db
          .prepare(
            "SELECT id,name,email,personal,demo FROM accounts WHERE id=?",
          )
          .get(id) as Account;
        rename(db, owner, name);
      } else if (signup) {
        if (db.prepare("SELECT 1 FROM accounts WHERE email=?").get(email))
          throw new ApiError(409, "Email already registered. Sign in instead.");
        const first = firstRun(db);
        const personal = first ? PERSONAL : allocate(db, emptyWorkspace());
        const demoId = first ? 1 : allocate(db, demo());
        id = Number(
          db
            .prepare(
              "INSERT INTO accounts(name,email,salt,verifier,personal,demo) VALUES(?,?,?,?,?,?)",
            )
            .run(name, email, salt, hash.toString("hex"), personal, demoId)
            .lastInsertRowid,
        );
        if (entry?.team)
          joinTeam(db, { id, name, email, personal, demo: demoId }, code);
      }
      db.prepare("DELETE FROM sessions WHERE digest=? OR expires<=?").run(
        key,
        Date.now(),
      );
      db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
        digest(secret),
        id!,
        Date.now() + 7 * day,
      );
      return session(db, account(db, digest(secret))!);
    });
    failures.clear(attempt);
    setCookie(secret, (7 * day) / 1000);
    return result;
  };
}
