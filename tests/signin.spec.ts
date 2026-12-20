import { expect, test } from "@playwright/test";

test("sign-in masks, completion, errors and password visibility", async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("/");
  await p.locator(".auth-box").waitFor();
  const open = p.getByRole("button", { name: "Create an account" });
  if (await open.count()) await open.click();
  const name = p.getByLabel("Display name"),
    email = p.getByLabel("Email"),
    password = p.getByLabel("Password");
  await name.pressSequentially("rosa 7dos campos");
  await expect(name).toHaveValue("Rosa dos Campos");
  // Editing in the middle keeps the caret there.
  await name.press("Home");
  await name.pressSequentially("ana ");
  await expect(name).toHaveValue("Ana Rosa dos Campos");
  await email.pressSequentially("Ro sa@out");
  await email.press("Tab");
  await expect(email).toHaveValue("rosa@outlook.com");
  await expect(password).toBeFocused();
  await p.keyboard.type("short");
  await expect(p.getByText("5 of 10 characters")).toBeVisible();
  // The drawn dots end where the native caret is.
  const gap = await password.evaluate((el: HTMLInputElement) => {
    const pen = document.createElement("canvas").getContext("2d")!;
    const style = getComputedStyle(el);
    pen.font = style.font;
    return pen.measureText("•").width + parseFloat(style.letterSpacing);
  });
  expect(gap).toBeCloseTo(11, 1);
  await p.getByRole("button", { name: "Create account" }).click();
  await expect(p.getByRole("alert")).toHaveText("Use at least 10 characters.");
  await expect(password).toBeFocused();
  await p.getByRole("button", { name: "Show characters" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(password).toHaveValue("short");
  await p.getByRole("button", { name: "Hide characters" }).click();
  await expect(password).toHaveAttribute("type", "password");
  expect(errors).toEqual([]);
});

test("switching to sign-up moves focus within the click", async ({
  page: p,
}) => {
  // Any account makes the sign-in form offer the switch.
  await p.request.post("/api/session", {
    headers: { origin: "http://127.0.0.1:5185" },
    data: {
      action: "register",
      name: "Focus",
      email: "focus@example.test",
      password: "Test account, local only!",
    },
  });
  await p.context().clearCookies();
  await p.goto("/");
  await p.locator(".auth-box").waitFor();
  const focused = await p
    .getByRole("button", { name: "Create an account" })
    .evaluate((el: HTMLElement) => {
      el.click();
      return document.activeElement?.id;
    });
  expect(focused).toBe("auth-name");
});

test.describe("without motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("signs in without the film", async ({ page: p }) => {
    await p.goto("/");
    await p.locator(".auth-box").waitFor();
    const open = p.getByRole("button", { name: "Create an account" });
    if (await open.count()) await open.click();
    await p.getByLabel("Display name").fill("Vera");
    await p.getByLabel("Email").fill("vera@example.test");
    await p.getByLabel("Password").fill("Test account, local only!");
    await p.getByRole("button", { name: "Create account" }).click();
    await expect(p.getByRole("button", { name: "My issues" })).toBeVisible();
  });
});
