import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) =>
  readFileSync(new URL("../" + path, import.meta.url), "utf8");
test("the launcher and the Mac app can recognize the NEAR page", () => {
  const marker = 'name="application-name" content="NEAR"';
  for (const path of ["index.html", "start.mjs", "desktop/LocalServer.swift"])
    assert.ok(read(path).includes(marker), path);
});
