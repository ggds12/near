import assert from "node:assert/strict";
import { test } from "node:test";
import { emailTail, maskEmail, maskName, validEmail } from "../src/masks.ts";

test("names keep letters, capitals and lower-case particles", () => {
  assert.equal(
    maskName("  maria 3das  dores d'ávila "),
    "Maria das Dores D'ávila ",
  );
  assert.equal(maskName("jean-luc <b>"), "Jean-luc B");
  assert.equal(maskName("josé de"), "José De");
  assert.equal(maskName("McKay"), "McKay");
  assert.equal(maskName("a".repeat(80)).length, 60);
});
test("emails lose spaces, capitals, accents and a second @", () => {
  assert.equal(
    maskEmail(" mailto:Ana Lima@Example.COM@ "),
    "analima@example.com",
  );
  assert.equal(maskEmail("ana+near@ex_ample.com"), "ana+near@example.com");
  for (const good of ["a@b.co", "ana.lima+x@mail.example.com"])
    assert.ok(validEmail(good), good);
  for (const bad of [
    "",
    "ana",
    "ana@",
    "ana@mail",
    "a..b@c.com",
    "a@-b.com",
    "a@b.c",
  ])
    assert.ok(!validEmail(bad), bad);
});
test("a common domain is completed, never replaced", () => {
  assert.equal(emailTail("ana@gm"), "ail.com");
  for (const none of ["ana", "ana@", "ana@gmail.com", "ana@example.com", "@g"])
    assert.equal(emailTail(none), "");
});
