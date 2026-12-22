import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contrast, isLight, palettes, shades, themes } from "../src/themes.ts";

test("every palette keeps text, buttons and icons legible", () => {
  assert.equal(palettes.length, 10);
  assert.equal(palettes.filter(isLight).length, 5);
  for (const p of palettes) {
    const s = shades(p);
    for (const [name, value] of Object.entries(s))
      assert.match(value, /^#[0-9a-f]{6}([0-9a-f]{2})?$/, p.name + name);
    for (const [color, on, least] of [
      ["--text", "--bg", 7],
      ["--text", "--panel", 7],
      ["--dim", "--base", 4.5],
      ["--dim", "--bg", 4.5],
      ["--side-dim", "--side-selected", 4.5],
      ["--on-accent", "--accent", 4.5],
      ["--accent-ink", "--bg", 4.5],
      ["--focus", "--bg", 3],
      ["--done", "--bg", 3],
      ["--tint-ink", "--bg", 3],
    ] as const)
      assert.ok(
        contrast(s[color], s[on]) >= least,
        `${p.name}: ${color} on ${on} is ${contrast(s[color], s[on]).toFixed(2)}`,
      );
  }
});

test("the built-in themes are legible and match their previews", () => {
  const css = readFileSync(
    new URL("../src/style.css", import.meta.url),
    "utf8",
  );
  const read = (selector: string) => {
    const start = css.indexOf(selector + " {");
    return Object.fromEntries(
      [
        ...css
          .slice(start, css.indexOf("}", start))
          .matchAll(/(--[\w-]+): (#[0-9a-f]{3,6});/g),
      ].map(([, name, value]) => [
        name,
        value.length === 4 ? value.replace(/\w/g, "$&$&") : value,
      ]),
    );
  };
  const dark = read(":root");
  const light = { ...dark, ...read(':root[data-theme="light"]') };
  for (const [id, s] of Object.entries({ dark, light })) {
    for (const [color, on, least] of [
      ["--text", "--bg", 7],
      ["--text", "--panel", 7],
      ["--dim", "--base", 4.5],
      ["--dim", "--raised", 4.5],
      ["--muted", "--panel", 4.5],
      ["--side-dim", "--side-selected", 4.5],
      ["--on-accent", "--accent", 4.5],
      ["--focus", "--bg", 3],
      ["--done", "--bg", 3],
    ] as const)
      assert.ok(
        contrast(s[color], s[on]) >= least,
        `${id}: ${color} on ${on} is ${contrast(s[color], s[on]).toFixed(2)}`,
      );
    const { preview } = themes.find((t) => t.id === id)!;
    for (const name of ["--base", "--bg", "--border", "--text"])
      assert.equal(preview[name], s[name], id + name);
  }
});
