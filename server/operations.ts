import { z } from "zod";
import {
  closed,
  priorities,
  statuses,
  type Workspace,
} from "../src/workspace.ts";
import { defaults } from "../src/operations.ts";

const s = z.string(),
  name = s.trim().min(1).max(120),
  id = z.uuid();
const hours = z.number().int().min(1).max(8760);
const status = z.enum(statuses);
export const files = z
  .array(
    z.object({
      id,
      name: s.min(1).max(220),
      type: s,
      size: z.number().int().positive(),
    }),
  )
  .optional();
export const serviceFields = {
  files,
  triage: z.boolean().optional(),
  trackSla: z.boolean().optional(),
  sla: z
    .object({ start: z.number(), hours, end: z.number().optional() })
    .optional(),
};
export const extensions = {
  policy: z
    .object({
      order: z
        .array(status)
        .length(statuses.length)
        .refine((v) => new Set(v).size === statuses.length),
      names: z.partialRecord(status, s.trim().max(40)),
      initial: z.enum(["Backlog", "Todo", "In Progress", "In Review"]),
      hours: z.record(z.enum(priorities), hours),
    })
    .refine(
      (p) =>
        new Set(statuses.map((k) => (p.names[k] || k).toLowerCase())).size ===
        statuses.length,
    )
    .optional(),
  templates: z
    .array(
      z.object({
        id,
        kind: z.enum(["Issue", "Project", "Document"]),
        summary: s.optional(),
        icon: s.max(16).optional(),
        labels: z.array(s).optional(),
        project: s.optional(),
        status: status.optional(),
        milestones: z.array(s).optional(),
        details: z
          .array(
            z.object({
              title: s,
              description: s,
              priority: z.enum(priorities),
              status,
              milestone: s.optional(),
              after: z.array(s),
            }),
          )
          .optional(),
        name,
        title: s,
        description: s,
        priority: z.enum(priorities),
        tasks: z.array(s.trim().min(1)),
      }),
    )
    .optional(),
  customers: z.array(z.object({ id, name, email: s, notes: s })).optional(),
  requests: z
    .array(
      z.object({
        id,
        customer: id,
        text: s.trim().min(1),
        issue: z.number().int().positive(),
        created: z.iso.date(),
      }),
    )
    .optional(),
};

const schema = z.object(extensions);
export function applyService(
  before: Workspace,
  data: Workspace,
  now = Date.now(),
) {
  Object.assign(data, schema.parse(data));
  const old = new Map(before.issues.map((i) => [i.id, i]));
  const ids = new Set(data.issues.map((i) => i.id));
  const customers = new Set(data.customers?.map((c) => c.id));
  for (const r of data.requests ?? [])
    if (!customers.has(r.customer) || !ids.has(r.issue))
      throw new Error("Invalid request link");
  for (const i of data.issues) {
    const prior = old.get(i.id);
    if (i.triage && closed(i)) i.triage = false;
    if (i.triage) i.trackSla = true;
    if (!i.trackSla) {
      delete i.sla;
      continue;
    }
    const policy = data.policy ?? defaults;
    const prev = prior?.sla;
    const target =
      prev && prior?.priority === i.priority
        ? prev.hours
        : (policy.hours[i.priority] ?? 72);
    i.sla = { start: prev?.start ?? now, hours: target };
    if (closed(i)) i.sla.end = prev?.end ?? now;
  }
}
