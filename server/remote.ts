import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { type Account, session } from "./auth.ts";
import { origin, trustedHost } from "./config.ts";
import { read, write } from "./store.ts";
import { teamRead, teamWrite } from "./teamData.ts";
import { tokenAccount } from "./tokens.ts";
import { nearTools, type Space } from "./tools.ts";

/** Every workspace the person can open, with the same rules as the interface. */
function spaces(db: DatabaseSync, user: Account) {
  const found = new Map<string, Space>();
  for (const { id, name } of session(db, user).teams)
    found.set(found.has(name) ? name + " #" + id : name, {
      read: () => teamRead(db, id, user.id),
      write: (rev, data) => teamWrite(db, id, user, rev, data),
    });
  found.set(found.has("Personal") ? "Personal #0" : "Personal", {
    read: () => read(db, user.personal),
    write: (rev, data) =>
      write(db, user.personal, rev, data, undefined, user.id, "MCP"),
  });
  return found;
}
/** MCP over HTTPS. Stateless: each request carries a personal access key. */
export function remoteMcp(db: DatabaseSync) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const refuse = (status: number, error: string) => {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        ...(status === 401 && { "WWW-Authenticate": "Bearer" }),
        ...(status === 405 && { Allow: "POST" }),
      });
      res.end(JSON.stringify({ error }));
    };
    if (
      !trustedHost(req.headers.host ?? "") ||
      (req.headers.origin && req.headers.origin !== origin)
    )
      return refuse(403, "Forbidden.");
    const user = tokenAccount(db, req.headers.authorization);
    if (!user) return refuse(401, "Invalid access key.");
    if (req.method !== "POST") return refuse(405, "Use POST.");
    let body: unknown;
    try {
      const parts: Buffer[] = [];
      let size = 0;
      for await (const part of req) {
        size += part.length;
        if (size > 1024 * 1024) return refuse(413, "Request too large.");
        parts.push(part);
      }
      body = JSON.parse(Buffer.concat(parts).toString("utf8"));
    } catch {
      return refuse(400, "Invalid request.");
    }
    const available = spaces(db, user);
    const server = nearTools(
      (name) => {
        const space = available.get(name ?? "");
        if (!space) throw new Error("Unknown workspace.");
        return space;
      },
      [...available.keys()] as [string, ...string[]],
    );
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.once("close", () => void server.close());
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  };
}
