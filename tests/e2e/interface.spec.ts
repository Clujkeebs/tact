import { expect, test, type Page } from "@playwright/test";

/**
 * Keyboard interaction before hydration is lost: React has not attached its
 * handlers and can replace a node that already has focus. The consent banner is
 * client-rendered, and `networkidle` waits for the chunks behind the rest of the
 * page, so this is a reliable "hydrated enough" gate for these tests.
 */
async function openHydrated(page: Page, path = "/") {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Analytics consent")).toBeVisible();
  await page.waitForLoadState("networkidle");
}

test("the skip link focuses the main landmark, then continues into content", async ({ page }) => {
  await openHydrated(page);

  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();

  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main-content$/);
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe("main-content");

  await page.keyboard.press("Tab");
  // The header has its own Start free; the skip link must land past it, in main.
  await expect(page.locator("#main-content").getByRole("link", { name: /Start free/i }).first()).toBeFocused();
});

test("the small-screen menu dismisses on an outside click, and Escape restores focus", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openHydrated(page);

  const menu = page.getByRole("button", { name: "Menu", exact: true });
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");

  // A raw pointer event outside the header: the open panel covers much of the
  // hero at 375px, so an element click could be intercepted by the panel itself.
  await page.mouse.click(8, 600);
  await expect(menu).toHaveAttribute("aria-expanded", "false");

  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(menu).toBeFocused();

  // Tab out of the panel: focus leaves the menu, so it must close rather than
  // cover the page while focus is elsewhere.
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  // Sign in is the last link in the panel; count the links rather than pin the
  // nav's length, so adding or removing a nav item does not break this check.
  const panel = page.locator(`[id="${await menu.getAttribute("aria-controls")}"]`);
  const stops = await panel.getByRole("link").count();
  for (let index = 0; index < stops; index += 1) await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
});

test("the menu stays above the consent card and a link is clickable on a short viewport", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 320 });
  await openHydrated(page);

  const consent = page.getByLabel("Analytics consent");
  await expect(consent).toBeVisible();
  const box = await consent.boundingBox();
  expect(box).not.toBeNull();
  // The card is bounded so it cannot grow over the 64px header.
  expect(box!.y).toBeGreaterThan(64);

  const menu = page.getByRole("button", { name: "Menu", exact: true });
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");

  // The panel overlaps the consent card at this height. It must be the layer
  // that receives the click, or the menu would open onto dead links.
  await page.getByRole("link", { name: "Docs", exact: true }).click();
  await expect(page).toHaveURL(/\/docs$/);
});

test("install tabs follow the arrow, Home and End keyboard model", async ({ page }) => {
  await openHydrated(page, "/docs");

  const first = page.getByRole("tab", { name: "Claude app" });
  await first.focus();
  await page.keyboard.press("ArrowRight");
  const second = page.getByRole("tab", { name: "Claude Code", exact: true });
  await expect(second).toHaveAttribute("aria-selected", "true");
  await expect(second).toBeFocused();

  await page.keyboard.press("End");
  const curl = page.getByRole("tab", { name: "curl" });
  await expect(curl).toHaveAttribute("aria-selected", "true");
  await expect(curl).toBeFocused();
  await expect(page.getByRole("tabpanel")).toContainText("JSON-RPC");

  await page.keyboard.press("Home");
  await expect(first).toHaveAttribute("aria-selected", "true");

  const selectedId = await first.getAttribute("id");
  await expect(page.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", selectedId ?? "");
});

test("a rejected sign-in names the error, marks the field and returns focus to it", async ({ page }) => {
  await page.route("**/api/auth/login", (route) =>
    route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ ok: false, error: { message: "That code has expired. Request a new one." } }),
    }),
  );
  await openHydrated(page, "/login");

  const email = page.getByRole("textbox", { name: "Email" });
  await email.fill("dev@example.com");
  await page.getByRole("button", { name: "Sign in" }).click();

  // Scope to the field's own alert: Next's route announcer is also role=alert.
  const alert = page.locator("#login-error");
  await expect(alert).toHaveAttribute("role", "alert");
  await expect(alert).toHaveText(/That code has expired/);
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toHaveAttribute("aria-describedby", "login-error");
});

test("the one-time-code step moves focus to the code field and announces the message", async ({ page }) => {
  await page.route("**/api/auth/login", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, step: "code", message: "Check your email for a code." }),
    }),
  );
  await openHydrated(page, "/login");

  await page.getByRole("textbox", { name: "Email" }).fill("dev@example.com");
  await page.getByRole("button", { name: "Sign in" }).click();

  const code = page.getByRole("textbox", { name: "Code from your email" });
  await expect(code).toBeFocused();
  await expect(page.getByText("Check your email for a code.")).toBeVisible();
});

test("a refused clipboard write reports failure instead of doing nothing", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error("clipboard denied")) },
    });
  });
  await openHydrated(page, "/docs");

  await page.getByRole("button", { name: "Copy", exact: true }).first().click();
  // The button's accessible name changes, so query it by the new label rather
  // than holding a locator that no longer matches.
  await expect(page.getByRole("button", { name: "Copy failed" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Copy failed" })).toHaveCount(1);
});
