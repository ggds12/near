import { record } from "./audit.ts";
import { admission, codeDigest } from "./invites.ts";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import type { Team, Member, TeamInfo } from "../src/access.ts";
import { emptyWorkspace } from "../src/workspace.ts";
import {
  type Account,
  ApiError,
  allocate,
  displayName,
  photoPath,
  digest,
  token,
} from "./auth.ts";
import { read, write, transaction } from "./store.ts";

const role = z.enum(["owner", "editor", "viewer"]);
const id = z.number().int().positive();
export function membership(db: DatabaseSync, team: number, user: number) {
  return db
    .prepare(
      "SELECT t.id,t.name,m.role FROM teams t JOIN memberships m ON m.team=t.id WHERE m.account=? AND t.id=?",
    )
    .get(user, team) as Team | undefined;
}
export function roster(db: DatabaseSync, team: number) {
  return db
    .prepare(
      "SELECT a.id,a.name,m.role FROM memberships m JOIN accounts a ON a.id=m.account WHERE m.team=? ORDER BY m.role='owner' DESC,a.id",
    )
    .all(team) as Member[];
}
export function teamInfo(db: DatabaseSync, team: Team): TeamInfo {
  const invites =
    team.role === "owner"
      ? (db
          .prepare(
            "SELECT id,role,expires FROM invites WHERE team=? AND expires>? ORDER BY id DESC",
          )
          .all(team.id, Date.now()) as TeamInfo["invites"])
      : [];
  return { members: roster(db, team.id), invites };
}
export function people(db: DatabaseSync, team: number) {
  return roster(db, team).map(({ id, name }) => {
    const photo = photoPath(db, id);
    return photo ? { name, photo } : { name };
  });
}
function syncPeople(db: DatabaseSync, team: number, actor: string) {
  const { rev, data } = read(db, team);
  data.people = people(db, team);
  for (const item of data.issues)
    if (item.assignee && !data.people.some((p) => p.name === item.assignee))
      item.assignee = "";
  write(db, team, rev, data, undefined, undefined, actor);
}
/** Runs inside the caller's transaction. */
export function joinTeam(db: DatabaseSync, user: Account, hash: string) {
  const { team, role } = admission(db, hash);
  if (!team || !role) throw new ApiError(404, "Invalid invitation.");
  if (membership(db, team, user.id))
    throw new ApiError(409, "You are already a member.");
  if (
    roster(db, team).some(
      (p) => p.name.toLowerCase() === user.name.toLowerCase(),
    )
  )
    throw new ApiError(
      409,
      "A member with this display name is already on this team.",
    );
  db.prepare("INSERT INTO memberships(team,account,role) VALUES(?,?,?)").run(
    team,
    user.id,
    role,
  );
  db.prepare("DELETE FROM invites WHERE digest=?").run(hash);
  syncPeople(db, team, user.name);
  return team;
}
export function teamAction(
  db: DatabaseSync,
  user: Account,
  body: Record<string, unknown>,
) {
  return transaction(db, () => {
    const action = body.action;
    if (action === "create") {
      const name = displayName.parse(body.name);
      const data = emptyWorkspace();
      data.people = [{ name: user.name }];
      const team = allocate(db, data);
      db.prepare("INSERT INTO teams VALUES(?,?)").run(team, name);
      db.prepare(
        "INSERT INTO memberships(team,account,role) VALUES(?,?,'owner')",
      ).run(team, user.id);
      const created = read(db, team);
      created.data.people = people(db, team);
      db.prepare("UPDATE workspace SET content=? WHERE id=?").run(
        JSON.stringify(created.data),
        team,
      );
      record(db, team, user.name, "Access", "Team", "Created");
      return { team };
    }
    if (action === "join") {
      const hash = codeDigest(body.code);
      const invite = admission(db, hash);
      if (invite.account)
        throw new ApiError(
          409,
          "This invitation creates an account. Sign out to use it.",
        );
      return { team: joinTeam(db, user, hash) };
    }
    const team = id.parse(body.team);
    if (membership(db, team, user.id)?.role !== "owner")
      throw new ApiError(403, "Only the owner can manage this team.");
    if (action === "invite") {
      const code = token();
      const expires = Date.now() + 24 * 60 * 60 * 1000;
      db.prepare("DELETE FROM invites WHERE expires<=?").run(Date.now());
      db.prepare(
        "INSERT INTO invites(team,role,digest,expires) VALUES (?,?,?,?)",
      ).run(team, role.parse(body.role), digest(code), expires);
      record(
        db,
        team,
        user.name,
        "Access",
        "Invitation",
        "Created · " + body.role,
      );
      return { team, code, expires };
    }
    if (action === "revoke") {
      record(db, team, user.name, "Access", "Invitation", "Revoked");
      db.prepare("DELETE FROM invites WHERE team=? AND id=?").run(
        team,
        id.parse(body.invite),
      );
      return { team };
    }
    const target = id.parse(body.member);
    if (target === user.id || !membership(db, team, target))
      throw new ApiError(403, "Invalid member.");
    const name = roster(db, team).find((m) => m.id === target)!.name;
    if (action === "role")
      db.prepare(
        "UPDATE memberships SET role=? WHERE account=? AND team=?",
      ).run(role.parse(body.role), target, team);
    else if (action === "remove") {
      db.prepare("DELETE FROM memberships WHERE team=? AND account=?").run(
        team,
        target,
      );
      syncPeople(db, team, user.name);
    } else throw new ApiError(400, "Invalid action.");
    record(
      db,
      team,
      user.name,
      "Access",
      name,
      action === "role" ? "Role → " + body.role : "Access removed",
    );
    return { team };
  });
}
