// Builds what the installed app runs, its update file and, with --installer,
// the installer for this system. NEAR_VERSION names the release.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "vite";

const here = import.meta.dirname;
const root = resolve(here, "../..");
const payload = join(here, "out", "payload");
const release = join(here, "out", "release");
const version = process.env.NEAR_VERSION || "0.0.1";
const shell = Number(
  /^const shell = (\d+);/m.exec(
    readFileSync(join(here, "boot.cjs"), "utf8"),
  )![1],
);
rmSync(join(here, "out"), { recursive: true, force: true });
mkdirSync(release, { recursive: true });

await build({
  root,
  logLevel: "warn",
  build: {
    outDir: join(payload, "dist"),
    emptyOutDir: true,
    chunkSizeWarningLimit: 1000,
  },
});
for (const [entry, format, name] of [
  ["app.ts", "cjs", "app.cjs"],
  ["server.ts", "es", "server.mjs"],
] as const)
  await build({
    root: here,
    configFile: false,
    publicDir: false,
    logLevel: "warn",
    ssr: { noExternal: true, external: ["electron"] },
    build: {
      ssr: join(here, entry),
      target: "node24",
      outDir: payload,
      emptyOutDir: false,
      rolldownOptions: { output: { format, entryFileNames: name } },
    },
  });
for (const name of ["shell.html", "shell.css", "shell.js", "preload.cjs"])
  copyFileSync(join(here, name), join(payload, name));
copyFileSync(join(root, "public", "near.svg"), join(payload, "near.svg"));
copyFileSync(join(root, "LICENSE"), join(payload, "LICENSE"));
writeFileSync(
  join(payload, "manifest.json"),
  JSON.stringify({ version, shell }),
);

const pack: Record<string, string> = {};
for (const entry of readdirSync(payload, {
  recursive: true,
  withFileTypes: true,
}))
  if (entry.isFile()) {
    const path = join(entry.parentPath, entry.name);
    pack[path.slice(payload.length + 1).replaceAll("\\", "/")] =
      readFileSync(path).toString("base64");
  }
const file = gzipSync(JSON.stringify(pack), { level: 9 });
writeFileSync(join(release, "near-update.gz"), file);
writeFileSync(
  join(release, "update.json"),
  JSON.stringify({
    version,
    shell,
    sha256: createHash("sha256").update(file).digest("hex"),
    notes: (process.env.NEAR_NOTES ?? "").split("\n").filter(Boolean),
  }),
);
console.log(`NEAR ${version}: update of ${(file.length / 1e6).toFixed(1)} MB`);

if (process.argv.includes("--installer")) {
  if (process.platform === "darwin")
    execFileSync("xcrun", [
      "swiftc",
      "-O",
      "-parse-as-library",
      "-target",
      "arm64-apple-macosx26.0",
      join(root, "server/Assistant.swift"),
      "-o",
      join(here, "out/assistant"),
    ]);
  const { build: pack } = await import("electron-builder");
  await pack({
    projectDir: here,
    config: "electron-builder.cjs",
    publish: "never",
  } as object);
}
