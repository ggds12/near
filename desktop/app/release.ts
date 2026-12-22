// Decides the next version from the commits since the last release:
// "feat:" raises the second number, "fix:" the third and "feat!:" the first.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

export function next(last: string | undefined, subjects: string[]) {
  const found = subjects.flatMap((subject) => {
    const [, kind, major, text] =
      /^(feat|fix)(?:\([^)]*\))?(!)?:\s*(.+)$/i.exec(subject) ?? [];
    return kind ? [{ kind: kind.toLowerCase(), major: !!major, text }] : [];
  });
  if (!found.length) return;
  const notes = found.map(({ text }) => text[0].toUpperCase() + text.slice(1));
  if (!last) return { version: "1.0.0", notes };
  const [a, b, c] = last.replace(/^v/, "").split(".").map(Number);
  const version = found.some((x) => x.major)
    ? [a + 1, 0, 0]
    : found.some((x) => x.kind === "feat")
      ? [a, b + 1, 0]
      : [a, b, c + 1];
  return { version: version.join("."), notes };
}

if (import.meta.main) {
  const git = (...args: string[]) =>
    execFileSync("git", args, { encoding: "utf8" }).trim();
  const last = git("tag", "--list", "v*", "--sort=-v:refname").split("\n")[0];
  const range = last ? last + "..HEAD" : "HEAD";
  const plan = next(
    last || undefined,
    git("log", "--format=%s", range).split("\n"),
  );
  console.log(plan ?? "No feat or fix since " + (last || "the start"));
  if (process.env.GITHUB_OUTPUT && plan) {
    const end = randomUUID();
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `version=${plan.version}\nnotes<<${end}\n${plan.notes.join("\n")}\n${end}\n`,
    );
  }
}
