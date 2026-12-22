import { test, expect, type Page } from "@playwright/test";
const origin = "http://127.0.0.1:5185";
const account = {
  name: "Test owner",
  email: "near-owner@example.test",
  password: "local-only-fixture-password",
};
test.beforeAll(async ({ request }) => {
  const setup = await request.post("/api/session", {
    headers: { origin },
    data: { action: "register", ...account },
  });
  // After a failure a new worker finds the account already there.
  expect([200, 409]).toContain(setup.status());
});
test.beforeEach(async ({ context }) => {
  const login = await context.request.post("/api/session", {
    headers: { origin },
    data: { action: "login", ...account },
  });
  expect(login.status()).toBe(200);
});
function button(p: Page, name: string) {
  return p.getByRole("button", { name, exact: true });
}
async function openSettings(p: Page) {
  await p.locator(".brand button").first().click();
  await button(p, "Preferences…").click();
}
async function saved(p: Page) {
  await expect(p.locator(".saving,.error")).toHaveCount(0);
}
test("create, persist, edit, archive, restore and isolate workspaces", async ({
  page: p,
}) => {
  await p.goto("/?space=personal");
  await expect(p.locator(".empty")).toBeVisible();
  await p.keyboard.press("c");
  await p.getByLabel("Issue title").fill("Review the launch");
  await p.getByLabel("Assignee", { exact: true }).selectOption("Me");
  await p.getByLabel("Priority", { exact: true }).selectOption("Urgent");
  await p.locator("dialog .primary").click();
  await expect(button(p, "Review the launch")).toBeVisible();
  await saved(p);
  await p.reload();
  await button(p, "Review the launch").click();
  await p.getByLabel("Status", { exact: true }).selectOption("Done");
  await p.getByLabel("Comment", { exact: true }).fill("Looks good");
  await button(p, "Send comment").click();
  await expect(p.locator(".comment-card")).toContainText("Looks good");
  await button(p, "Edit description").click();
  await p.getByLabel("Description").fill("**Ship** it");
  await p.getByLabel("Issue title").fill("Review the big launch");
  await p.goBack();
  await expect(p.locator(".group-label")).toContainText("Done");
  await saved(p);
  await p.goForward();
  await expect(p.locator(".description-view strong")).toHaveText("Ship");
  await expect(p.getByLabel("Issue title")).toHaveValue(
    "Review the big launch",
  );
  await button(p, "Issue actions").click();
  await button(p, "Archive").click();
  await expect(p.getByText("This issue is archived")).toBeVisible();
  await p.keyboard.press("Escape");
  await expect(button(p, "Review the big launch")).toHaveCount(0);
  await button(p, "More").click();
  await button(p, "Archive").click();
  await button(p, "Review the big launch").click();
  await button(p, "Restore").click();
  await saved(p);
  await p.goto("/?space=demo");
  await expect(p.locator(".row")).toHaveCount(21);
  await expect(button(p, "Review the big launch")).toHaveCount(0);
});
test("board drag and drop, quick edit, filter, saved view, search", async ({
  page: p,
}) => {
  await p.goto("/?space=demo");
  await button(p, "Display").click();
  await button(p, "Board layout").click();
  await p.locator("#issue-135").dragTo(p.locator("#issue-141"));
  await expect(
    p.locator(".group").filter({ hasText: "Todo" }).locator("#issue-135"),
  ).toHaveCount(1);
  await button(p, "Display").click();
  await button(p, "List layout").click();
  await button(p, "Status for NEA-135").click();
  await p.locator(".menu").getByText("Backlog").click();
  await button(p, "Filter").click();
  await p.locator(".menu").getByText("Label", { exact: true }).click();
  await p.locator(".menu").getByText("Bug", { exact: true }).click();
  await expect(p.locator(".row")).toHaveCount(4);
  await button(p, "Save").click();
  await p.getByLabel("View name").fill("All bugs");
  await button(p, "Save view").click();
  await saved(p);
  await p.reload();
  await button(p, "Views").first().click();
  await p.getByText("All bugs", { exact: true }).click();
  await expect(p.locator(".row")).toHaveCount(4);
  await p.keyboard.press("Control+k");
  await p.getByLabel("Search input").fill("nea-148");
  await p.keyboard.press("Enter");
  await expect(p.getByLabel("Issue title")).toHaveValue(
    "Rework command menu navigation",
  );
  await p.keyboard.press("Escape");
  await expect(p.locator(".issue-page")).toHaveCount(0);
});
test("create a project, link an issue and reject dependency loops", async ({
  page: p,
}) => {
  await p.goto("/?space=demo");
  await button(p, "Projects").first().click();
  await button(p, "New project").click();
  await p.getByLabel("Name", { exact: true }).fill("Testing");
  await button(p, "Save project").click();
  await p.getByText("Testing", { exact: true }).click();
  await button(p, "Create issue").first().click();
  await expect(p.getByLabel("Project", { exact: true })).toHaveValue("Testing");
  await p.getByLabel("Issue title").fill("Test report");
  await p.locator("dialog .primary").click();
  await saved(p);
  await p.reload();
  await button(p, "Rework command menu navigation").click();
  await p.getByLabel("Blocked by", { exact: true }).selectOption("139");
  await expect(p.locator(".toast")).toContainText("cycle");
  await expect(p.getByLabel("Blocked by", { exact: true })).toHaveValue("");
  await p.getByLabel("Start date").fill("2030-01-02");
  await expect(p.getByRole("alert")).toContainText("on or before");
});
test("responsive layout and light theme", async ({ page: p }) => {
  await p.goto("/?space=demo");
  await expect(p.locator("aside")).toBeVisible();
  await p.setViewportSize({ width: 390, height: 844 });
  await expect(p.locator("aside")).not.toBeVisible();
  await button(p, "Toggle sidebar").click();
  await button(p, "NEAR").click();
  await button(p, "Preferences…").click();
  await expect(p.locator("html")).toHaveAttribute("data-theme", "dark");
  await p.getByRole("radio", { name: "Light" }).click();
  await expect(p.locator("html")).toHaveAttribute("data-theme", "light");
  await button(p, "Close settings").click();
  await button(p, "Issues").click();
  await button(p, "Display").click();
  await button(p, "Board layout").click();
  await expect(p.locator(".board")).toBeVisible();
});
test("stale writes cannot overwrite newer changes", async ({
  page: p,
  context,
}) => {
  const second = await context.newPage();
  await Promise.all([p.goto("/?space=demo"), second.goto("/?space=demo")]);
  await Promise.all([
    button(p, "Priority for NEA-148").click(),
    button(second, "Priority for NEA-148").click(),
  ]);
  // A tab behind another may stop drawing, so each comes forward for its click.
  await p.bringToFront();
  await p.locator(".menu").getByText("Low").click();
  await saved(p);
  await second.bringToFront();
  await second.locator(".menu").getByText("Medium").click();
  await expect(second.locator(".error")).toContainText("another tab");
  await p.reload();
  await expect(button(p, "Priority for NEA-148")).toHaveAttribute(
    "title",
    "Low",
  );
});
test("documents, cycles, initiatives and members persist", async ({
  page: p,
}) => {
  await p.goto("/?space=personal");
  for (const [section, kind] of [
    ["Documents", "document"],
    ["Cycles", "cycle"],
    ["Initiatives", "initiative"],
    ["Members", "member"],
  ]) {
    if (section === "Members") {
      await openSettings(p);
      await button(p, "Local members").click();
    } else await button(p, section).first().click();
    await button(p, "New " + kind).click();
    await p.getByLabel("Name", { exact: true }).fill("Example " + kind);
    if (section === "Documents")
      await p.getByLabel("Document", { exact: true }).fill("First draft");
    await button(p, "Save " + kind).click();
    await expect(p.getByText("Example " + kind, { exact: true })).toBeVisible();
    await saved(p);
  }
  await p.reload();
  await button(p, "Close settings").click();
  await button(p, "Documents").click();
  await p.getByText("Example document").click();
  await expect(p.locator(".markdown")).toContainText("First draft");
  await button(p, "Write").click();
  await expect(p.getByLabel("Document", { exact: true })).toHaveValue(
    "First draft",
  );
});
test("integration settings show sync controls in personal only", async ({
  page: p,
}) => {
  await p.goto("/?space=demo");
  await openSettings(p);
  await button(p, "Integrations").click();
  await expect(
    p.getByRole("link", { name: "Open personal integrations" }),
  ).toBeVisible();
  await p.route("**/api/github?space=personal", async (route) => {
    const request = route.request();
    const synced = request.method() === "POST";
    if (synced) expect(request.postDataJSON().action).toBe("sync");
    await route.fulfill({
      json: {
        connection: {
          repo: "example/repo",
          account: "example",
          synced: new Date().toISOString(),
          branches: 3,
          pulls: 5,
          changed: synced ? 1 : 0,
        },
        syncing: false,
        error: "",
      },
    });
  });
  await p.getByRole("link", { name: "Open personal integrations" }).click();
  await expect(p.getByText("example/repo")).toBeVisible();
  await button(p, "Sync now").click();
  await expect(button(p, "Sync now")).toBeEnabled();
  await button(p, "Close settings").click();
  await button(p, "Create issue").first().click();
  await p.getByLabel("Issue title").fill("Check integration");
  await p.locator("dialog .primary").click();
  await button(p, "Check integration").click();
  await expect(button(p, "Copy branch name")).toHaveAttribute(
    "title",
    /^feature\/nea-\d+-check-integration$/,
  );
});
test("blocked cross-origin and demo connector requests", async ({
  context,
}) => {
  const request = context.request;
  expect(
    (
      await request.post("/api/github?space=personal", {
        headers: { origin: "https://example.org" },
        data: { action: "disconnect" },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.post("/api/github?space=demo", {
        headers: { origin: "http://127.0.0.1:5185" },
        data: { action: "disconnect" },
      })
    ).status(),
  ).toBe(404);
});

test("settings open over the page and the sidebar marks one place", async ({
  page: p,
}) => {
  await p.goto("/?space=demo");
  const current = p.locator("aside [aria-current=page]");
  await button(p, "Team projects").click();
  await expect(current).toHaveCount(1);
  await expect(current).toHaveAttribute("aria-label", "Team projects");
  await button(p, "Projects").click();
  await expect(current).toHaveCount(1);
  await expect(current).not.toHaveAttribute("aria-label", /.+/);
  await openSettings(p);
  const settings = p.getByRole("dialog", { name: "Settings" });
  await expect(settings).toBeVisible();
  await expect(button(p, "Create issue")).toHaveCount(0);
  await p.getByLabel("Search settings").fill("label");
  await button(p, "Labels").click();
  await expect(p).toHaveURL(/#labels$/);
  await button(p, "Close settings").click();
  await expect(settings).toHaveCount(0);
  await expect(p.locator("h1")).toHaveText("Projects");
  await openSettings(p);
  await p.keyboard.press("Escape");
  await expect(settings).toHaveCount(0);
  await button(p, "Reviews").click();
  await expect(p.locator(".empty")).toContainText("pull requests");
  await p.keyboard.press("[");
  await expect(p.locator("aside")).toHaveCount(0);
  await p.keyboard.press("[");
  await button(p, "Team home").click();
  await expect(p.getByText("Current cycle")).toBeVisible();
});

test("palettes apply at once, survive a reload and give way to Dark", async ({
  page: p,
}) => {
  const html = p.locator("html");
  const base = () =>
    html.evaluate((el) => getComputedStyle(el).getPropertyValue("--base"));
  await p.goto("/?space=demo#preferences");
  await expect(p.getByRole("radio")).toHaveCount(12);
  await expect(p.getByRole("radio", { name: "Dark" })).toBeChecked();
  expect(await base()).toBe("#000000");
  await p.getByRole("radio", { name: "Tide" }).click();
  await expect(html).toHaveAttribute("data-palette", "tide");
  await expect(html).toHaveAttribute("data-theme", "light");
  expect(await base()).toBe("#eef5f7");
  await expect(p.getByText("Accent color")).toHaveCount(0);
  await p.reload();
  await expect(p.getByRole("radio", { name: "Tide" })).toBeChecked();
  expect(await base()).toBe("#eef5f7");
  // Arrow keys move between themes, as in any radio group.
  await p.getByRole("radio", { name: "Tide" }).press("ArrowRight");
  await expect(html).toHaveAttribute("data-palette", "moss");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await p.getByRole("radio", { name: "Dark" }).click();
  await expect(html).toHaveAttribute("data-palette", "dark");
  expect(await base()).toBe("#000000");
  await expect(p.getByText("Accent color")).toBeVisible();
});
