import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import type { Workspace, Issue } from "../src/workspace.ts";
import { stage } from "../src/operations.ts";
import { record } from "./audit.ts";
import { ApiError } from "./auth.ts";
const providers = ["Slack", "Discord"] as const;
type Provider = (typeof providers)[number];
export function setupChannels(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS channels(space INTEGER, provider TEXT, target TEXT NOT NULL, mode TEXT, generation TEXT, result TEXT, PRIMARY KEY(space,provider));
 CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, space INTEGER, provider TEXT, generation TEXT, message TEXT);`);
}
export function channelInfo(db: DatabaseSync, space: number) {
  return db
    .prepare("SELECT provider,mode,result FROM channels WHERE space=?")
    .all(space);
}
export function validTarget(provider: Provider, value: string) {
  return (
    value.length < 600 &&
    (provider === "Slack"
      ? /^https:\/\/hooks\.slack\.com\/services\/[\w-]+\/[\w-]+\/[\w-]+$/
      : /^https:\/\/discord\.com\/api\/webhooks\/\d+\/[\w.-]+$/
    ).test(value)
  );
}
const options = z.object({
  provider: z.enum(providers),
  action: z.enum(["connect", "disconnect", "mode"]),
  target: z.string().trim().optional(),
  mode: z
    .enum(["Paused", "Status changes", "Created and status changes"])
    .default("Paused"),
});
export function configure(
  db: DatabaseSync,
  space: number,
  actor: string,
  input: unknown,
) {
  const { action, provider, target, mode } = options.parse(input);
  if (action === "connect") {
    if (!target || !validTarget(provider, target))
      throw new ApiError(
        400,
        "Use the incoming webhook URL from " + provider + ".",
      );
    db.prepare(
      "INSERT OR REPLACE INTO channels VALUES(?,?,?,'Paused',?,'')",
    ).run(space, provider, target, randomUUID());
  } else if (action === "disconnect") {
    db.prepare("DELETE FROM channels WHERE space=? AND provider=?").run(
      space,
      provider,
    );
  } else {
    if (
      !db
        .prepare(
          "UPDATE channels SET mode=?, generation=?, result='' WHERE space=? AND provider=?",
        )
        .run(mode, randomUUID(), space, provider).changes
    )
      throw new ApiError(409, "Connect first.");
  }
  db.prepare("DELETE FROM outbox WHERE space=? AND provider=?").run(
    space,
    provider,
  );
  record(
    db,
    space,
    actor,
    "Integration",
    provider,
    action === "mode"
      ? mode
      : action === "connect"
        ? "Connected · paused"
        : "Disconnected",
  );
  return channelInfo(db, space);
}
function summary(i: Issue, data: Workspace) {
  return ("NEA-" + i.id + " · " + i.title + " · " + stage(data, i.status))
    .replace(/[\r\n\t]/g, " ")
    .slice(0, 200);
}
export function enqueue(
  db: DatabaseSync,
  space: number,
  old: Workspace,
  data: Workspace,
) {
  const active = db
    .prepare(
      "SELECT provider,mode,generation FROM channels WHERE space=? AND mode!='Paused'",
    )
    .all(space);
  if (!active.length) return;
  const previous = new Map(old.issues.map((i) => [i.id, i]));
  for (const c of active) {
    const lines: string[] = [];
    for (const i of data.issues) {
      if (i.archived) continue;
      const prior = previous.get(i.id);
      if (
        prior
          ? prior.status !== i.status
          : c.mode === "Created and status changes"
      )
        lines.push((prior ? "Updated " : "Created ") + summary(i, data));
    }
    if (!lines.length) continue;
    const message =
      lines.slice(0, 6).join("\n") +
      (lines.length > 6 ? "\n+" + (lines.length - 6) + " more changes" : "");
    db.prepare(
      "INSERT INTO outbox(space,provider,generation,message) VALUES(?,?,?,?)",
    ).run(space, c.provider, c.generation, message);
  }
}
export function messageBody(provider: Provider, message: string) {
  return provider === "Discord"
    ? { content: message, allowed_mentions: { parse: [] }, flags: 4 }
    : {
        text: message
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;"),
        mrkdwn: false,
        unfurl_links: false,
        unfurl_media: false,
      };
}
async function dispatch(
  post: typeof fetch,
  provider: Provider,
  target: string,
  message: string,
) {
  try {
    const res = await post(target, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(9000),
      body: JSON.stringify(messageBody(provider, message)),
    });
    await res.body?.cancel();
    return res.ok ? "Delivered" : "Failed · HTTP " + res.status;
  } catch {
    return "Delivery failed";
  }
}
function report(
  db: DatabaseSync,
  space: number,
  provider: Provider,
  generation: string,
  result: string,
  actor = "NEAR",
) {
  if (
    db
      .prepare(
        "UPDATE channels SET result=? WHERE space=? AND provider=? AND generation=?",
      )
      .run(
        result + " · " + new Date().toISOString(),
        space,
        provider,
        generation,
      ).changes
  )
    record(db, space, actor, "Integration", provider, result);
}
// A test is sent only on an explicit click and never includes workspace content.
export async function sendTest(
  db: DatabaseSync,
  space: number,
  actor: string,
  input: unknown,
  post: typeof fetch,
  closed: () => boolean,
) {
  const { provider } = z.object({ provider: z.enum(providers) }).parse(input);
  const row = db
    .prepare(
      "SELECT target,generation FROM channels WHERE space=? AND provider=?",
    )
    .get(space, provider);
  if (!row || !validTarget(provider, String(row.target)))
    throw new ApiError(409, "Connect first.");
  const result = await dispatch(
    post,
    provider,
    String(row.target),
    "Test message from NEAR. This channel is connected.",
  );
  if (closed()) return [];
  report(
    db,
    space,
    provider,
    String(row.generation),
    "Test · " + result,
    actor,
  );
  return channelInfo(db, space);
}
// Claim once before dispatch so server restarts cannot duplicate a post.
export async function deliver(
  db: DatabaseSync,
  post: typeof fetch,
  closed: () => boolean,
) {
  const row = db
    .prepare(
      "SELECT o.*,c.target FROM outbox o JOIN channels c USING(space,provider,generation) WHERE c.mode!='Paused' ORDER BY o.id LIMIT 1",
    )
    .get();
  if (!row || !db.prepare("DELETE FROM outbox WHERE id=?").run(row.id).changes)
    return;
  const provider = row.provider as Provider;
  const target = String(row.target);
  if (!validTarget(provider, target)) return;
  const result = await dispatch(post, provider, target, String(row.message));
  if (!closed())
    report(db, Number(row.space), provider, String(row.generation), result);
}
