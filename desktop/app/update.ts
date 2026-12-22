// An update is one compressed file with the interface and the server.
import { createHash } from "node:crypto";
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gunzipSync } from "node:zlib";

export type Notice = {
  version: string;
  /** The oldest installer that can run it. */
  shell: number;
  sha256: string;
  notes: string[];
};
export type Pack = Record<string, string>;

const parts = (v: string) => v.split(".").map(Number);
export function newer(a: string, b: string) {
  const [x, y] = [parts(a), parts(b)];
  const at = x.findIndex((n, i) => n !== y[i]);
  return at >= 0 && x[at] > y[at];
}
/** Reads what a release says about itself, or fails. */
export function notice(value: unknown): Notice {
  const v = value as Notice;
  if (
    !v ||
    !/^\d+\.\d+\.\d+$/.test(v.version) ||
    !Number.isInteger(v.shell) ||
    !/^[0-9a-f]{64}$/.test(v.sha256)
  )
    throw new Error("The release notice is not valid.");
  const notes = Array.isArray(v.notes) ? v.notes.map(String).slice(0, 5) : [];
  return { version: v.version, shell: v.shell, sha256: v.sha256, notes };
}
/** Checks the download and unpacks it into store/version, all or nothing. */
export function unpack(file: Buffer, release: Notice, store: string) {
  if (createHash("sha256").update(file).digest("hex") !== release.sha256)
    throw new Error("The download does not match the release.");
  const pack: Pack = JSON.parse(
    gunzipSync(file, { maxOutputLength: 200_000_000 }).toString(),
  );
  const target = join(store, release.version);
  const draft = target + ".new";
  rmSync(draft, { recursive: true, force: true });
  for (const [name, content] of Object.entries(pack)) {
    if (!/^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/.test(name))
      throw new Error("The download has an unexpected file.");
    mkdirSync(dirname(join(draft, name)), { recursive: true });
    writeFileSync(join(draft, name), Buffer.from(content, "base64"));
  }
  if (JSON.parse(atob(pack["manifest.json"])).version !== release.version)
    throw new Error("The download has another version.");
  rmSync(target, { recursive: true, force: true });
  renameSync(draft, target);
}
