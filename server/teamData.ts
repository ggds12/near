import { extensions, serviceFields, files } from "./operations.ts";
import { groupKeys, dateKeys, widgets } from "../src/planning.ts";
import { rulesSchema, repeatSchema, isoOrBlank } from "./automation.ts";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import type { DatabaseSync } from "node:sqlite";
import {
  type Workspace,
  statuses,
  priorities,
  fields,
  hasLoop,
} from "../src/workspace.ts";
import { ApiError, type Account } from "./auth.ts";
import { read, write, transaction } from "./store.ts";
import { membership } from "./teams.ts";

const s = z.string(),
  id = z.number().int().positive(),
  names = z.array(s);
const color = s.regex(/^#[0-9a-f]{6}$/i);
// An emoji, or a small square image made by the browser.
const icon = s
  .max(16)
  .or(
    s.max(60000).regex(/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/),
  );
const link = z.object({
  title: s,
  url: s.regex(/^https?:\/\//i),
  group: s.optional(),
});
export const payload = z.object({
  ...extensions,
  teamName: s.max(80).optional(),
  teamIcon: icon.optional(),
  about: s.optional(),
  links: z.array(link).optional(),
  rules: rulesSchema.optional(),
  presets: z
    .array(
      z.object({
        id: s,
        name: s.trim().min(1).max(80),
        report: z.boolean(),
        project: s,
        person: s,
        group: z.enum(groupKeys),
        date: z.enum(dateKeys),
        from: isoOrBlank,
        to: isoOrBlank,
        period: z.number().int().min(1).max(90),
        widgets: z.array(z.enum(widgets)).max(5),
      }),
    )
    .max(100)
    .optional(),
  issues: z.array(
    z.object({
      ...serviceFields,
      id,
      title: s.trim().min(1),
      description: s,
      status: z.enum(statuses),
      priority: z.enum(priorities),
      assignee: s,
      label: s,
      project: s,
      cycle: s,
      due: isoOrBlank,
      start: isoOrBlank.optional(),
      completedOn: isoOrBlank.optional(),
      repeat: repeatSchema.optional(),
      source: id.optional(),
      external: s.max(80).optional(),
      created: s,
      archived: z.boolean(),
      parent: s,
      blockedBy: s,
      otherLabels: names.optional(),
      otherBlockers: names.optional(),
      milestone: s.optional(),
      duplicateOf: s.optional(),
      activity: z.array(
        z.object({
          text: s,
          date: s,
          comment: z.boolean().optional(),
          reply: z.boolean().optional(),
          files,
          author: s.optional(),
        }),
      ),
      creator: s.optional(),
    }),
  ),
  projects: z.array(
    z.object({
      name: s,
      description: s,
      color,
      initiative: s,
      startDate: isoOrBlank.optional(),
      targetDate: isoOrBlank.optional(),
      icon: icon.optional(),
      content: s.optional(),
      status: s.optional(),
      lead: s.optional(),
      members: names.optional(),
      milestones: z
        .array(
          z.object({ name: s, date: isoOrBlank, description: s.optional() }),
        )
        .optional(),
      links: z.array(link).optional(),
    }),
  ),
  people: z.array(z.object({ name: s, photo: s.optional() })),
  labels: z.array(z.object({ name: s, color })),
  cycles: z.array(z.object({ name: s, start: s, end: s })),
  views: z.array(
    z.object({
      name: s,
      description: s.optional(),
      filters: z.record(s, s),
      scope: s,
      tab: s,
      board: z.boolean(),
      group: z.enum(fields).optional(),
      order: s.optional(),
    }),
  ),
  documents: z.array(
    z.object({
      name: s,
      body: s,
      project: s,
      icon: icon.optional(),
      files,
    }),
  ),
  initiatives: z.array(
    z.object({
      name: s,
      description: s,
      targetDate: isoOrBlank.optional(),
      owner: s.optional(),
    }),
  ),
  favorites: names,
  read: z.array(id),
});
export function teamRead(db: DatabaseSync, team: number, uid: number) {
  const row = db
    .prepare("SELECT prefs FROM memberships WHERE team=? AND account=?")
    .get(team, uid);
  if (!row) throw new ApiError(403, "Team unavailable.");
  const current = read(db, team);
  const { favorites, read: seen } = JSON.parse(String(row.prefs));
  current.data.read = seen;
  current.data.favorites = favorites.filter((n: string) =>
    current.data.projects.some((p) => p.name === n),
  );
  return current;
}
export function teamWrite(
  db: DatabaseSync,
  team: number,
  user: Account,
  rev: number,
  raw: unknown,
) {
  return transaction(db, () => {
    const role = membership(db, team, user.id)?.role;
    if (!role || role === "viewer")
      throw new ApiError(403, "Read-only access.");
    const previous = read(db, team);
    if (previous.rev !== rev) throw new ApiError(409, "Stale revision.");
    const data: Workspace = payload.parse(raw);
    const orig = previous.data;
    if (role !== "owner" && !isDeepStrictEqual(data.policy, orig.policy))
      throw new ApiError(403, "Only the owner can change workspace policy.");
    if (JSON.stringify(data.people) !== JSON.stringify(orig.people))
      throw new ApiError(403, "Manage accounts through team settings.");
    const ids = new Set(data.issues.map((i) => i.id));
    if (ids.size !== data.issues.length)
      throw new ApiError(400, "Duplicate issue number.");
    // People delete issues one by one. More at once is a broken client.
    if (orig.issues.filter((i) => !ids.has(i.id)).length > 1)
      throw new ApiError(400, "Delete one issue at a time.");
    const prior = new Map(orig.issues.map((i) => [i.id, i]));
    for (const item of data.issues) {
      const old = prior.get(item.id);
      if (item.assignee && !data.people.some((p) => p.name === item.assignee))
        throw new ApiError(400, "Unknown assignee.");
      if (hasLoop(data.issues, item))
        throw new ApiError(400, "Circular dependency.");
      if (old) {
        item.creator = old.creator;
        // Links come from the connector, never from a browser.
        item.github = old.github;
        if (
          !isDeepStrictEqual(
            item.activity.slice(0, old.activity.length),
            old.activity,
          )
        )
          throw new ApiError(403, "Activity history is immutable.");
      } else item.creator = user.name;
      for (const a of item.activity.slice(old?.activity.length ?? 0))
        a.author = user.name;
    }
    const prefs = JSON.stringify({
      read: data.read,
      favorites: data.favorites,
    });
    db.prepare("UPDATE memberships SET prefs=? WHERE team=? AND account=?").run(
      prefs,
      team,
      user.id,
    );
    data.read = [];
    data.favorites = [];
    return write(db, team, rev, data, undefined, user.id, user.name);
  });
}
