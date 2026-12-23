import { expect, test, type Page } from "@playwright/test";

const ORIGIN = "http://127.0.0.1:3101";

async function signIn(page: Page, email: string) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  const banner = page.getByRole("region", { name: "Analytics consent" });
  if (await banner.isVisible().catch(() => false)) await banner.getByRole("button", { name: "No thanks" }).click();
  await page.locator('input[type="email"]').fill(email);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

test("a referral link credits both accounts after the new account's first calls", async ({ browser, request }) => {
  const stamp = Date.now();
  const alice = await (await browser.newContext()).newPage();
  await signIn(alice, `ref-alice-${stamp}@example.com`);
  const card = alice.getByRole("region", { name: /Give 50 calls, get 50/ });
  await expect(card).toBeVisible();
  await expect(card.getByText("No one has joined with your link yet.")).toBeVisible();
  const link = (await card.locator("code").textContent())?.trim() ?? "";
  expect(link).toMatch(/\/r\/[a-z2-7]{10}$/);

  const bob = await (await browser.newContext()).newPage();
  await bob.goto(link.replace(/^https?:\/\/[^/]+/, ORIGIN));
  await signIn(bob, `ref-bob-${stamp}@example.com`);
  await bob.locator("summary").filter({ hasText: "API key for Cursor (Grok Build), Freebuff, Codex and raw requests" }).click();
  await bob.getByRole("button", { name: "Create API key" }).click();
  await expect(bob.locator("p.break-all").first()).toHaveText(/^tct_live_/);
  const key = (await bob.locator("p.break-all").first().textContent())?.trim();

  for (let i = 0; i < 2; i++) {
    const call = await request.post(`${ORIGIN}/api/v1/pick_fonts`, {
      headers: { Authorization: `Bearer ${key}` },
      data: { vibe: `referral ${stamp} ${i}`, industry: "developer tools", use_case: "landing", count: 1 },
    });
    expect(call.status()).toBe(200);
  }

  await alice.reload();
  await expect(alice.getByText("1 person has joined with your link: 50 extra calls a month.")).toBeVisible();
  await expect(alice.getByText(/calls a month, plus 50 from referrals\./)).toBeVisible();
  await bob.reload();
  await expect(bob.getByText(/calls a month, plus 50 from referrals\./)).toBeVisible();
});
