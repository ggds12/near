import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { DatabaseSync } from "node:sqlite";
import { read, write, transaction, PERSONAL } from "./store.ts";
import { closed, today, type Issue } from "../src/workspace.ts";

const run = promisify(execFile);
const query = `query NearRepository($owner:String!, $repo:String!){
  viewer{login}
  repository(owner:$owner,name:$repo){
    nameWithOwner
    refs(refPrefix:"refs/heads/",first:100,orderBy:{field:TAG_COMMIT_DATE,direction:DESC}){
      nodes{name target{... on Commit{oid messageHeadline}}} pageInfo{hasNextPage}
    }
    pullRequests(first:100,orderBy:{field:UPDATED_AT,direction:DESC}){
      nodes{number title headRefName isCrossRepository state isDraft reviewDecision latestReviews(first:20){nodes{state}}}
      pageInfo{hasNextPage}
    }
  }
}`;
type Branch = {
  name: string;
  target: { oid: string; messageHeadline: string };
};
type PR = {
  number: number;
  title: string;
  headRefName: string;
  isCrossRepository: boolean;
  state: "OPEN" | "MERGED" | "CLOSED";
  isDraft: boolean;
  reviewDecision: string | null;
  latestReviews?: { nodes: { state: string }[] };
};
export type Snapshot = {
  repo: string;
  account: string;
  limited: boolean;
  branches: Branch[];
  pulls: PR[];
};
export const validRepo = (s: string) =>
  /^[a-z\d][a-z\d-]{0,38}\/(?!\.{1,2}$)[a-z\d_.-]{1,100}$/i.test(s);
type Reply = {
  errors?: unknown[];
  data?: {
    viewer: { login: string };
    repository?: {
      nameWithOwner: string;
      refs: { nodes: Branch[]; pageInfo: { hasNextPage: boolean } };
      pullRequests: { nodes: PR[]; pageInfo: { hasNextPage: boolean } };
    };
  };
};
/** A server uses a read-only key. On a computer, the GitHub CLI has the login. */
async function ask(owner: string, repo: string): Promise<Reply> {
  const key = process.env.NEAR_GITHUB_TOKEN;
  if (key) {
    const r = await fetch("https://api.github.com/graphql", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        "User-Agent": "near-workspace",
      },
      body: JSON.stringify({ query, variables: { owner, repo } }),
    });
    if (!r.ok) throw new Error();
    return (await r.json()) as Reply;
  }
  const { stdout } = await run(
    "gh",
    [
      "api",
      "--hostname",
      "github.com",
      "graphql",
      "-f",
      "query=" + query,
      "-f",
      "owner=" + owner,
      "-f",
      "repo=" + repo,
    ],
    {
      encoding: "utf8",
      timeout: 20000,
      maxBuffer: 4 * 1024 * 1024,
      env: {
        ...process.env,
        GH_PROMPT_DISABLED: "1",
        GH_NO_UPDATE_NOTIFIER: "1",
      },
    },
  );
  return JSON.parse(stdout);
}
export async function fetchRepo(repo: string): Promise<Snapshot> {
  if (!validRepo(repo)) throw new Error("Enter a repository as owner/name.");
  const [owner, name] = repo.split("/");
  try {
    const { data, errors } = await ask(owner, name);
    if (errors?.length || !data?.repository) throw new Error();
    const r = data.repository;
    return {
      repo: r.nameWithOwner,
      account: data.viewer.login,
      limited:
        r.refs.pageInfo.hasNextPage || r.pullRequests.pageInfo.hasNextPage,
      branches: r.refs.nodes,
      pulls: r.pullRequests.nodes,
    };
  } catch {
    throw new Error(
      "Cannot read this repository. Check its name and the GitHub access of this NEAR server, then retry.",
    );
  }
}
function mentions(s: string, id: number) {
  return new RegExp("(?:^|[^a-z0-9])NEA-" + id + "(?![a-z0-9])", "i").test(s);
}
function analyze(item: Issue, snap: Snapshot) {
  const match = (s: string) => mentions(s, item.id);
  const prs = snap.pulls.filter(
    (p) => !p.isCrossRepository && (match(p.title) || match(p.headRefName)),
  );
  const open = prs.filter((p) => p.state === "OPEN");
  const branches = snap.branches.filter(
    (b) => match(b.name) || match(b.target.messageHeadline),
  );
  const links = [
    ...prs.map((p) => ({
      label: "#" + p.number + " · " + p.title,
      path: "pull/" + p.number,
    })),
    ...branches.map((b) => ({
      label: b.name,
      path: "tree/" + b.name.split("/").map(encodeURIComponent).join("/"),
    })),
    ...Array.from(new Map(branches.map((b) => [b.target.oid, b])).values()).map(
      (b) => ({
        label: b.target.oid.slice(0, 7) + " · " + b.target.messageHeadline,
        path: "commit/" + b.target.oid,
      }),
    ),
  ];
  const progress = open.some(
    (p) =>
      p.isDraft ||
      p.reviewDecision === "CHANGES_REQUESTED" ||
      (!p.reviewDecision &&
        p.latestReviews?.nodes.some((r) => r.state === "CHANGES_REQUESTED")),
  );
  const status = open.length
    ? progress
      ? "In Progress"
      : "In Review"
    : prs.some((p) => p.state === "MERGED")
      ? "Done"
      : branches.some(
            (b) => match(b.name) && !prs.some((p) => p.headRefName === b.name),
          )
        ? "In Progress"
        : "";
  const fingerprint = JSON.stringify([
    status,
    open.map((p) => p.number).sort(),
    prs
      .filter((p) => p.state === "MERGED")
      .map((p) => p.number)
      .sort(),
    branches
      .filter((b) => match(b.name))
      .map((b) => b.name)
      .sort(),
  ]);
  return { links, status, fingerprint, hasOpen: open.length > 0 };
}

type Config = {
  repo: string;
  account: string;
  synced: string;
  snapshot: string;
};
type Meta = {
  seen: Record<string, string>;
  limited: boolean;
  changed: number;
  branches: number;
  pulls: number;
};
export function setupRepos(db: DatabaseSync) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS repos(space INTEGER PRIMARY KEY, repo TEXT NOT NULL, synced TEXT NOT NULL, snapshot TEXT NOT NULL, account TEXT NOT NULL)",
  );
  // Only the personal workspace could be connected before teams could.
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE name='github'").get())
    db.exec(`BEGIN IMMEDIATE;
      INSERT OR IGNORE INTO repos SELECT ${PERSONAL},repo,synced,snapshot,account FROM github;
      DROP TABLE github;
      COMMIT;`);
}
export function connections(db: DatabaseSync) {
  return db.prepare("SELECT space,repo FROM repos").all() as {
    space: number;
    repo: string;
  }[];
}
const load = (db: DatabaseSync, space: number) =>
  db.prepare("SELECT * FROM repos WHERE space=?").get(space) as
    Config | undefined;
export function connection(db: DatabaseSync, space = PERSONAL) {
  const config = load(db, space);
  if (!config) return null;
  const { seen, ...stats }: Meta = JSON.parse(config.snapshot);
  return {
    repo: config.repo,
    account: config.account,
    synced: config.synced,
    ...stats,
  };
}
export function applySnapshot(
  db: DatabaseSync,
  snap: Snapshot,
  space = PERSONAL,
) {
  return transaction(db, () => {
    const previous = load(db, space);
    if (
      previous &&
      (previous.repo !== snap.repo || previous.account !== snap.account)
    )
      throw new Error(
        "Repository or account changed. Disconnect before switching.",
      );
    const old: Record<string, string> = previous
      ? JSON.parse(previous.snapshot).seen
      : {};
    const meta: Meta = {
      seen: {},
      limited: snap.limited,
      changed: 0,
      branches: snap.branches.length,
      pulls: snap.pulls.length,
    };
    const { rev, data } = read(db, space);
    let dirty = false;
    for (const item of data.issues) {
      if (item.archived) continue;
      const { status, links, fingerprint, hasOpen } = analyze(item, snap);
      if (!links.length) {
        if (item.github?.repo === snap.repo && !snap.limited) {
          delete item.github;
          dirty = true;
        }
        continue;
      }
      const github = { repo: snap.repo, links };
      if (JSON.stringify(item.github) !== JSON.stringify(github)) {
        item.github = github;
        dirty = true;
      }
      meta.seen[item.id] = fingerprint;
      // Respect manual edits until the relevant branch or PR state changes.
      if (
        !status ||
        closed(item) ||
        status === item.status ||
        old[item.id] === fingerprint
      )
        continue;
      if (!hasOpen && status === "In Progress" && item.status === "In Review")
        continue;
      item.activity.push({
        date: today(),
        text: "GitHub · " + snap.repo + " · " + item.status + " → " + status,
      });
      item.status = status;
      meta.changed++;
      dirty = true;
    }
    if (dirty) write(db, space, rev, data, undefined, undefined, "GitHub");
    db.prepare(
      "INSERT OR REPLACE INTO repos(space,repo,account,synced,snapshot) VALUES(?,?,?,?,?)",
    ).run(
      space,
      snap.repo,
      snap.account,
      new Date().toISOString(),
      JSON.stringify(meta),
    );
    return connection(db, space);
  });
}
export function disconnect(db: DatabaseSync, space = PERSONAL) {
  transaction(db, () => {
    const { rev, data } = read(db, space);
    if (data.issues.some((i) => i.github)) {
      data.issues.forEach((i) => delete i.github);
      write(db, space, rev, data, undefined, undefined, "GitHub");
    }
    db.prepare("DELETE FROM repos WHERE space=?").run(space);
  });
}
