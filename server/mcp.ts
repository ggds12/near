import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { resolve } from "node:path";
import { openStore, read, write, PERSONAL } from "./store.ts";
import { nearTools } from "./tools.ts";

// A single local stdio connection, restricted to the personal workspace.
const db = openStore(
  resolve(import.meta.dirname, ".."),
  process.argv.includes("--memory"),
);
const server = nearTools(() => ({
  read: () => read(db),
  write: (rev, data) =>
    write(db, PERSONAL, rev, data, undefined, undefined, "MCP"),
}));
await server.connect(new StdioServerTransport());
