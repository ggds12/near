import type { IncomingMessage } from "node:http";
import { cloud } from "./config.ts";

/** Sliding window counter. Expired keys are dropped, active ones never are. */
export function limiter(max: number, window: number) {
  const hits = new Map<string, number[]>();
  const recent = (key: string, now: number) =>
    (hits.get(key) ?? []).filter((t) => now - t < window);
  return {
    blocked: (key: string, now = Date.now()) => recent(key, now).length >= max,
    add(key: string, now = Date.now()) {
      if (hits.size > 5000)
        for (const k of hits.keys()) if (!recent(k, now).length) hits.delete(k);
      hits.set(key, [...recent(key, now), now]);
    },
    clear: (key: string) => void hits.delete(key),
  };
}
/** The proxy appends the address it saw, so only the last entry is reliable. */
export function clientAddress(req: IncomingMessage) {
  const forwarded = cloud && String(req.headers["x-forwarded-for"] ?? "");
  return (
    (forwarded && forwarded.split(",").at(-1)!.trim()) ||
    req.socket.remoteAddress ||
    ""
  );
}
