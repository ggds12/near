// Publishes the compiled NEAR to an application that already exists on Vertra
// Cloud. A snapshot of the application, data included, always comes first.
//   VERTRA_API_KEY=… VERTRA_APP_ID=… NEAR_URL=https://… node deploy/vertra.ts
// The log may be public: print steps and error codes, never what the API says.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

type Options = {
  key: string;
  app: string;
  workspace?: string;
  site: string;
  release: string;
  message?: string;
  zip: Uint8Array;
  api?: string;
  /** Milliseconds between two looks, and how long to wait for the new release. */
  pause?: number;
  limit?: number;
  log?: (line: string) => void;
};
type Release = { id: string; status: string };

class ApiError extends Error {
  code: string;
  retry?: number;
  constructor(code: string, retry?: number) {
    super(code);
    this.code = code;
    this.retry = retry;
  }
}
// Vertra changed nothing when it answers with one of these.
const busy = new Set([
  "OPERATION_IN_PROGRESS",
  "APP_BUILDING",
  "RATE_LIMIT_EXCEEDED",
  "SERVICE_UNAVAILABLE",
]);

export async function publish(options: Options) {
  const { key, app, workspace, site, release, zip } = options;
  const api = options.api ?? "https://api.vertracloud.app";
  const pause = options.pause ?? 5000;
  const limit = options.limit ?? 12 * 60_000;
  const log = options.log ?? console.log;
  const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

  async function call<T>(
    method: "GET" | "POST",
    path: string,
    query: Record<string, string> = {},
    body?: () => FormData | string,
  ): Promise<T> {
    const url = new URL(api + path);
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    if (workspace) url.searchParams.set("workspace_id", workspace);
    const data = body?.();
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: "Bearer " + key,
        ...(typeof data === "string" && { "Content-Type": "application/json" }),
      },
      body: data,
      signal: AbortSignal.timeout(limit),
    });
    const json = await res.json().catch(() => undefined);
    if (res.ok && json && !("code" in json)) return json.response;
    const code = String(json?.code ?? "HTTP_" + res.status);
    throw new ApiError(
      /^\w{1,60}$/.test(code) ? code : "HTTP_" + res.status,
      json?.details?.retry_after ?? json?.retry_after,
    );
  }
  /** Repeats a call that Vertra refused because it was busy. */
  async function patiently<T>(run: () => Promise<T>) {
    const end = Date.now() + limit;
    for (;;)
      try {
        return await run();
      } catch (e) {
        const wait =
          e instanceof ApiError &&
          (busy.has(e.code) ||
            // Three minutes between two snapshots of the same application.
            (e.code === "SNAPSHOT_RATE_LIMITED" && (e.retry ?? 1e9) <= 200))
            ? Math.max((e.retry ?? 0) * 1000, pause)
            : undefined;
        if (wait === undefined || Date.now() + wait > end) throw e;
        await sleep(wait);
      }
  }
  const releases = async () =>
    (
      await patiently(() =>
        call<{ data: Release[] }>("GET", `/v1/apps/${app}/releases`),
      )
    ).data;
  /** What the site answers: "ok <release>", or nothing while it is down. */
  async function health() {
    try {
      const res = await fetch(site + "/healthz?" + Date.now(), {
        signal: AbortSignal.timeout(10_000),
      });
      const text = await res.text();
      return res.ok && /^ok( \w+)?$/.test(text) ? text : undefined;
    } catch {}
  }
  /** Two good answers in a row, so one from the old process cannot pass. */
  async function answers(
    good: (text: string) => boolean,
    stop?: () => Promise<boolean>,
  ) {
    const end = Date.now() + limit;
    for (let row = 0; Date.now() < end; await sleep(pause)) {
      const text = await health();
      row = text && good(text) ? row + 1 : 0;
      if (row === 2) return true;
      if (!row && (await stop?.().catch(() => false))) return false;
    }
    return false;
  }

  const before = await releases();
  const current = before.find((r) => r.status === "active");

  log("Taking a snapshot of the application and its data…");
  const snapshot = `/v1/users/${app}/snapshots`;
  const taken = await patiently(() =>
    call<{ id?: string; job_id?: string }>("POST", snapshot, {
      scope: "applications",
    }),
  );
  if (!taken.id) {
    if (!taken.job_id) throw new Error("Vertra did not confirm the snapshot");
    for (const end = Date.now() + limit; ; await sleep(pause)) {
      const { status } = await patiently(() =>
        call<{ status: string }>("GET", `${snapshot}/jobs/${taken.job_id}`),
      );
      if (status === "ready") break;
      if (["failed", "skipped"].includes(status) || Date.now() > end)
        throw new Error(
          "The snapshot was not finished. Nothing was published.",
        );
    }
  }
  log("Snapshot ready. Sending release " + release + "…");

  let problem = "the new release did not answer";
  try {
    await patiently(() =>
      call("POST", `/v1/apps/${app}/files/upload`, { restart: "true" }, () => {
        const form = new FormData();
        form.set("file", new Blob([zip as BlobPart]), "near.zip");
        form.set("message", (options.message ?? release).slice(0, 500));
        return form;
      }),
    );
    const failed = async () => {
      const [last] = await releases();
      return last?.id !== before[0]?.id && last?.status === "failed";
    };
    if (await answers((text) => text === "ok " + release, failed))
      return log("Release " + release + " is on the air.");
  } catch (e) {
    problem = e instanceof ApiError ? e.code : "the upload was interrupted";
  }

  // The data is never rolled back here: people may have used it since.
  log("Problem: " + problem);
  if ((await releases())[0]?.id === before[0]?.id)
    throw new Error("Nothing was published: " + problem);
  if (!current)
    throw new Error("There is no earlier release to return to: " + problem);
  log("Returning to the previous release…");
  await patiently(() =>
    call("POST", `/v1/apps/${app}/releases/${current.id}/rollback`, {}, () =>
      JSON.stringify({ restore_environment: false }),
    ),
  );
  if (!(await answers((text) => text !== "ok " + release)))
    throw new Error("The previous release did not answer either: " + problem);
  throw new Error("The previous release is back on the air: " + problem);
}

if (import.meta.main) {
  const need = (name: string) => {
    const value = process.env[name]?.trim();
    if (!value) throw new Error("Set " + name);
    return value;
  };
  const root = resolve(import.meta.dirname, "..");
  const git = (format: string) =>
    execFileSync("git", ["log", "-1", "--format=" + format], {
      cwd: root,
      encoding: "utf8",
    }).trim();
  const release = git("%H").slice(0, 12);
  writeFileSync(join(root, "dist/release.txt"), release);
  const folder = mkdtempSync(join(tmpdir(), "near-site-"));
  try {
    const file = join(folder, "near.zip");
    // Only code goes in. The data folder on the server is never touched.
    execFileSync(
      "zip",
      [
        "-rq",
        file,
        "package.json",
        "package-lock.json",
        "server",
        "src",
        "dist",
      ],
      { cwd: root },
    );
    await publish({
      key: need("VERTRA_API_KEY"),
      app: need("VERTRA_APP_ID"),
      workspace: process.env.VERTRA_WORKSPACE_ID?.trim() || undefined,
      site: need("NEAR_URL").replace(/\/+$/, ""),
      release,
      message: git("%s"),
      zip: readFileSync(file),
    });
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Unknown failure");
    process.exitCode = 1;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
