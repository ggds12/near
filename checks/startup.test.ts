import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
// @ts-expect-error The launcher is plain JavaScript.
import { browsers } from "../desktop/windows.mjs";

const read = (path: string) =>
  readFileSync(new URL("../" + path, import.meta.url), "utf8");
test("the launcher and the Mac app can recognize the NEAR page", () => {
  const marker = 'name="application-name" content="NEAR"';
  for (const path of ["index.html", "start.mjs", "desktop/LocalServer.swift"])
    assert.ok(read(path).includes(marker), path);
});
test("the Windows app prefers Edge and accepts a chosen browser", () => {
  const env = {
    "ProgramFiles(x86)": "x86",
    ProgramFiles: "x64",
    LOCALAPPDATA: "local",
  };
  const found = browsers(env);
  assert.equal(found[0], join("x86", "Microsoft/Edge/Application/msedge.exe"));
  assert.equal(found.length, 6);
  assert.equal(browsers({ ...env, NEAR_BROWSER: "mine" })[0], "mine");
  assert.deepEqual(browsers({}), []);
});
