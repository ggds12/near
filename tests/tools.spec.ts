import { test, expect, type Page } from "@playwright/test";
const headers = { origin: "http://127.0.0.1:5185" };
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function signup(p: Page, name: string) {
  const response = await p.request.post("/api/session", {
    headers,
    data: {
      action: "register",
      name,
      email: name + "@example.test",
      password: "Local-only-password",
    },
  });
  expect(response.status()).toBe(200);
}
async function saved(p: Page) {
  await expect(p.locator(".saving,.error")).toHaveCount(0);
}
test("block editor splits, checks, reorders, undoes and saves Markdown", async ({
  page: p,
}) => {
  await signup(p, "Blocks");
  await p.goto("/?space=personal");
  await btn(p, "Documents").click();
  await btn(p, "New document").click();
  await p.getByLabel("Name", { exact: true }).fill("Plan");
  await p
    .getByLabel("Document", { exact: true })
    .fill("# Launch\n\n- [ ] Draft\n\n| a | b |\n| - | - |\n| 1 | 2 |");
  await btn(p, "Blocks").click();
  await p.getByLabel("Block 1 · Heading 1").fill("Release");
  const task = p.getByLabel("Block 2 · Checklist");
  // End scrolls the window on macOS, so move the cursor with the text shortcut.
  await task.press("ControlOrMeta+ArrowRight");
  await task.press("Enter");
  await expect(p.getByLabel("Block 3 · Checklist")).toBeFocused();
  await p.keyboard.type("Publish");
  await p.getByLabel("Complete Draft").check();
  await btn(p, "Move block 3 up").click();
  await btn(p, "Delete block 1").click();
  await expect(p.getByLabel("Block 1 · Checklist")).toHaveValue("Publish");
  await btn(p, "Undo").click();
  await btn(p, "Write").click();
  await expect(p.getByLabel("Document", { exact: true })).toHaveValue(
    "# Release\n\n- [ ] Publish\n- [x] Draft\n\n| a | b |\n| - | - |\n| 1 | 2 |",
  );
  await btn(p, "Save document").click();
  await saved(p);
  await p.locator(".brand button").first().click();
  await btn(p, "Preferences…").click();
  await btn(p, "History").click();
  await expect(p.getByText("Plan", { exact: true })).toBeVisible();
  await p.getByLabel("History type").selectOption("Issue");
  await expect(p.getByText("No changes match these filters.")).toBeVisible();
});
test("CSV import previews, saves once and skips duplicates on the second run", async ({
  page: p,
}) => {
  await signup(p, "Importer");
  await p.goto("/?space=personal");
  async function pick() {
    await p.locator(".brand button").first().click();
    await btn(p, "Preferences…").click();
    await btn(p, "Import & export").click();
    await btn(p, "Import from Linear").click();
    await p.getByLabel("Linear CSV file").setInputFiles({
      name: "export.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "ID,Team,Title,Status,Priority,Assignee,Project,Created\nAPP-1,App,Imported one,Building,High,Rui,Site,2026-01-02\nAPP-2,App,Imported two,Todo,Low,,Site,2026-01-03",
      ),
    });
  }
  await pick();
  await expect(p.getByLabel("Status for Building")).toHaveValue("In Progress");
  await p.getByLabel("Status for Building").selectOption("In Review");
  await btn(p, "Import 2 issues").click();
  await saved(p);
  await p.reload();
  await expect(p.getByText("Imported one")).toBeVisible();
  await expect(p.getByLabel("Status for NEA-1")).toHaveAttribute(
    "title",
    "In Review",
  );
  await pick();
  await expect(btn(p, "Nothing new to import")).toBeDisabled();
});
test("channels hide the webhook, stay owner-only and refuse the demo", async ({
  page: p,
}) => {
  await signup(p, "Channels");
  await p.goto("/?space=personal#integrations");
  const slack = p.getByRole("region", { name: "Slack" });
  await p
    .getByLabel("Slack webhook URL")
    .fill("https://example.test/services/a/b/c");
  await btn(p, "Connect Slack").click();
  await expect(p.getByRole("alert")).toContainText("incoming webhook URL");
  await p
    .getByLabel("Slack webhook URL")
    .fill("https://hooks.slack.com/services/T0/B0/hidden");
  await btn(p, "Connect Slack").click();
  await expect(p.getByLabel("Slack notifications")).toHaveValue("Paused");
  await p.getByLabel("Slack notifications").selectOption("Status changes");
  await expect(slack.getByText("Active")).toBeVisible();
  const info = await p.request.get("/api/channels?space=personal");
  expect(await info.text()).not.toContain("hidden");
  const test = await p.request.post("/api/channels?space=personal", {
    headers,
    data: { action: "test", provider: "Slack" },
  });
  expect(test.status()).toBe(403);
  expect((await p.request.get("/api/channels?space=demo")).status()).toBe(403);
  const team = await (
    await p.request.post("/api/teams", {
      headers,
      data: { action: "create", name: "Crew" },
    })
  ).json();
  const invite = await (
    await p.request.post("/api/teams", {
      headers,
      data: { action: "invite", team: team.team, role: "viewer" },
    })
  ).json();
  const own = "?team=" + team.team;
  expect((await p.request.get("/api/channels" + own)).status()).toBe(200);
  await signup(p, "Watcher");
  expect((await p.request.get("/api/history" + own)).status()).toBe(403);
  await p.request.post("/api/teams", {
    headers,
    data: { action: "join", code: invite.code },
  });
  expect((await p.request.get("/api/channels" + own)).status()).toBe(403);
  const log = await p.request.get("/api/history" + own);
  expect(log.status()).toBe(200);
  expect(await log.text()).not.toContain(invite.code);
  await p.goto("/?space=demo#assistant");
  await expect(
    p.getByText(/The assistant (is not installed|uses Apple Intelligence)/),
  ).toBeVisible();
});
test("profile name, photo and password apply across teams and sessions", async ({
  page: p,
  request,
}) => {
  await signup(p, "Before");
  const call = async (data: object) =>
    (await p.request.post("/api/teams", { headers, data })).json();
  const { team } = await call({ action: "create", name: "Studio" });
  const { code } = await call({ action: "invite", team, role: "editor" });
  const peer = await request.post("/api/session", {
    headers,
    data: {
      action: "register",
      name: "Peer",
      email: "peer@example.test",
      password: "Local-only-password",
    },
  });
  expect(peer.status()).toBe(200);
  await request.post("/api/teams", { headers, data: { action: "join", code } });
  await p.goto("/?team=" + team);
  await btn(p, "Create issue").first().click();
  await p.getByLabel("Issue title").fill("Owned");
  await p.getByLabel("Assignee", { exact: true }).selectOption("Before");
  await p.locator("dialog .primary").click();
  await saved(p);
  await p.goto("/?team=" + team + "#profile");
  await p.reload();
  await p.getByLabel("Display name").fill("peer");
  await btn(p, "Update").click();
  await expect(p.getByRole("alert")).toContainText("already uses this name");
  await p.getByLabel("Display name").fill("After");
  const reloaded = p.waitForEvent("load");
  await btn(p, "Update").click();
  await reloaded;
  await expect(p.getByLabel("Display name")).toHaveValue("After");
  await p
    .getByLabel("Profile picture file")
    .setInputFiles("public/avatars/alex.jpg");
  await expect(p.locator(".photo-button img")).toBeVisible();
  const path = "/api/workspace?team=" + team;
  const { data } = await (await request.get(path)).json();
  expect(data.issues[0].assignee).toBe("After");
  expect(data.issues[0].creator).toBe("After");
  const photo = data.people[0].photo;
  expect((await request.get(photo)).headers()["content-type"]).toBe(
    "image/jpeg",
  );
  await request.post("/api/session", {
    headers,
    data: {
      action: "register",
      name: "Stranger",
      email: "stranger@example.test",
      password: "Local-only-password",
    },
  });
  expect((await request.get(photo)).status()).toBe(404);
  const login = (password: string) =>
    request.post("/api/session", {
      headers,
      data: { action: "login", email: "before@example.test", password },
    });
  expect((await login("Local-only-password")).status()).toBe(200);
  await btn(p, "Security & access").click();
  await expect(p.getByText("2 active sessions")).toBeVisible();
  await p.getByLabel("Current password").fill("wrong-password");
  await p.getByLabel("New password", { exact: true }).fill("Another-password");
  await p.getByLabel("Confirm new password").fill("Another-password");
  await btn(p, "Change password").click();
  await expect(p.getByRole("alert")).toContainText("incorrect");
  await p.getByLabel("Current password").fill("Local-only-password");
  await btn(p, "Change password").click();
  await expect(p.getByRole("status")).toContainText("Password changed");
  expect((await request.get("/api/workspace")).status()).toBe(401);
  expect((await login("Local-only-password")).status()).toBe(401);
  expect((await login("Another-password")).status()).toBe(200);
});
