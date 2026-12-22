import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  type Workspace,
  type Issue,
  hasLoop,
  tidy,
  withLabels,
  withBlockers,
  today,
  newIssue,
} from "../src/workspace.ts";

export type Space = {
  read: () => { rev: number; data: Workspace };
  /** Must refuse any revision that is not the current one. */
  write: (rev: number, data: Workspace) => number;
};
const id = z
  .number()
  .int()
  .positive()
  .describe("Numeric part of NEA-123, e.g. 123");
const revision = z
  .number()
  .int()
  .nonnegative()
  .describe("Latest workspace revision, returned by a read or write tool");
const status = z.enum([
  "Backlog",
  "Todo",
  "In Progress",
  "In Review",
  "Done",
  "Canceled",
]);
const name = z.string().trim().min(1).max(150);
const attributes = {
  description: z.string().max(50000).optional(),
  status: status.optional(),
  priority: z
    .enum(["No priority", "Urgent", "High", "Medium", "Low"])
    .optional(),
  project: z.string().optional(),
  cycle: z.string().optional(),
  label: z.string().optional(),
  labels: z
    .array(z.string())
    .optional()
    .describe("All labels of the issue. Replaces label."),
  milestone: z.string().optional(),
  assignee: z.string().optional(),
  due: z.union([z.iso.date(), z.literal("")]).optional(),
  parent: z.union([id, z.null()]).optional(),
  blockedBy: z.union([id, z.null()]).optional(),
  blockers: z
    .array(id)
    .optional()
    .describe("All issues that block this one. Replaces blockedBy."),
};
function result(fn: () => unknown) {
  try {
    return { content: [{ type: "text" as const, text: JSON.stringify(fn()) }] };
  } catch (e) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: e instanceof Error ? e.message : "NEAR operation failed",
        },
      ],
    };
  }
}
function issue(data: Workspace, id: number) {
  const item = data.issues.find((i) => i.id === id && !i.archived);
  if (!item) throw new Error("No active issue NEA-" + id);
  return item;
}
function apply(data: Workspace, item: Issue, values: Record<string, unknown>) {
  for (const [k, options] of Object.entries({
    assignee: data.people,
    project: data.projects,
    label: data.labels,
    cycle: data.cycles,
  })) {
    if (values[k] && !options.some((o) => o.name === values[k]))
      throw new Error(
        "Unknown " + k + ". Use near_workspace for available options.",
      );
  }
  for (const k of ["parent", "blockedBy"]) {
    if (values[k] !== undefined) {
      if (values[k] !== null) issue(data, Number(values[k]));
      values[k] = String(values[k] ?? "");
    }
  }
  const { labels, blockers, ...rest } = values as {
    labels?: string[];
    blockers?: number[];
  };
  if (labels?.some((l) => !data.labels.some((o) => o.name === l)))
    throw new Error("Unknown label. Use near_workspace for available options.");
  blockers?.forEach((b) => issue(data, b));
  Object.assign(item, rest);
  if (labels) Object.assign(item, withLabels(item, labels));
  if (blockers) Object.assign(item, withBlockers(item, blockers.map(String)));
  const wanted = item.milestone;
  Object.assign(item, tidy(data, item));
  if ("milestone" in values && wanted && !item.milestone)
    throw new Error("Unknown milestone for this project.");
  if (hasLoop(data.issues, item)) throw new Error("Circular dependency");
  return item;
}
const readOnly = { readOnlyHint: true };
const localWrite = {
  destructiveHint: false,
  openWorldHint: false,
  readOnlyHint: false,
};
/** With names, every call must say which workspace it is about. */
export function nearTools(
  open: (workspace?: string) => Space,
  names?: [string, ...string[]],
) {
  const server = new McpServer({ name: "near", version: "0.2.0" });
  const where = (names
    ? { workspace: z.enum(names).describe("Workspace to use") }
    : {}) as unknown as { workspace: z.ZodOptional<z.ZodString> };
  function edit(
    workspace: string | undefined,
    expected: number,
    fn: (data: Workspace) => unknown,
  ) {
    return result(() => {
      const space = open(workspace);
      const { rev, data } = space.read();
      if (rev !== expected)
        throw new Error(
          "Workspace changed. Read again and verify the intended edit.",
        );
      const item = fn(data);
      return { revision: space.write(rev, data), item };
    });
  }
  server.registerTool(
    "near_workspace",
    {
      description:
        "Get NEAR workspace revision, projects, labels, cycles, initiatives, people and document titles.",
      annotations: readOnly,
      inputSchema: { ...where },
    },
    ({ workspace }) =>
      result(() => {
        const { rev, data } = open(workspace).read();
        const {
          projects,
          labels,
          cycles,
          initiatives,
          people,
          documents,
          links,
        } = data;
        return {
          revision: rev,
          workflow: data.policy,
          // An uploaded image would only fill the reply with encoded data.
          projects: projects.map((p) =>
            p.icon?.startsWith("data:") ? { ...p, icon: "image" } : p,
          ),
          labels,
          cycles,
          initiatives,
          people,
          documents: documents.map((d) => d.name),
          links,
        };
      }),
  );
  server.registerTool(
    "near_document",
    {
      description: "Read a NEAR document by exact name.",
      annotations: readOnly,
      inputSchema: { ...where, name },
    },
    ({ workspace, name }) =>
      result(() => {
        const { rev, data } = open(workspace).read();
        const document = data.documents.find((d) => d.name === name);
        if (!document) throw new Error("Document not found");
        return { revision: rev, document };
      }),
  );
  server.registerTool(
    "near_list_issues",
    {
      description:
        "Search non-archived NEAR issues. Returns revision and up to 100 issues per page.",
      annotations: readOnly,
      inputSchema: {
        ...where,
        query: z.string().optional(),
        status: status.optional(),
        project: name.optional(),
        assignee: name.optional(),
        offset: z.number().int().nonnegative().default(0),
      },
    },
    ({ workspace, query, status, project, assignee, offset }) =>
      result(() => {
        const { rev, data } = open(workspace).read();
        const rows = data.issues.filter(
          (i) =>
            !i.archived &&
            (!query ||
              ("NEA-" + i.id + " " + i.title + " " + i.description)
                .toLowerCase()
                .includes(query.toLowerCase())) &&
            (!status || i.status === status) &&
            (!project || i.project === project) &&
            (!assignee || i.assignee === assignee),
        );
        return {
          revision: rev,
          total: rows.length,
          issues: rows
            .slice(offset, offset + 100)
            .map(({ id, title, status, assignee, project, priority, due }) => ({
              id,
              title,
              status,
              assignee,
              project,
              priority,
              due,
            })),
        };
      }),
  );
  server.registerTool(
    "near_get_issue",
    {
      description:
        "Read a NEAR issue, including dependencies, GitHub links, local comments and history.",
      annotations: readOnly,
      inputSchema: { ...where, id },
    },
    ({ workspace, id }) =>
      result(() => {
        const { rev, data } = open(workspace).read();
        return { revision: rev, issue: issue(data, id) };
      }),
  );
  server.registerTool(
    "near_create_project",
    {
      description: "Create a project in NEAR.",
      annotations: localWrite,
      inputSchema: {
        ...where,
        revision,
        name,
        description: z.string().max(10000).default(""),
      },
    },
    ({ workspace, revision, name, description }) =>
      edit(workspace, revision, (data) => {
        if (
          data.projects.some((p) => p.name.toLowerCase() === name.toLowerCase())
        )
          throw new Error("Project already exists");
        const project = { name, description, color: "#9473ff", initiative: "" };
        data.projects.push(project);
        return project;
      }),
  );
  server.registerTool(
    "near_create_issue",
    {
      description:
        "Create a NEAR issue. Use existing project, label, assignee and cycle names.",
      annotations: localWrite,
      inputSchema: { ...where, revision, title: name, ...attributes },
    },
    ({ workspace, revision, ...values }) =>
      edit(workspace, revision, (data) => {
        const item = apply(
          data,
          newIssue(data.issues.reduce((max, i) => Math.max(i.id, max), 0) + 1),
          {
            ...values,
            status: values.status ?? data.policy?.initial ?? "Todo",
          },
        );
        item.activity.push({ date: today(), text: "Created via MCP" });
        data.issues.unshift(item);
        return item;
      }),
  );
  server.registerTool(
    "near_update_issue",
    {
      description:
        "Edit specified fields only. Empty string clears names and due date, null clears a dependency.",
      annotations: localWrite,
      inputSchema: {
        ...where,
        revision,
        id,
        title: name.optional(),
        ...attributes,
      },
    },
    ({ workspace, revision, id, ...values }) =>
      edit(workspace, revision, (data) => {
        if (!Object.keys(values).length)
          throw new Error("Specify at least one change");
        const item = issue(data, id);
        const previous = item.status;
        apply(data, item, values);
        item.activity.push({
          date: today(),
          text:
            "MCP · " +
            Object.keys(values).join(", ") +
            (previous !== item.status
              ? " · " + previous + " → " + item.status
              : ""),
        });
        return item;
      }),
  );
  server.registerTool(
    "near_comment",
    {
      description:
        "Append a local comment to a NEAR issue. Does not post to GitHub.",
      annotations: localWrite,
      inputSchema: {
        ...where,
        revision,
        id,
        text: z.string().trim().min(1).max(10000),
      },
    },
    ({ workspace, revision, id, text }) =>
      edit(workspace, revision, (data) => {
        const item = issue(data, id);
        item.activity.push({
          text: "MCP · " + text,
          date: today(),
          comment: true,
        });
        return item;
      }),
  );
  return server;
}
