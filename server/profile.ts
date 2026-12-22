import { randomBytes, timingSafeEqual } from "node:crypto";
import type { ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { record } from "./audit.ts";
import {
  ApiError,
  derive,
  displayName,
  session,
  type Account,
} from "./auth.ts";
import { read, transaction, write } from "./store.ts";
import { people, roster } from "./teams.ts";

const password = z.string().min(10).max(256);
const teamsOf = (db: DatabaseSync, user: number) =>
  db
    .prepare("SELECT team FROM memberships WHERE account=?")
    .all(user)
    .map((r) => Number(r.team));

// Names identify members inside team content, so a rename updates every reference.
function refresh(db: DatabaseSync, user: Account, name: string) {
  for (const team of teamsOf(db, user.id)) {
    const { rev, data } = read(db, team);
    const swap = (v: string) => (v === user.name ? name : v);
    data.people = people(db, team);
    if (name !== user.name) {
      for (const i of data.issues) {
        i.assignee = swap(i.assignee);
        if (i.creator) i.creator = swap(i.creator);
        for (const a of i.activity) if (a.author) a.author = swap(a.author);
      }
      for (const p of data.projects) {
        if (p.lead) p.lead = swap(p.lead);
        p.members = p.members?.map(swap);
      }
      for (const i of data.initiatives) if (i.owner) i.owner = swap(i.owner);
      for (const r of data.rules ?? []) {
        if (r.event === "assignee") r.match = swap(r.match);
        if (r.action === "assignee") r.value = swap(r.value);
      }
      for (const p of data.presets ?? []) p.person = swap(p.person);
      for (const v of data.views)
        if (v.filters.assignee) v.filters.assignee = swap(v.filters.assignee);
      record(
        db,
        team,
        name,
        "Member",
        name,
        "Renamed · " + user.name + " → " + name,
      );
    }
    write(db, team, rev, data, undefined, undefined, name, true);
  }
}
export function rename(db: DatabaseSync, user: Account, value: unknown) {
  const name = displayName.parse(value);
  if (name === user.name) return;
  for (const team of teamsOf(db, user.id))
    if (
      roster(db, team).some(
        (m) => m.id !== user.id && m.name.toLowerCase() === name.toLowerCase(),
      )
    )
      throw new ApiError(409, "Someone on your team already uses this name.");
  db.prepare("UPDATE accounts SET name=? WHERE id=?").run(name, user.id);
  refresh(db, user, name);
}
function setPhoto(db: DatabaseSync, user: Account, value: unknown) {
  if (value === null)
    db.prepare("DELETE FROM avatars WHERE account=?").run(user.id);
  else {
    const data = Buffer.from(z.string().max(120000).parse(value), "base64");
    // The browser always sends a resized JPEG.
    if (data.length < 100 || data.readUInt16BE(0) !== 0xffd8)
      throw new ApiError(400, "Choose a PNG, JPEG or WebP image.");
    db.prepare("INSERT OR REPLACE INTO avatars VALUES(?,?,?)").run(
      user.id,
      randomBytes(6).toString("hex"),
      data,
    );
  }
  refresh(db, user, user.name);
}
export function sessionCount(db: DatabaseSync, user: Account) {
  return Number(
    db
      .prepare("SELECT count(*) n FROM sessions WHERE account=? AND expires>?")
      .get(user.id, Date.now())!.n,
  );
}
export function profiles(db: DatabaseSync) {
  const attempts = new Map<number, number[]>();
  return async (user: Account, key: string, input: Record<string, unknown>) => {
    const action = input.action;
    if (action === "password") {
      const next = password.parse(input.next);
      const recent = (attempts.get(user.id) ?? []).filter(
        (t) => Date.now() - t < 60000,
      );
      if (recent.length >= 5)
        throw new ApiError(429, "Too many attempts. Try again in a minute.");
      attempts.set(user.id, [...recent, Date.now()]);
      const stored = db
        .prepare("SELECT salt,verifier FROM accounts WHERE id=?")
        .get(user.id)!;
      const given = await derive(
        z.string().max(256).parse(input.current),
        String(stored.salt),
      );
      if (!timingSafeEqual(given, Buffer.from(String(stored.verifier), "hex")))
        throw new ApiError(403, "The current password is incorrect.");
      const salt = randomBytes(32).toString("base64url");
      const verifier = (await derive(next, salt)).toString("hex");
      transaction(db, () => {
        db.prepare("UPDATE accounts SET salt=?,verifier=? WHERE id=?").run(
          salt,
          verifier,
          user.id,
        );
        db.prepare("DELETE FROM sessions WHERE account=? AND digest!=?").run(
          user.id,
          key,
        );
      });
      attempts.delete(user.id);
    } else if (action === "sessions")
      db.prepare("DELETE FROM sessions WHERE account=? AND digest!=?").run(
        user.id,
        key,
      );
    else if (action === "name" || action === "photo")
      transaction(db, () =>
        action === "name"
          ? rename(db, user, input.name)
          : setPhoto(db, user, input.photo),
      );
    else throw new ApiError(400, "Invalid action.");
    const name = String(
      db.prepare("SELECT name FROM accounts WHERE id=?").get(user.id)!.name,
    );
    return {
      ...session(db, { ...user, name }),
      sessions: sessionCount(db, user),
    };
  };
}
// Only the person and people who share a team with them can load the picture.
export function sendAvatar(
  db: DatabaseSync,
  viewer: number,
  target: number,
  res: ServerResponse,
) {
  const row = db
    .prepare(
      `SELECT data FROM avatars WHERE account=? AND (account=? OR EXISTS(
        SELECT 1 FROM memberships a JOIN memberships b USING(team) WHERE a.account=? AND b.account=avatars.account))`,
    )
    .get(target, viewer, viewer);
  res.statusCode = row ? 200 : 404;
  if (row) {
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=86400");
    res.setHeader("Vary", "Cookie");
  }
  res.end(row ? (row.data as Uint8Array) : "");
}
