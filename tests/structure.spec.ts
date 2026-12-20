import { test, expect, type Page } from "@playwright/test";
const origin = "http://127.0.0.1:5185";
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function saved(p: Page) {
  await expect(p.locator(".saving,.error")).toHaveCount(0);
}
test("milestones, several labels and blockers, links and document templates persist", async ({
  page: p,
}) => {
  const response = await p.request.post("/api/session", {
    headers: { origin },
    data: {
      action: "register",
      name: "Structure",
      email: "structure@example.test",
      password: "Local-only-password",
    },
  });
  expect(response.status()).toBe(200);
  await p.goto("/?space=personal");
  await btn(p, "Projects").first().click();
  await btn(p, "New project").click();
  await p.getByLabel("Name", { exact: true }).fill("Launch");
  await p.getByLabel("Lead", { exact: true }).selectOption("Me");
  await btn(p, "Add milestone").click();
  await p.getByLabel("Milestone 1", { exact: true }).fill("Beta");
  await p.getByLabel("Milestone 1 date").fill("2031-02-03");
  await btn(p, "Add link").click();
  await p.getByLabel("Link 1 title").fill("Site");
  await p.getByLabel("Link 1 address").fill("https://example.test");
  await p
    .getByLabel("Details")
    .fill("> [!NOTE]\n> See NEA-1\n\n| a | b |\n| - | - |\n| 1 | 2 |");
  await btn(p, "Save project").click();
  await p.getByText("Launch", { exact: true }).click();
  for (const title of ["One", "Two", "Three"]) {
    await btn(p, "Create issue").first().click();
    await p.getByLabel("Issue title").fill(title);
    await p.locator("dialog .primary").click();
    await expect(p.locator("dialog")).toHaveCount(0);
  }
  await btn(p, "Three").click();
  await p.getByLabel("Milestone", { exact: true }).selectOption("Beta");
  await p.getByLabel("Label", { exact: true }).selectOption("Bug");
  await p.getByLabel("Add another label").selectOption("Feature");
  await p.getByLabel("Blocked by", { exact: true }).selectOption("1");
  await p.getByLabel("Add another blocker").selectOption("2");
  await expect(p.locator(".extra-value")).toHaveCount(2);
  await saved(p);
  await p.reload();
  await expect(p.locator(".extra-value")).toHaveCount(2);
  // Closing the first blocker must not release the issue.
  await p.keyboard.press("Escape");
  await btn(p, "Status for NEA-1").click();
  await p.locator(".menu").getByText("Done").click();
  await expect(p.locator("#issue-3 .blocked")).toHaveCount(1);
  await btn(p, "Status for NEA-2").click();
  await p.locator(".menu").getByText("Done").click();
  await expect(p.locator("#issue-3 .blocked")).toHaveCount(0);
  await expect(p.locator("#issue-3 .f-label")).toHaveCount(2);
  // A second label must match its filter too.
  await btn(p, "Filter").click();
  await p.locator(".menu").getByText("Label", { exact: true }).click();
  await p.locator(".menu").getByText("Feature", { exact: true }).click();
  await expect(p.locator(".row")).toHaveCount(1);
  await btn(p, "Projects").first().click();
  await p.getByText("Launch", { exact: true }).click();
  await btn(p, "Overview").click();
  await expect(p.locator(".callout")).toHaveText("See NEA-1");
  await expect(p.locator(".project-overview td")).toHaveCount(2);
  await expect(p.locator(".link-list a")).toHaveAttribute(
    "href",
    "https://example.test",
  );
  await p.locator(".milestone summary").click();
  await expect(p.locator(".milestone .child")).toContainText("Three");
  await p.locator(".callout a").click();
  await expect(p.getByLabel("Issue title")).toHaveValue("One");
  await p.locator(".brand button").first().click();
  await btn(p, "Preferences…").click();
  await btn(p, "Templates").click();
  await btn(p, "New template").click();
  await p.getByLabel("Template name").fill("Minutes");
  await p.getByLabel("Template type").selectOption("Document");
  await p.getByLabel("Default title").fill("Weekly minutes");
  await p.getByLabel("Description").fill("## Agenda");
  await btn(p, "Save template").click();
  await btn(p, "Use template").click();
  await expect(p.locator("dialog .markdown h2")).toHaveText("Agenda");
  await saved(p);
});
