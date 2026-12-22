import type { ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { account } from "./auth.ts";
import { membership } from "./teams.ts";

// Some proxies hold small writes until enough bytes arrive (Vertra Cloud does).
// NEAR_LIVE_PADDING follows every event with an SSE comment of that many bytes.
const size = Number(process.env.NEAR_LIVE_PADDING) || 0;
const padding = size > 0 ? ":" + " ".repeat(size) + "\n\n" : "";
const send = (res: ServerResponse, text: string) => res.write(text + padding);

type Peer = {
  key: string;
  user: number;
  workspace: number;
  team: boolean;
  res: ServerResponse;
  last?: string;
};
export function liveUpdates(db: DatabaseSync) {
  const peers = new Set<Peer>();
  function publish() {
    const revisions = new Map<number, number>();
    for (const p of peers) {
      const current = account(db, p.key);
      if (
        !current ||
        current.id !== p.user ||
        (p.team && !membership(db, p.workspace, p.user))
      ) {
        p.res.end("event: revoked\ndata: {}\n\n");
        peers.delete(p);
      }
    }
    for (const p of peers) {
      if (!revisions.has(p.workspace))
        revisions.set(
          p.workspace,
          Number(
            db.prepare("SELECT rev FROM workspace WHERE id=?").get(p.workspace)
              ?.rev,
          ),
        );
      const online = [
        ...new Set(
          [...peers]
            .filter((q) => q.workspace === p.workspace)
            .map((q) => q.user),
        ),
      ];
      const state = JSON.stringify({
        rev: revisions.get(p.workspace),
        online,
        role: p.team ? membership(db, p.workspace, p.user)?.role : "owner",
      });
      if (state !== p.last) {
        send(p.res, "data: " + state + "\n\n");
        p.last = state;
      }
    }
  }
  // Other local processes (including the MCP server) write directly to SQLite.
  const timer = setInterval(publish, 1500);
  const heartbeat = setInterval(() => {
    for (const peer of peers) send(peer.res, ": keep-alive\n\n");
  }, 15000);
  function connect(peer: Peer) {
    peer.res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    });
    send(peer.res, "retry: 2500\n\n");
    peers.add(peer);
    peer.res.once("close", () => {
      if (peers.delete(peer)) publish();
    });
    publish();
  }
  function close() {
    clearInterval(timer);
    clearInterval(heartbeat);
    for (const peer of peers) peer.res.end();
    peers.clear();
  }
  function inbox(
    workspace: number,
    user: number,
    seen: Record<number, string>,
  ) {
    for (const p of peers)
      if (p.workspace === workspace && p.user === user)
        send(p.res, "event: inbox\ndata: " + JSON.stringify(seen) + "\n\n");
  }
  return { publish, connect, close, inbox };
}
