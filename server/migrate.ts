// Copies a personal NEAR database into a new one organized in teams.
// The source is opened read-only and is never changed.
import { backup, DatabaseSync } from "node:sqlite";
import { chmodSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { join, resolve } from "node:path";
import { emptyWorkspace, type Workspace } from "../src/workspace.ts";
import { record } from "./audit.ts";
import { allocate, setupAccounts } from "./auth.ts";
import { setupInbox } from "./inbox.ts";
import { reserveAccount } from "./people.ts";
import { openStore, PERSONAL, read, transaction, write } from "./store.ts";
import { payload } from "./teamData.ts";
import { people } from "./teams.ts";

export type Plan = {
  team: string;
  projects: string[];
  people: { name: string; role: string; teams: string[] }[];
};
export async function migrate(source: string, target: string, plan: Plan) {
  const file = join(target, "workspace.sqlite");
  if (existsSync(file)) throw new Error("The destination already has data.");
  mkdirSync(target, { recursive: true, mode: 0o700 });
  const origin = new DatabaseSync(source, { readOnly: true });
  await backup(origin, file);
  origin.close();
  chmodSync(file, 0o600);
  process.env.NEAR_DATA = target;
  const db = openStore(target);
  try {
    setupAccounts(db);
    setupInbox(db);
    return transaction(db, () => reorganize(db, plan));
  } catch (e) {
    db.close();
    rmSync(file);
    throw e;
  } finally {
    if (db.isOpen) db.close();
  }
}
function reorganize(db: DatabaseSync, plan: Plan) {
  const owner = db
    .prepare("SELECT id FROM accounts WHERE personal=?")
    .get(PERSONAL);
  if (!owner) throw new Error("Create the first account before migrating.");
  const uid = Number(owner.id);
  const { data } = read(db);
  // Inside a team, names must match accounts. The first profile is the owner.
  const me = data.people[0].name;
  db.prepare("UPDATE accounts SET name=? WHERE id=?").run(me, uid);

  const teams = new Map<string, number>();
  const join = (team: number, account: number, role: string) =>
    db
      .prepare("INSERT INTO memberships(team,account,role) VALUES(?,?,?)")
      .run(team, account, role);
  for (const name of [plan.team, ...plan.projects]) {
    if (teams.has(name)) throw new Error("Repeated team: " + name);
    const id = allocate(db, emptyWorkspace());
    db.prepare("INSERT INTO teams VALUES(?,?)").run(id, name);
    join(id, uid, "owner");
    teams.set(name, id);
  }
  for (const p of plan.people) {
    const { id } = reserveAccount(db, p.name);
    for (const name of p.teams) {
      const team = teams.get(name);
      if (!team) throw new Error("Unknown team: " + name);
      join(team, id, p.role);
    }
  }
  const main = teams.get(plan.team)!;
  const roster = people(db, main);
  const missing = data.people.filter(
    (p) => !roster.some((m) => m.name === p.name),
  );
  if (missing.length)
    throw new Error(
      "People without an account in " +
        plan.team +
        ": " +
        missing.map((p) => p.name).join(", "),
    );

  const content: Workspace = {
    ...structuredClone(data),
    people: roster,
    read: [],
    favorites: [],
  };
  // Everything must survive the stricter checks that every team save goes through.
  const accepted: Workspace = payload.parse(content);
  for (const i of content.issues) {
    const same = accepted.issues.find((a) => a.id === i.id)!;
    if (i.github) same.github = i.github;
  }
  const plain = (v: unknown) => JSON.parse(JSON.stringify(v));
  if (!isDeepStrictEqual(plain(accepted), plain(content)))
    throw new Error("Some content is not supported in teams.");

  db.prepare("UPDATE workspace SET content=? WHERE id=?").run(
    JSON.stringify(content),
    main,
  );
  db.prepare("UPDATE memberships SET prefs=? WHERE team=? AND account=?").run(
    JSON.stringify({ read: data.read, favorites: data.favorites }),
    main,
    uid,
  );
  for (const table of [
    "uploads",
    "audit",
    "inbox",
    "channels",
    "outbox",
    "repos",
  ])
    db.prepare(`UPDATE ${table} SET space=? WHERE space=?`).run(main, PERSONAL);
  db.prepare("UPDATE workspace SET rev=rev+1,content='null' WHERE id=?").run(
    PERSONAL,
  );
  db.exec("DELETE FROM sessions");
  record(db, main, me, "Access", "Team", "Moved from the personal workspace");

  for (const name of plan.projects) {
    const id = teams.get(name)!;
    const created = read(db, id);
    created.data.people = people(db, id);
    created.data.projects = [
      { name, description: "", color: "#9473ff", initiative: "" },
    ];
    write(db, id, created.rev, created.data, undefined, uid, me);
  }
  return {
    issues: content.issues.length,
    projects: content.projects.length,
    documents: content.documents.length,
    attachments: Number(
      db.prepare("SELECT count(*) n FROM uploads WHERE space=?").get(main)!.n,
    ),
    teams: [...teams].map(([name, id]) => ({
      name,
      members: db
        .prepare(
          "SELECT a.name||' ('||m.role||')' who FROM memberships m JOIN accounts a ON a.id=m.account WHERE m.team=? ORDER BY a.id",
        )
        .all(id)
        .map((r) => r.who),
    })),
  };
}
if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      team: { type: "string" },
      project: { type: "string", multiple: true },
      person: { type: "string", multiple: true },
    },
  });
  const [source, target] = positionals;
  if (!source || !target || !values.team) {
    console.error(
      'node server/migrate.ts <workspace.sqlite> <new folder> --team "Main" --project "Other" --person "Name:owner:Main,Other"',
    );
    process.exit(1);
  }
  const summary = await migrate(resolve(source), resolve(target), {
    team: values.team,
    projects: values.project ?? [],
    people: (values.person ?? []).map((p) => {
      const [name, role, teams] = p.split(":");
      return { name, role, teams: (teams ?? "").split(",") };
    }),
  });
  console.log(JSON.stringify(summary, null, 2));
}
