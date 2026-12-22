import { test, expect, type Page } from "@playwright/test";
const origin = "http://127.0.0.1:5185";
const account = {
  name: "Details owner",
  email: "near-details@example.test",
  password: "local-only-fixture-password",
};
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
test.beforeEach(async ({ context }) => {
  // The account may exist from the previous test or from another file.
  for (const action of ["register", "login"])
    await context.request.post("/api/session", {
      headers: { origin },
      data: { action, ...account },
    });
});
async function saved(p: Page) {
  await expect(p.locator(".saving,.error")).toHaveCount(0);
}
test("a deleted issue leaves with its links and its number stays taken", async ({
  page: p,
}) => {
  await p.goto("/?space=demo");
  const top = Number(
    (await p.locator(".row").first().getAttribute("data-id")) ?? 0,
  );
  const count = await p.locator(".row").count();
  await p.keyboard.press("c");
  await p.getByLabel("Issue title").fill("Mistake");
  await p.getByLabel("Issue title").press("Control+Enter");
  await expect(p.locator(".row")).toHaveCount(count + 1);
  const row = p.locator(".row", { hasText: "Mistake" });
  const id = Number(await row.getAttribute("data-id"));
  expect(id).toBeGreaterThan(top - 1);
  await saved(p);
  // Another issue waits for this one.
  await p.goto("/?space=demo#issue-136");
  await p.getByLabel("Blocked by", { exact: true }).selectOption(String(id));
  await saved(p);
  await p.keyboard.press("Escape");
  await expect(p.locator("#issue-136 .blocked")).toBeVisible();

  await row.click({ button: "right" });
  await p.locator(".menu").getByText("Delete…").click();
  const question = p.getByRole("dialog", { name: "Delete NEA-" + id + "?" });
  await expect(button(p, "Delete issue")).toBeFocused();
  await p.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(row).toBeVisible();

  // The same from the page of the issue.
  await row.click();
  await button(p, "Issue actions").click();
  await p.locator(".menu").getByText("Delete…").click();
  await button(p, "Delete issue").click();
  await expect(p.locator(".issue-page")).toHaveCount(0);
  await expect(row).toHaveCount(0);
  await expect(p.locator("#issue-136 .blocked")).toHaveCount(0);
  await saved(p);
  await p.reload();
  await expect(p.locator(".row")).toHaveCount(count);
  await expect(row).toHaveCount(0);

  await p.keyboard.press("c");
  await p.getByLabel("Issue title").fill("Next one");
  await p.getByLabel("Issue title").press("Control+Enter");
  await expect(p.locator("#issue-" + (id + 1))).toContainText("Next one");
});
test("the assignee list narrows, marks and chooses with the keyboard", async ({
  page: p,
}) => {
  await p.goto("/?space=demo");
  const assignee = button(p, "Assignee for NEA-147");
  await assignee.click();
  await expect(p.getByRole("combobox")).toBeFocused();
  await expect(p.getByRole("option", { selected: true })).toContainText(
    "Sofia Chen",
  );
  await p.keyboard.type("ju");
  await expect(p.getByRole("option")).toHaveCount(1);
  await p.keyboard.press("Enter");
  await expect(p.locator(".menu")).toHaveCount(0);
  await expect(assignee).toHaveAttribute("title", "June Carter");
  await assignee.click();
  await p.keyboard.type("nobody by this name");
  await expect(p.locator(".menu")).toContainText("Nothing matches");
  await p.keyboard.press("Escape");
  // Numbers choose a status at once.
  await button(p, "Status for NEA-147").click();
  await p.keyboard.press("5");
  await expect(p.locator('[data-group="Done"] #issue-147')).toBeVisible();
  // Labels stay open for more than one.
  await button(p, "Label Feature for NEA-147").click();
  await p.locator(".menu").getByText("Bug", { exact: true }).click();
  await p.locator(".menu").getByText("Docs", { exact: true }).click();
  await p.keyboard.press("Escape");
  await expect(p.locator("#issue-147 .f-label")).toHaveCount(3);
});
test("a menu near the bottom opens upwards and stays on the screen", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1100, height: 620 });
  await p.goto("/?space=demo");
  const last = p.locator(".row [aria-label^='Assignee for']").last();
  await last.scrollIntoViewIfNeeded();
  await last.click();
  const menu = (await p.locator(".menu").boundingBox())!;
  const from = (await last.boundingBox())!;
  expect(menu.y).toBeGreaterThanOrEqual(0);
  expect(menu.y + menu.height).toBeLessThanOrEqual(from.y);
  expect(from.y - menu.y - menu.height).toBeLessThan(12);
});
