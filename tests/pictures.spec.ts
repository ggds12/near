import { test, expect, type Page } from "@playwright/test";
const origin = "http://127.0.0.1:5185";
async function signup(p: Page, name: string) {
  const r = await p.request.post("/api/session", {
    headers: { origin },
    data: {
      action: "register",
      name,
      email: name.toLowerCase().replaceAll(" ", "-") + "@example.test",
      password: "Local-only-password",
    },
  });
  expect(r.status()).toBe(200);
}
const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP4z8AARAwQCgAf7gP9i18U1AAAAABJRU5ErkJggg==",
  "base64",
);
test("a team photo and a project emoji show everywhere and persist", async ({
  page: p,
}) => {
  await signup(p, "Icon owner");
  const created = await p.request.post("/api/teams", {
    headers: { origin },
    data: { action: "create", name: "Pictures" },
  });
  const { team } = await created.json();
  await p.goto("/?team=" + team + "#home");
  const choose = p.getByRole("button", { name: "Change team icon" });
  await choose.click();
  await p.getByLabel("Image file").setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: pixel,
  });
  await expect(p.locator("aside .team-icon.custom img")).toBeVisible();
  await expect(p.locator(".saving,.error")).toHaveCount(0);
  await p.goto("/");
  await expect(p.locator("aside a.team img")).toBeVisible();

  // The same picker refuses a file that is not an image.
  await p.goto("/?team=" + team + "#home");
  await choose.click();
  await p.getByLabel("Image file").setInputFiles({
    name: "fake.png",
    mimeType: "image/png",
    buffer: Buffer.from("text"),
  });
  await expect(p.getByRole("alert")).toContainText("Choose a PNG");
  await p.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(p.locator("aside .team-icon.custom")).toHaveCount(0);
});
test("a server refuses images that are not small encoded pictures", async ({
  page: p,
}) => {
  await signup(p, "Icon guard");
  const created = await p.request.post("/api/teams", {
    headers: { origin },
    data: { action: "create", name: "Guarded" },
  });
  const path = "/api/workspace?team=" + (await created.json()).team;
  const { rev, data, workspaceId } = await (await p.request.get(path)).json();
  const { user } = await (await p.request.get("/api/session")).json();
  const put = async (teamIcon: string, rev: number) =>
    (
      await p.request.put(path, {
        headers: { origin, "x-near-user": String(user.id) },
        data: { rev, workspaceId, data: { ...data, teamIcon } },
      })
    ).status();
  expect(
    await put("data:image/png;base64," + pixel.toString("base64"), rev),
  ).toBe(200);
  for (const bad of [
    "data:image/svg+xml;base64,PHN2Zz4=",
    "https://example.test/a.png",
    "data:image/png;base64," + "A".repeat(70000),
  ])
    expect(await put(bad, rev + 1)).toBe(400);
  expect(await put("🚀", rev + 1)).toBe(200);
});
test("ready-made templates create a project, a document and an issue", async ({
  page: p,
}) => {
  await signup(p, "Gallery owner");
  await p.goto("/#templates");
  const gallery = p.getByRole("region", { name: "Ready-made templates" });
  await gallery.getByRole("button", { name: /Product launch/ }).click();
  await p.getByRole("button", { name: "Use this template" }).click();
  await p.getByLabel("Project name").fill("Launch one");
  await p.getByRole("button", { name: "Create project" }).click();
  await expect(p.locator(".saving,.error")).toHaveCount(0);
  await p.goto("/#templates");
  await p.reload();
  await gallery.getByRole("button", { name: /User story/ }).click();
  await p.getByRole("button", { name: "Use this template" }).click();
  await expect(p.getByLabel("Issue title")).toHaveValue("");
  await p.getByLabel("Issue title").fill("Export a report");
  await p.getByRole("button", { name: "Create issue" }).last().click();
  await expect(p.locator(".saving,.error")).toHaveCount(0);
  await p.goto("/#templates");
  await p.reload();
  await p.getByLabel("Template language").selectOption("pt");
  await gallery.getByRole("button", { name: "Operação" }).click();
  await gallery.getByRole("button", { name: /Ata de reunião/ }).click();
  await p.getByRole("button", { name: "Save to library" }).click();
  await expect(p.locator(".plan-row")).toHaveCount(1);
  await expect(p.locator(".saving,.error")).toHaveCount(0);
  const { data } = await (
    await p.request.get("/api/workspace?space=personal")
  ).json();
  expect(data.projects[0]).toMatchObject({ name: "Launch one", icon: "🚀" });
  expect(data.projects[0].milestones).toHaveLength(3);
  expect(data.issues).toHaveLength(12);
  expect(data.templates[0]).toMatchObject({ kind: "Document", icon: "🗓️" });
  expect(data.templates[0].group).toBeUndefined();
});
