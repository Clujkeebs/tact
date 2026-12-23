import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: "No thanks" }).click();
  await page.locator('input[type="email"]').fill(email);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

test("the directory stays private for anonymous and ordinary sessions", async ({ page }) => {
  await page.goto("/admin/gifts");
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=/);
  await login(page, "ordinary@example.test");
  for (const route of ["/admin", "/admin/crm", "/admin?page=2", "/admin?view=leads", "/admin/gifts", "/admin/reset"]) {
    const response = await page.goto(route);
    await expect(page.getByRole("heading", {name:"Pro gifts"})).toHaveCount(0);
    await expect(page.getByRole("button", {name:"Make reset link"})).toHaveCount(0);
    expect(await response!.text()).not.toContain("Registered accounts");
    expect(await response!.text()).not.toContain("Account activation");
    expect(await response!.text()).not.toContain("Latest evidence");
    expect(await response!.text()).not.toContain("Export leads CSV");
    await expect(page.getByRole("navigation", { name: "Operator views" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Export leads CSV" })).toHaveCount(0);
  }
});

test("an operator switches from accounts to leads at tablet and phone widths", async ({ page, request }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await login(page, "operator@example.test");
  const email = `lead-${Date.now()}@example.com`;
  const lead = await request.post("/api/leads", {
    data: { kind: "waitlist", email }, headers: { "sec-fetch-site": "same-origin" },
  });
  expect(lead.ok()).toBe(true);
  const response = await page.goto("/admin");
  expect(response!.headers()["cache-control"]).toContain("no-store");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Registered accounts" })).toBeVisible();
  await expect(main.getByText(email)).toHaveCount(0);
  await expect(main.getByText(/Verified paying customers unknown/)).toBeVisible();
  await main.getByLabel("Subscription status").selectOption("paused");
  await main.getByRole("button", { name: "Apply" }).click();
  await expect(main.getByText("No accounts on this page.")).toBeVisible();
  for (const [width, height] of [[375, 812], [820, 1180], [1180, 820], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await main.getByRole("link", { name: "Leads", exact: true }).click();
    await main.getByRole("link", { name: /^Waitlist/ }).click();
    const row = main.getByRole("listitem").filter({ hasText: email });
    await row.getByRole("button", { name: /Mark done/ }).click();
    await row.getByRole("button", { name: /Reopen/ }).click();
    await expect(row.getByRole("button", { name: /Mark done/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await main.getByRole("link", { name: "Accounts", exact: true }).click();
    await expect(main.getByText("operator@example.test", { exact: true })).toBeVisible();
    await expect(main.getByRole("rowheader", {name:"Completed start"})).toBeVisible();
    await expect(main.getByRole("rowheader", {name:"No call receipt"})).toBeVisible();
    await main.getByText("How to read these counts").click();
    await expect(main.getByText(/Never connected is unknown/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test("gift controls stay disabled on local accounts even for an administrator", async ({page}) => {
  await login(page, "operator@example.test");
  await page.goto("/admin/gifts");
  await expect(page.getByRole("heading",{name:"Pro gifts"})).toBeVisible();
  await expect(page.getByText("Gifts require the PostgreSQL account store.")).toBeVisible();
  await expect(page.getByRole("button",{name:"Grant three months"})).toHaveCount(0);
});

test("an operator makes a reset link and the person chooses a new password with it once", async ({ browser }) => {
  const email = `locked-${Date.now()}@example.test`;
  const person = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const theirs = await person.newPage();
  await login(theirs, email);
  const operator = await (await browser.newContext()).newPage();
  await login(operator, "operator@example.test");
  await operator.goto("/admin/reset");
  await operator.getByLabel("Their sign-up email").fill(email);
  await operator.getByRole("button", { name: "Make reset link" }).click();
  const link = (await operator.getByRole("region", { name: "Reset link" }).getByText(/\/reset#/).innerText()).trim();
  const path = link.slice(link.indexOf("/reset#"));

  await theirs.goto(path);
  await theirs.getByLabel("New password").fill("a-brand-new-password");
  await theirs.getByRole("button", { name: "Save new password" }).click();
  await expect(theirs.getByText("Your new password is saved.")).toBeVisible();
  await expect(theirs).toHaveURL(/\/reset$/);

  const again = await person.newPage();
  await again.goto(path);
  await again.getByLabel("New password").fill("another-new-password");
  await again.getByRole("button", { name: "Save new password" }).click();
  await expect(again.getByRole("alert").filter({ hasText: "already used" })).toBeVisible();
});
