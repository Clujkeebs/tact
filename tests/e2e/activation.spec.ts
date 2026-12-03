import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const ORIGIN = "http://127.0.0.1:3101";

async function signIn(page: Page, email: string) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  const banner = page.getByRole("region", { name: "Analytics consent" });
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "No thanks" }).click();
  await expect(banner).toBeHidden();

  await page.locator('input[type="email"]').fill(email);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL("**/dashboard");
}

test("the activation endpoint rejects a request without a session", async ({ request }) => {
  const response = await request.get(`${ORIGIN}/api/activation`);
  expect(response.status()).toBe(401);
  const body = (await response.json()) as { ok: boolean; error: { code: string } };
  expect(body.ok).toBe(false);
  expect(body.error.code).toBe("unauthenticated");
});

test("a new account goes from key to first call without a reload", async ({ page, request }) => {
  const email = `activate-${Date.now()}@example.com`;
  await signIn(page, email);

  await expect(page.getByRole("heading", { name: "From key to first call" })).toBeVisible();
  await expect(page.getByText("No active key yet.")).toBeVisible();
  await expect(page.getByText("The live check starts as soon as you create a key.")).toBeVisible();

  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "Create API key" }).click();
  const key = (await page.locator("p.break-all").first().textContent())?.trim() ?? "";
  expect(key).toMatch(/^tsk_live_[A-Za-z0-9_-]+$/);
  // The key appears without a navigation, so focus lands on its copy action.
  await expect(page.getByRole("button", { name: "Copy key" })).toBeFocused();
  // The live wait sits in the key card, next to the action, not below the fold.
  await expect(page.getByText("Waiting for your first call…")).toBeInViewport();
  const createdOverflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(createdOverflow.scrollWidth).toBeLessThanOrEqual(createdOverflow.innerWidth + 1);
  await page.setViewportSize({ width: 1280, height: 900 });

  // The snippets are keyed as soon as the key exists, no copy-paste of a placeholder.
  const mcp = page.locator("pre").filter({ hasText: "claude mcp add" });
  await expect(mcp).toContainText(key);
  await expect(mcp).toContainText("/api/mcp");
  await page.getByRole("tab", { name: "curl" }).click();
  const curl = page.locator("pre").filter({ hasText: "/api/v1/pick_fonts" });
  await expect(curl).toContainText(key);
  await expect(curl).toContainText("Content-Type: application/json");

  await expect(page.getByText("Waiting for your first call…")).toBeVisible();
  await expect(page.getByText(/Listening every 4 seconds/)).toBeVisible();

  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    axe.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.map((node) => node.target.join(" ")),
    })),
  ).toEqual([]);

  // A unique input keeps this a real billable call; a cache hit is free and
  // would leave the quota meter at 0, hiding the dashboard update.
  const api = await request.post(`${ORIGIN}/api/v1/pick_fonts`, {
    headers: { Authorization: `Bearer ${key}` },
    data: {
      vibe: `activation ${Date.now()}, editorial`,
      industry: "developer tools",
      use_case: "landing",
      count: 1,
    },
  });
  expect(api.status()).toBe(200);
  expect(((await api.json()) as { ok: boolean }).ok).toBe(true);

  // The panel polls in place: no navigation, then refreshes the meter by itself.
  await expect(page.getByText(/First call received/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "Agent connected" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "From key to first call" })).toBeHidden();
  expect(new URL(page.url()).pathname).toBe("/dashboard");

  await expect(page.getByText(/1\s*\/\s*50/).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("cell", { name: "pick_fonts" }).first()).toBeVisible();
  await expect(page.getByText("No completed calls")).toBeHidden();
  await expect(page.getByText("Quota used this month")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent completed calls" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "This month by tool" })).toBeVisible();

  // The one-time key survives the post-activation refresh, and the poll must
  // not steal focus a second time.
  await expect(page.locator("p.break-all").first()).toHaveText(key);
  await expect(page.getByRole("button", { name: "Copy key" })).not.toBeFocused();

  await page.setViewportSize({ width: 375, height: 812 });
  const compactOverflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(compactOverflow.scrollWidth).toBeLessThanOrEqual(compactOverflow.innerWidth + 1);
  await page.setViewportSize({ width: 1280, height: 900 });

  const activatedAxe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    activatedAxe.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.map((node) => node.target.join(" ")),
    })),
  ).toEqual([]);
});
