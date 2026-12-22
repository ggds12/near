import { test, expect, type Page } from "@playwright/test";
const origin = "http://127.0.0.1:5185";
const account = {
  name: "Motion owner",
  email: "near-motion@example.test",
  password: "local-only-fixture-password",
};
test.beforeEach(async ({ context }) => {
  // Another file may have created the first account of this server.
  for (const action of ["login", "register"]) {
    const response = await context.request.post("/api/session", {
      headers: { origin },
      data: { action, ...account },
    });
    if (response.ok()) break;
  }
});
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
// Names every running animation by what it moves.
const moving = (p: Page) =>
  p.evaluate(() =>
    document.getAnimations().flatMap((a) => {
      const effect = a.effect as KeyframeEffect;
      const el = effect.target as Element;
      return [(effect.pseudoElement ?? "") + "." + el.classList[0]];
    }),
  );
test("markers travel, titles fly and nothing is left behind", async ({
  page: p,
}) => {
  await p.goto("/?space=demo");
  await expect(p.locator("#issue-148")).toBeVisible();
  const started = await p.evaluate(async () => {
    const names = () =>
      document.getAnimations().map((a) => {
        const effect = a.effect as KeyframeEffect;
        return (effect.pseudoElement ?? "") + "." + effect.target?.classList[0];
      });
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    const click = (el?: Element | null) => (el as HTMLElement).click();
    click(document.querySelector(".tabs button"));
    await frame();
    const tab = names();
    click(document.querySelector("#issue-148"));
    await frame();
    return { tab, open: names() };
  });
  expect(started.tab).toContain("::before.active");
  expect(started.open).toContain(".title-input");
  await expect(p.getByLabel("Issue title")).toBeVisible();
  await p.keyboard.press("Control+k");
  await p.keyboard.press("Escape");
  await p.keyboard.press("Escape");
  await expect(p.locator(".issue-page")).toHaveCount(0);
  await expect(p.locator(".dialog-exit")).toHaveCount(0);
  await expect.poll(() => moving(p)).toEqual([]);
});
test("a closing menu gives the pointer back and arrows choose inside it", async ({
  page: p,
}) => {
  await p.goto("/?space=demo");
  await button(p, "Status for NEA-147").click();
  // The first arrow starts from the current value, In Progress.
  await p.keyboard.press("ArrowDown");
  await expect(p.locator(".menu .active .trim")).toHaveText("In Review");
  await p.keyboard.press("ArrowUp");
  await p.keyboard.press("ArrowUp");
  await expect(p.locator(".menu .active .trim")).toHaveText("Canceled");
  await p.keyboard.press("ArrowUp");
  await p.keyboard.press("Enter");
  await expect(p.locator('.group[data-group="Done"] #issue-147')).toBeVisible();
  await button(p, "Filter").click();
  const passes = await p.evaluate(async () => {
    (document.querySelector(".shield") as HTMLElement).click();
    await new Promise((r) => requestAnimationFrame(r));
    const box = document.querySelector(".tabs button")!.getBoundingClientRect();
    return !!document
      .elementFromPoint(box.x + 8, box.y + 8)
      ?.closest(".tabs button");
  });
  expect(passes).toBe(true);
  await expect(p.locator(".shield")).toHaveCount(0);
});
test("folded sections leave the keyboard and the page", async ({ page: p }) => {
  await p.goto("/?space=demo");
  await button(p, "Workspace").click();
  await expect(button(p, "Initiatives")).toHaveCount(0);
  await button(p, "Workspace").click();
  await button(p, "Initiatives").click();
  await expect(p.locator("h1")).toHaveText("Initiatives");
});
test("cards light up near the pointer and a new issue is ready to type", async ({
  page: p,
}) => {
  await p.goto("/?space=demo");
  await p.locator("#issue-148").waitFor();
  await p.keyboard.press("b");
  await p.locator(".board .row").first().hover();
  const lit = () =>
    p
      .locator(".board .row")
      .evaluateAll(
        (rows) =>
          rows.filter((r) =>
            (r as HTMLElement).style.getPropertyValue("--near-by"),
          ).length,
      );
  await expect.poll(lit).toBeGreaterThan(0);
  await p.locator(".brand").hover();
  await expect.poll(lit).toBe(0);
  await p.keyboard.press("b");
  await p.keyboard.press("c");
  await expect(p.getByLabel("Issue title")).toBeFocused();
});
test("Escape still closes settings after choosing a theme", async ({
  page: p,
}) => {
  await p.goto("/?space=demo#preferences");
  await p.getByRole("radio", { name: "Dark" }).click();
  await p.keyboard.press("Escape");
  await expect(p.getByRole("dialog", { name: "Settings" })).toHaveCount(0);
});
test.describe("without motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("everything changes at once", async ({ page: p }) => {
    await p.goto("/?space=demo");
    await button(p, "Active").click();
    await p.locator("#issue-146").click();
    expect(await moving(p)).toEqual([]);
    await p.keyboard.press("Escape");
    await p.keyboard.press("[");
    expect(await moving(p)).toEqual([]);
    await expect(p.locator("aside")).toHaveCount(0);
  });
});
