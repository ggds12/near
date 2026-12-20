import { test, expect, type Page } from "@playwright/test";
import { today } from "../src/workspace.ts";
const origin = "http://127.0.0.1:5185";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function openMore(p: Page, name: string) {
  await button(p, "More").click();
  await p.locator(".menu").getByText(name, { exact: true }).click();
}
async function setup(p: Page, email: string, team = false) {
  const r = await p.request.post("/api/session", {
    headers: { origin },
    data: {
      action: "register",
      name: "Planning",
      password: "Testing locally only",
      email,
    },
  });
  expect(r.status()).toBe(200);
  if (!team) return p.goto("/?space=demo");
  const result = await p.request.post("/api/teams", {
    headers: { origin },
    data: { action: "create", name: "Planning" },
  });
  await p.goto("/?team=" + (await result.json()).team);
}
test("team rules and recurring schedule survive reload without changing the demo", async ({
  page: p,
}) => {
  await setup(p, "rules@example.test", true);
  await button(p, "Automations").click();
  await button(p, "New rule").click();
  await p.getByLabel("Rule name").fill("Important by default");
  await button(p, "Save rule").click();
  await expect(p.locator(".saving,.error")).toHaveCount(0);
  await button(p, "Recurring").click();
  await button(p, "New issue").click();
  await p.getByLabel("Issue title").fill("Monthly review");
  await button(p, "More properties").click();
  await p.getByLabel("Repeat", { exact: true }).selectOption("Monthly");
  await p.getByLabel("Next due").fill(today(12));
  await p.locator("dialog .primary").click();
  await expect(p.locator(".saving,.error")).toHaveCount(0);
  await p.reload();
  await button(p, "Recurring").click();
  await p.getByText("Monthly review").click();
  await expect(p.getByLabel("Next due")).toHaveValue(today(12));
  await expect(p.getByLabel("Priority", { exact: true })).toHaveValue("High");
  await p.getByLabel("Status", { exact: true }).selectOption("Done");
  await expect(p.locator(".saving,.error")).toHaveCount(0);
  await button(p, "Close issue").click();
  await p
    .getByRole("main")
    .getByRole("button", { name: "History", exact: true })
    .click();
  await expect(p.locator(".plan-row")).toContainText("Important by default");
  await button(p, "Rules").click();
  await button(p, "Pause Important by default").click();
  await expect(p.getByText("Paused")).toBeVisible();
  await expect(p.locator(".saving,.error")).toHaveCount(0);
  await p.goto("/?space=demo");
  await button(p, "Automations").click();
  await expect(p.getByText("No active rules")).toBeVisible();
});
test("dashboard drill-down, report export and timeline scheduling", async ({
  page: p,
}) => {
  await setup(p, "charts@example.test");
  await button(p, "Home").click();
  await p.locator(".kpis button").filter({ hasText: "Completed" }).click();
  await expect(p.locator("#issue-breakdown .plan-row")).toHaveCount(4);
  await openMore(p, "Reports");
  await p.getByLabel("Report grouping").selectOption("assignee");
  await expect(p.locator("table tbody tr")).toHaveCount(6);
  const download = p.waitForEvent("download");
  await button(p, "Export report").click();
  expect((await download).suggestedFilename()).toContain("near-assignee");
  await openMore(p, "Timeline");
  await button(p, "New project").click();
  await p.getByLabel("Name", { exact: true }).fill("Time range");
  await p.getByLabel("Start date").fill(today(-2));
  await p.getByLabel("Target date").fill(today(5));
  await button(p, "Save project").click();
  await expect(
    p
      .locator(".time-row")
      .filter({ hasText: "Time range" })
      .locator(".time-bar"),
  ).toBeVisible();
  await p.getByLabel("Timeline zoom").selectOption("7");
  await button(p, "Next period").click();
  await button(p, "Today").click();
  await p.locator(".plan-tools").getByText("Issues", { exact: true }).click();
  await button(p, "New issue").click();
  await p.getByLabel("Issue title").fill("Date check");
  await p.getByLabel("Due date", { exact: true }).fill(today(-1));
  await expect(p.locator("dialog .primary")).toBeDisabled();
  await p.getByLabel("Due date", { exact: true }).fill(today(1));
  await p.locator("dialog .primary").click();
  await expect(
    p.locator(".time-row").filter({ hasText: "Date check" }),
  ).toBeVisible();
  await expect(p.locator(".saving,.error")).toHaveCount(0);
});

test("saved dashboards and report groups can be reopened", async ({
  page: p,
}) => {
  await setup(p, "preset@example.test", true);
  await button(p, "Home").click();
  await button(p, "Save dashboard").click();
  await p.getByLabel("Preset name").fill("Short overview");
  await p.getByLabel("Activity", { exact: true }).uncheck();
  await button(p, "Save").click();
  await expect(p.locator(".saving,.error")).toHaveCount(0);
  await p.reload();
  await p
    .getByLabel("Saved dashboard")
    .selectOption({ label: "Short overview" });
  await expect(p.getByText("Issue activity")).not.toBeVisible();
  await openMore(p, "Reports");
  await p.getByLabel("Report grouping").selectOption("priority");
  await button(p, "Save report").click();
  await p.getByLabel("Preset name").fill("Priority overview");
  await button(p, "Save").click();
  await expect(p.locator(".saving,.error")).toHaveCount(0);
  await p.reload();
  await p
    .getByLabel("Saved report")
    .selectOption({ label: "Priority overview" });
  await expect(p.getByLabel("Report grouping")).toHaveValue("priority");
});
