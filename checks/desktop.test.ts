import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { next } from "../desktop/app/release.ts";
import { newer, notice, unpack } from "../desktop/app/update.ts";

test("feat and fix commits decide the next version of the app", () => {
  assert.equal(next(undefined, ["feat: an installer"])?.version, "1.0.0");
  assert.equal(next("v1.2.3", ["fix: a typo", "docs: x"])?.version, "1.2.4");
  assert.equal(next("v1.2.3", ["fix: a", "feat(app): b"])?.version, "1.3.0");
  assert.equal(next("v1.2.3", ["feat!: new data"])?.version, "2.0.0");
  assert.equal(next("v1.2.3", ["docs: x", "Fix a typo", "test: y"]), undefined);
  assert.deepEqual(next("v1.0.0", ["fix: the bar", "chore: z"])?.notes, [
    "The bar",
  ]);
});
test("versions compare as numbers", () => {
  assert.ok(newer("1.10.0", "1.9.9"));
  assert.ok(newer("2.0.0", "1.99.99"));
  assert.ok(!newer("1.0.0", "1.0.0"));
  assert.ok(!newer("1.0.9", "1.1.0"));
});
test("an update is whole and authentic or does not arrive", () => {
  const store = mkdtempSync(join(tmpdir(), "near-update-"));
  const pack = (files: Record<string, string>, version = "1.1.0") => {
    const file = gzipSync(
      JSON.stringify(
        Object.fromEntries(
          Object.entries({
            "manifest.json": JSON.stringify({ version }),
            ...files,
          }).map(([name, text]) => [name, btoa(text)]),
        ),
      ),
    );
    const sha256 = createHash("sha256").update(file).digest("hex");
    return { file, release: notice({ version: "1.1.0", shell: 1, sha256 }) };
  };
  try {
    const good = pack({ "dist/index.html": "hello" });
    assert.throws(
      () => unpack(Buffer.from("other"), good.release, store),
      /does not match/,
    );
    for (const name of ["../evil", "/evil", "a/../../evil", "a\\..\\evil"]) {
      const { file, release } = pack({ [name]: "x" });
      assert.throws(() => unpack(file, release, store), /unexpected file/);
    }
    const wrong = pack({}, "1.2.0");
    assert.throws(
      () => unpack(wrong.file, wrong.release, store),
      /another version/,
    );
    assert.ok(!existsSync(join(store, "1.1.0")));
    unpack(good.file, good.release, store);
    assert.equal(
      readFileSync(join(store, "1.1.0/dist/index.html"), "utf8"),
      "hello",
    );
    assert.deepEqual(readdirSync(store), ["1.1.0"]);
    assert.throws(() => notice({ version: "../1", shell: 1 }), /not valid/);
  } finally {
    rmSync(store, { recursive: true, force: true });
  }
});
