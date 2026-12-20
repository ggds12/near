import type { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Workspace } from "../src/workspace.ts";
import { files } from "./operations.ts";
import { ApiError } from "./auth.ts";

export function setupFiles(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS uploads(
 id TEXT PRIMARY KEY, space INTEGER NOT NULL, uploader INTEGER NOT NULL, created INTEGER NOT NULL,
 linked INTEGER NOT NULL DEFAULT 0, name TEXT NOT NULL, type TEXT NOT NULL, data BLOB NOT NULL);
 CREATE INDEX IF NOT EXISTS upload_space ON uploads(space);`);
  cleanDrafts(db);
}
function cleanDrafts(db: DatabaseSync) {
  db.prepare("DELETE FROM uploads WHERE linked=0 AND created<?").run(
    Date.now() - 86400000,
  );
}
export async function binary(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 10 * 1024 * 1024) throw new ApiError(413, "File exceeds 10 MB.");
    chunks.push(chunk);
  }
  if (!size) throw new ApiError(400, "Empty file.");
  return Buffer.concat(chunks);
}
function mime(b: Buffer) {
  const hex = b.subarray(0, 12).toString("hex");
  if (hex.startsWith("89504e470d0a1a0a")) return "image/png";
  if (hex.startsWith("ffd8ff")) return "image/jpeg";
  if (/^47494638(37|39)61/.test(hex)) return "image/gif";
  if (/^52494646.{8}57454250/.test(hex)) return "image/webp";
  return "application/octet-stream";
}
export function upload(
  db: DatabaseSync,
  space: number,
  user: number,
  filename: string,
  b: Buffer,
) {
  cleanDrafts(db);
  const name = filename.replace(/[\x00-\x1f\x7f/\\]/g, "_").trim();
  if (!name || name.length > 220) throw new ApiError(400, "Invalid file name.");
  const id = randomUUID(),
    type = mime(b);
  const used = db
    .prepare("SELECT sum(length(data)) AS bytes FROM uploads WHERE space=?")
    .get(space);
  if (Number(used?.bytes ?? 0) + b.length > 512 * 1024 * 1024)
    throw new ApiError(413, "Workspace file storage is full.");
  db.prepare(
    "INSERT INTO uploads(id,space,uploader,created,name,type,data) VALUES(?,?,?,?,?,?,?)",
  ).run(id, space, user, Date.now(), name, type, b);
  return { id, name, type, size: b.length };
}
export function download(
  db: DatabaseSync,
  space: number,
  user: number,
  url: URL,
  res: ServerResponse,
) {
  const row = db
    .prepare(
      "SELECT name,type,data FROM uploads WHERE space=? AND id=? AND (linked=1 OR uploader=?)",
    )
    .get(space, url.searchParams.get("id"), user);
  if (!row) throw new ApiError(404, "File unavailable.");
  const inline =
    String(row.type).startsWith("image/") && url.searchParams.has("preview");
  res.setHeader(
    "Content-Type",
    inline ? String(row.type) : "application/octet-stream",
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
  res.setHeader(
    "Content-Disposition",
    (inline ? "inline" : "attachment") +
      "; filename*=UTF-8''" +
      encodeURIComponent(String(row.name)).replaceAll("'", "%27"),
  );
  res.end(row.data as Uint8Array);
}
// Called in the same SQLite transaction as the workspace revision.
export function linkFiles(
  db: DatabaseSync,
  space: number,
  data: Workspace,
  user?: number,
) {
  const pending = new Set(
    db
      .prepare("SELECT id FROM uploads WHERE space=? AND linked=1")
      .all(space)
      .map((r) => r.id),
  );
  for (const item of [
    ...data.issues,
    ...data.issues.flatMap((i) => i.activity),
    ...data.documents,
  ]) {
    for (const f of files.parse(item.files) ?? []) {
      const row = db
        .prepare(
          "SELECT name,type,length(data) AS size FROM uploads WHERE space=? AND id=? AND (linked=1 OR uploader=?)",
        )
        .get(space, f.id, user ?? -1);
      if (
        !row ||
        row.name !== f.name ||
        row.type !== f.type ||
        row.size !== f.size
      )
        throw new Error("Invalid file");
      pending.delete(f.id);
      db.prepare("UPDATE uploads SET linked=1 WHERE id=? AND linked=0").run(
        f.id,
      );
    }
  }
  for (const id of pending)
    db.prepare("DELETE FROM uploads WHERE id=?").run(id);
}
