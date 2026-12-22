import {
  test,
  expect,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
const origin = "http://127.0.0.1:5185";
const headers = { origin };
const password = "Test account, local only!";
function button(p: Page, name: string) {
  return p.getByRole("button", { name, exact: true });
}
async function register(p: Page, name: string) {
  await p.goto("/");
  const open = button(p, "Create an account");
  await p.locator(".auth-box").waitFor();
  if (await open.count()) await open.click();
  await p.getByLabel("Display name").fill(name);
  await p.getByLabel("Email").fill(name + "@example.test");
  await p.getByLabel("Password").fill(password);
  await button(p, "Create account").click();
  await expect(button(p, "My issues")).toBeVisible();
}
async function openTeams(p: Page) {
  await p.locator(".brand button").first().click();
  await button(p, "Invite and manage members").click();
}
const api = (r: APIRequestContext, action: string, params: object = {}) =>
  r.post("/api/teams", { headers, data: { action, ...params } });
test("private teams, live changes, roles and immediate revocation", async ({
  page: a,
  browser,
}) => {
  test.setTimeout(35000);
  const guest = await browser.newContext({ baseURL: origin });
  const b = await guest.newPage();
  try {
    await register(a, "Anna");
    await register(b, "Ivan");
    await openTeams(a);
    await button(a, "Create team").click();
    await a.getByLabel("Team name").fill("Design team");
    await button(a, "Create").click();
    await expect(a.locator(".presence")).toContainText("1 online");
    const team = Number(new URL(a.url()).searchParams.get("team"));
    const path = "/api/workspace?team=" + team;
    expect((await b.request.get(path)).status()).toBe(403);
    await openTeams(a);
    await button(a, "Create invite").click();
    const code = (await a.getByLabel("Invitation link").inputValue()).split(
      "#invite=",
    )[1];
    await button(a, "Close settings").click();
    await openTeams(b);
    await button(b, "Join team").click();
    await b.getByLabel("Invitation code").fill(code);
    await button(b, "Join").click();
    await expect(b.locator(".presence")).toContainText("View only");
    expect((await api(b.request, "join", { code })).status()).toBe(404);
    await expect(a.locator(".presence")).toContainText("2 online");
    await expect(button(b, "Create issue")).toBeHidden();
    const snapshot = await (await b.request.get(path)).json();
    expect(
      (await b.request.put(path, { headers, data: snapshot })).status(),
    ).toBe(403);
    expect(
      (await api(b.request, "invite", { team, role: "editor" })).status(),
    ).toBe(403);
    await button(a, "Create issue").first().click();
    await a.getByLabel("Issue title").fill("Cross-session test");
    await a.getByLabel("Assignee", { exact: true }).selectOption("Ivan");
    await a.locator("dialog .primary").click();
    await expect(button(b, "Cross-session test")).toBeVisible({
      timeout: 3500,
    });
    await button(b, "My issues").click();
    await button(b, "Cross-session test").click();
    await expect(b.getByLabel("Issue title")).not.toBeEditable();
    await expect(b.getByLabel("Comment", { exact: true })).toHaveCount(0);
    await b.keyboard.press("Escape");
    await openTeams(a);
    await a.getByLabel("Role for Ivan").selectOption("editor");
    await expect(button(b, "Create issue").first()).toBeVisible();
    await button(a, "Close settings").click();
    await button(b, "Cross-session test").click();
    await b.getByLabel("Comment", { exact: true }).fill("Ready to review");
    await b.getByLabel("Status", { exact: true }).selectOption("In Review");
    await button(b, "Send comment").click();
    await expect(a.locator(".group-label")).toContainText("In Review");
    await button(a, "Cross-session test").click();
    await expect(a.locator(".comment-card")).toContainText("Ivan");
    await expect(
      a.getByText("Ready to review", { exact: false }),
    ).toBeVisible();
    await a.keyboard.press("Escape");
    await openTeams(a);
    a.once("dialog", (dialog) => dialog.accept());
    await button(a, "Remove Ivan").click();
    await expect(b.getByText("Access unavailable")).toBeVisible();
    expect((await b.request.get(path)).status()).toBe(403);
    expect((await b.request.get("/api/github?space=personal")).status()).toBe(
      404,
    );
  } finally {
    await guest.close();
  }
});
test("private data, sessions and user-specific spaces", async ({
  page: p,
  request,
}) => {
  for (const path of [
    "/api/workspace",
    "/api/workspace?space=personal",
    "/api/events",
    "/api/github?space=personal",
  ])
    expect((await request.get(path)).status()).toBe(401);
  await register(p, "Lou");
  await p.goto("/?space=personal");
  await expect(p.locator(".empty")).toBeVisible();
  const one = await (
    await p.request.get("/api/workspace?space=personal")
  ).json();
  const auth = await request.post("/api/session", {
    headers,
    data: {
      action: "register",
      name: "Second",
      email: "new-account@example.test",
      password,
    },
  });
  expect(auth.status()).toBe(200);
  const other = await (
    await request.get("/api/workspace?space=personal")
  ).json();
  expect(other.workspaceId).not.toBe(one.workspaceId);
  expect(
    (
      await request.put("/api/workspace?space=personal", { headers, data: one })
    ).status(),
  ).toBe(409);
  await button(p, "NEAR Personal").click();
  await button(p, "Log out").click();
  await expect(button(p, "Sign in")).toBeVisible();
  expect((await p.request.get("/api/workspace")).status()).toBe(401);
  await p.getByLabel("Email").fill("lou@example.test");
  await p.getByLabel("Password").fill("wrong password");
  await button(p, "Sign in").click();
  await expect(p.getByRole("alert")).toBeVisible();
  await p.getByLabel("Password").fill(password);
  await button(p, "Sign in").click();
  await expect(button(p, "My issues")).toBeVisible();
});
test("revoked invitations, disjoint edits and protected membership history", async ({
  page: a,
  browser,
}) => {
  test.setTimeout(35000);
  const peer = await browser.newContext({ baseURL: origin });
  const b = await peer.newPage();
  try {
    await register(a, "Taylor");
    await register(b, "Sam");
    const { team } = await (
      await api(a.request, "create", { name: "Working together" })
    ).json();
    const issuePath = "/api/workspace?team=" + team;
    const { code: expired } = await (
      await api(a.request, "invite", { team, role: "editor" })
    ).json();
    const pending = await (
      await a.request.get("/api/teams?team=" + team)
    ).json();
    expect(
      (
        await api(a.request, "revoke", { team, invite: pending.invites[0].id })
      ).status(),
    ).toBe(200);
    expect((await api(b.request, "join", { code: expired })).status()).toBe(
      404,
    );
    const { code } = await (
      await api(a.request, "invite", { team, role: "editor" })
    ).json();
    expect((await api(b.request, "join", { code })).status()).toBe(200);
    const body = await (await b.request.get(issuePath)).json();
    body.data.people.push({ name: "Uninvited" });
    expect(
      (await b.request.put(issuePath, { headers, data: body })).status(),
    ).toBe(403);
    expect(
      (
        await api(b.request, "role", {
          team,
          member: pending.members[0].id,
          role: "viewer",
        })
      ).status(),
    ).toBe(403);
    await Promise.all([a.goto("/?team=" + team), b.goto("/?team=" + team)]);
    await expect(a.locator(".presence")).toContainText("2 online");
    for (const name of ["First edit", "Second edit"]) {
      await button(a, "Create issue").first().click();
      await a.getByLabel("Issue title").fill(name);
      await a.locator("dialog .primary").click();
      await expect(button(b, name)).toBeVisible();
    }
    await button(b, "First edit").click();
    await button(a, "Second edit").click();
    await a.getByLabel("Comment", { exact: true }).fill("From Taylor");
    await button(a, "Send comment").click();
    await expect(a.locator(".saving,.error")).toHaveCount(0);
    await b.getByLabel("Comment", { exact: true }).fill("From Sam");
    await button(b, "Send comment").click();
    await expect(b.locator(".saving,.error")).toHaveCount(0);
    await expect(a.locator(".comments")).toHaveCount(2);
    const latest = await (await b.request.get(issuePath)).json();
    expect(
      latest.data.issues.map(
        (i: { activity: { author: string }[] }) => i.activity[0].author,
      ),
    ).toEqual(["Taylor", "Sam"]);
    latest.data.issues[0].activity = [];
    expect(
      (await b.request.put(issuePath, { headers, data: latest })).status(),
    ).toBe(403);
  } finally {
    await peer.close();
  }
});

test("an invitation link works in a tab that already has NEAR open", async ({
  page: a,
  browser,
}) => {
  const guest = await browser.newContext({ baseURL: origin });
  const b = await guest.newPage();
  try {
    await register(a, "Marta");
    const { team } = await (
      await api(a.request, "create", { name: "Open tab" })
    ).json();
    const link = async () =>
      "/#invite=" +
      (await (await api(a.request, "invite", { team, role: "editor" })).json())
        .code;
    // Signed out: the sign-in screen turns into the sign-up of the invitation.
    await b.goto("/");
    await expect(
      b.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
    await b.goto(await link());
    await expect(
      b.getByRole("heading", { name: "Create your account" }),
    ).toBeVisible();
    // Signed in: it asks before joining the team.
    await b.goto("/");
    await b.reload();
    await register(b, "Nuno");
    b.once("dialog", (d) => d.accept());
    await b.goto(await link());
    await expect(b.locator(".presence")).toContainText("online");
    expect(new URL(b.url()).searchParams.get("team")).toBe(String(team));
  } finally {
    await guest.close();
  }
});
