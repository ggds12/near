import { test, expect, type Page } from "@playwright/test";
import { defaults } from "../src/operations";
const origin = "http://127.0.0.1:5185",
  headers = { origin };
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function signup(p: Page, name: string) {
  const response = await p.request.post("/api/session", {
    headers,
    data: {
      action: "register",
      name,
      email: name.replaceAll(" ", "") + "@example.test",
      password: "Local-only-password",
    },
  });
  expect(response.status()).toBe(200);
}
async function saved(p: Page) {
  await expect(p.locator(".saving,.error")).toHaveCount(0);
}
test("Markdown, image preview, file downloads and removal persist", async ({
  page: p,
}) => {
  await signup(p, "Writer");
  await p.goto("/?space=personal");
  await btn(p, "Documents").click();
  await btn(p, "New document").click();
  await p.getByLabel("Name", { exact: true }).fill("Brief");
  await p
    .getByLabel("Document", { exact: true })
    .fill(
      "# Summary\n\n**Ready** ![external](https://example.test/img) <script>alert(1)</script>",
    );
  await btn(p, "Preview").click();
  await expect(p.locator(".markdown h1")).toHaveText("Summary");
  await expect(p.locator(".markdown strong")).toHaveText("Ready");
  await expect(p.locator(".markdown img,.markdown script")).toHaveCount(0);
  await p.getByLabel("Upload files").setInputFiles([
    { name: "brief.txt", mimeType: "text/plain", buffer: Buffer.from("hello") },
    {
      name: "dot.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvNAAAAAElFTkSuQmCC",
        "base64",
      ),
    },
  ]);
  await expect(p.locator(".attached img")).toBeVisible();
  await btn(p, "Save document").click();
  await saved(p);
  await p.reload();
  await btn(p, "Documents").click();
  await p.getByText("Brief", { exact: true }).click();
  await expect(p.locator(".attached")).toHaveCount(2);
  const href = (await p
    .locator(".attached a[download]")
    .first()
    .getAttribute("href"))!;
  expect(await (await p.request.get(href)).text()).toBe("hello");
  expect((await p.request.get(href.replace("personal", "demo"))).status()).toBe(
    404,
  );
  await btn(p, "Remove brief.txt").click();
  await btn(p, "Save document").click();
  await saved(p);
  expect((await p.request.get(href)).status()).toBe(404);
});
test("workflow, personal theme, customer intake, live SLA, linked requests and resolution", async ({
  page: p,
}) => {
  await signup(p, "Intake");
  await p.goto("/?space=personal#preferences");
  await btn(p, "Accent #167762").click();
  await p.getByLabel("Issue list density").selectOption("Compact");
  await btn(p, "Statuses & SLAs").click();
  await p.getByLabel("Name for Todo").fill("Ready");
  await btn(p, "Move up Todo").click();
  await p.getByLabel("Default status").selectOption("In Progress");
  await p.getByLabel("Urgent SLA hours").fill("8");
  await btn(p, "Save settings").click();
  await saved(p);
  await p.reload();
  await expect(p.locator("html")).toHaveAttribute("data-density", "Compact");
  await p.goto("/?space=personal#preferences");
  await p.reload();
  await expect(btn(p, "Accent #167762")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await btn(p, "Close settings").click();
  await btn(p, "More").click();
  await btn(p, "Customers").click();
  await btn(p, "New customer").click();
  await p.getByLabel("Customer name").fill("Example");
  await btn(p, "Save customer").click();
  await btn(p, "New request").click();
  await p.getByLabel("Request details").fill("Fix dashboard");
  await p.getByLabel("Priority").selectOption("Urgent");
  await btn(p, "Send to triage").click();
  await saved(p);
  await btn(p, "New request").click();
  await p.getByLabel("Request details").fill("Related feedback");
  await p.getByLabel("Linked issue").selectOption("1");
  await btn(p, "Link request").click();
  await saved(p);
  await p.goto("/?space=personal#triage");
  await expect(p.locator(".sla")).toContainText("On track");
  await btn(p, "Accept").click();
  await saved(p);
  await btn(p, "Open SLAs").click();
  await expect(p.locator(".op-link")).toContainText("Ready");
  await btn(p, "Issues").click();
  await expect(p.locator(".group-label")).toContainText("Ready");
  await btn(p, "Fix dashboard").click();
  await expect(p.locator(".request-note")).toHaveCount(2);
  await p.getByLabel("Status", { exact: true }).selectOption("Done");
  await saved(p);
  await btn(p, "More").click();
  await p.locator(".menu").getByText("Triage", { exact: true }).click();
  await btn(p, "Resolved").click();
  await expect(p.locator(".sla")).toContainText("Met");
  const data = (
    await (await p.request.get("/api/workspace?space=personal")).json()
  ).data;
  expect(data.issues[0].sla.hours).toBe(8);
  expect(data.policy.order[0]).toBe("Todo");
  await btn(p, "Create issue").first().click();
  await expect(p.getByLabel("Status", { exact: true })).toHaveValue(
    "In Progress",
  );
});
test("project and issue templates create independent records", async ({
  page: p,
}) => {
  await signup(p, "Templates");
  await p.goto("/?space=personal#templates");
  await btn(p, "New template").click();
  await p.getByLabel("Template name").fill("Launch");
  await p.getByLabel("Template type").selectOption("Project");
  await p.getByLabel("Project issues").fill("Build\nShip");
  await btn(p, "Save template").click();
  await saved(p);
  await btn(p, "Use template").click();
  await p.getByLabel("Project name").fill("Beta");
  await btn(p, "Create project").click();
  await saved(p);
  await btn(p, "New template").click();
  await p.getByLabel("Template name").fill("Bug");
  await p.getByLabel("Default title").fill("Repair");
  await p.getByLabel("Description").fill("Steps to reproduce");
  await btn(p, "Save template").click();
  await saved(p);
  await p.reload();
  await btn(p, "Use template").last().click();
  await expect(p.getByLabel("Issue title")).toHaveValue("Repair");
  await p.locator("dialog .primary").click();
  await saved(p);
  await btn(p, "Issues").click();
  await expect(p.locator(".row")).toHaveCount(3);
  await btn(p, "Ship").click();
  await expect(p.getByLabel("Project", { exact: true })).toHaveValue("Beta");
});
test("team mentions become unread again, viewers can read only linked uploads, editors cannot set policy", async ({
  page: a,
  browser,
}) => {
  test.setTimeout(35000);
  const peer = await browser.newContext({ baseURL: origin });
  const b = await peer.newPage();
  try {
    await signup(a, "Olivia");
    await signup(b, "Ian Lee");
    const action = async (p: Page, data: object) =>
      (await p.request.post("/api/teams", { headers, data })).json();
    const { team } = await action(a, { action: "create", name: "Feedback" });
    const { code } = await action(a, {
      action: "invite",
      team,
      role: "viewer",
    });
    const path = "/api/workspace?team=" + team,
      files = "/api/files?team=" + team;
    const binary = {
      headers: { origin, "content-type": "application/octet-stream" },
      data: Buffer.from("sample"),
    };
    const draft = await (
      await a.request.post(files + "&name=secret.txt", binary)
    ).json();
    const download = files + "&id=" + draft.id;
    expect((await b.request.get(download)).status()).toBe(403);
    await action(b, { action: "join", code });
    expect((await b.request.get(download)).status()).toBe(404);
    expect((await b.request.post(files + "&name=x", binary)).status()).toBe(
      403,
    );
    await a.goto("/?team=" + team);
    await b.goto("/?team=" + team);
    await btn(a, "Create issue").first().click();
    await a.getByLabel("Issue title").fill("Check access");
    await a.getByLabel("Upload files").setInputFiles({
      name: "team.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("team"),
    });
    await expect(a.locator(".attached")).toBeVisible();
    await a.locator("dialog .primary").click();
    await saved(a);
    const href =
      files +
      "&id=" +
      (await (await a.request.get(path)).json()).data.issues[0].files[0].id;
    expect(await (await b.request.get(href)).text()).toBe("team");
    for (const text of ["Initial", "Again"]) {
      await btn(a, "Check access").click();
      await a.getByLabel("Comment", { exact: true }).fill(text + " @Ia");
      await btn(a, "@Ian Lee").click();
      await btn(a, "Send comment").click();
      await saved(a);
      await a.keyboard.press("Escape");
      await a.keyboard.press("Escape");
      await expect(a.locator(".issue-page")).toHaveCount(0);
      await expect(
        b.locator(".nav").filter({ hasText: "Inbox" }).locator(".count"),
      ).toHaveText("1");
      await b.locator(".nav").filter({ hasText: "Inbox" }).click();
      await expect(b.locator(".record")).toContainText("Mentioned you");
      await b.locator(".record").click();
      await expect(b.locator("mark").last()).toHaveText("@Ian Lee");
      await b.keyboard.press("Escape");
      await expect
        .poll(async () =>
          Object.keys((await (await b.request.get(path)).json()).seen),
        )
        .toEqual(["1"]);
      expect((await (await a.request.get(path)).json()).seen).toEqual({});
      await expect(
        b.locator(".nav").filter({ hasText: "Inbox" }).locator(".count"),
      ).toHaveCount(0);
    }
    const { members } = await (
      await a.request.get("/api/teams?team=" + team)
    ).json();
    const member = members.find(
      (v: { name: string }) => v.name === "Ian Lee",
    ).id;
    await action(a, { action: "role", team, member, role: "editor" });
    const snapshot = await (await b.request.get(path)).json();
    snapshot.data.policy = defaults;
    expect(
      (await b.request.put(path, { headers, data: snapshot })).status(),
    ).toBe(403);
    await action(a, { action: "remove", team, member });
    expect((await b.request.get(href)).status()).toBe(403);
  } finally {
    await peer.close();
  }
});
