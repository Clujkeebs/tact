import { promises as fs } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const STORE = path.join(process.cwd(), ".data", "e2e", "store.json");

interface StoredEvent {
  name: string;
  user_id: string | null;
  dedupe_key: string | null;
  properties: Record<string, unknown>;
}

interface StoredUser {
  id: string;
  email: string;
  analytics_consent?: boolean;
}

async function readStore(): Promise<{ users: StoredUser[]; analytics_events: StoredEvent[] }> {
  try {
    const raw = await fs.readFile(STORE, "utf8");
    const parsed = JSON.parse(raw) as { users?: StoredUser[]; analytics_events?: StoredEvent[] };
    return { users: parsed.users ?? [], analytics_events: parsed.analytics_events ?? [] };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return { users: [], analytics_events: [] };
    }
    throw error;
  }
}

async function eventsFor(email: string): Promise<StoredEvent[]> {
  const store = await readStore();
  const user = store.users.find((entry) => entry.email === email);
  if (!user) return [];
  return store.analytics_events.filter((event) => event.user_id === user.id);
}

async function signIn(page: Page, email: string, consent: "grant" | "decline") {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  const banner = page.getByRole("region", { name: "Analytics consent" });
  await expect(banner).toBeVisible();
  await banner
    .getByRole("button", { name: consent === "grant" ? "Allow analytics" : "No thanks" })
    .click();
  await expect(banner).toBeHidden();

  await page.locator('input[type="email"]').fill(email);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

/** The key is for clients that cannot sign in, so a new account finds it behind a disclosure. */
async function openKeyPanel(page: Page) {
  await page.locator("summary").filter({ hasText: "API key for Cursor (Grok Build), Freebuff, Codex and raw requests" }).click();
  await expect(page.getByText("No active key yet.")).toBeVisible();
}

test("consent gates upgrade_click and can be changed from the footer", async ({ page }) => {
  const analyticsRequests: unknown[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/analytics/events")) {
      analyticsRequests.push(request.postDataJSON());
    }
  });

  await page.goto("/pricing", { waitUntil: "domcontentloaded" });
  const banner = page.getByRole("region", { name: "Analytics consent" });
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "No thanks" }).click();
  await expect(banner).toBeHidden();

  const cookieAfterDecline = await page.evaluate(() => document.cookie);
  expect(cookieAfterDecline).toContain("tact_analytics_consent=denied");

  await page.getByRole("button", { name: "Join Pro waitlist" }).click();
  await page.waitForTimeout(500);
  expect(analyticsRequests).toHaveLength(0);

  await page.getByRole("button", { name: "Cookie settings" }).click();
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "Allow analytics" }).click();
  await expect(banner).toBeHidden();
  expect(await page.evaluate(() => document.cookie)).toContain("tact_analytics_consent=granted");

  await page.getByRole("button", { name: "Join Pro waitlist" }).click();
  await expect.poll(() => analyticsRequests.length, { timeout: 10_000 }).toBeGreaterThan(0);
  expect(analyticsRequests[0]).toMatchObject({ name: "upgrade_click", properties: { plan: "pro" } });
});

test("a consent change reaches the account before an immediate navigation", async ({ page }) => {
  const email = `immediate-${Date.now()}@example.com`;
  await signIn(page, email, "decline");

  await page.getByRole("button", { name: "Cookie settings" }).click();
  const banner = page.getByRole("region", { name: "Analytics consent" });
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "Allow analytics" }).click();

  // Navigate immediately: the request needs keepalive to finish.
  await page.goto("/pricing", { waitUntil: "domcontentloaded" });

  await expect
    .poll(
      async () => (await readStore()).users.find((entry) => entry.email === email)?.analytics_consent,
      { timeout: 10_000 },
    )
    .toBe(true);
});

test("revoking consent stops server-side events from agent calls", async ({ page, request }) => {
  const email = `revoke-${Date.now()}@example.com`;
  await signIn(page, email, "grant");

  await openKeyPanel(page);
  await page.getByRole("button", { name: "Create API key" }).click();
  const key = (await page.locator("p.break-all").first().textContent())?.trim();
  expect(key).toMatch(/^tct_live_/);

  const first = await request.post("http://127.0.0.1:3101/api/v1/pick_fonts", {
    headers: { Authorization: `Bearer ${key}` },
    data: { vibe: `revocation ${Date.now()}`, industry: "developer tools", use_case: "landing", count: 1 },
  });
  expect(first.status()).toBe(200);
  await expect
    .poll(async () => (await eventsFor(email)).filter((event) => event.name === "first_api_call").length)
    .toBe(1);
  const before = (await eventsFor(email)).length;

  await page.getByRole("button", { name: "Cookie settings" }).click();
  const banner = page.getByRole("region", { name: "Analytics consent" });
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "No thanks" }).click();
  await expect(banner).toBeHidden();

  await expect
    .poll(async () => (await readStore()).users.find((entry) => entry.email === email)?.analytics_consent, {
      timeout: 10_000,
    })
    .toBe(false);

  const second = await request.post("http://127.0.0.1:3101/api/v1/pick_fonts", {
    headers: { Authorization: `Bearer ${key}` },
    data: { vibe: `revocation second ${Date.now()}`, industry: "developer tools", use_case: "landing", count: 1 },
  });
  expect(second.status()).toBe(200);
  await page.waitForTimeout(300);
  expect((await eventsFor(email)).length).toBe(before);
});

test("new account: empty states, key, first API call, upgrade click and upgrade success", async ({
  page,
  request,
}) => {
  const email = `e2e-${Date.now()}@example.com`;
  await signIn(page, email, "grant");

  await expect(page.locator("h1")).toHaveText("Dashboard");
  await openKeyPanel(page);
  await expect(page.getByText("No completed calls yet", { exact: true })).toBeVisible();
  await expect(page.getByText("No completed calls", { exact: true })).toBeVisible();

  await expect
    .poll(async () => (await eventsFor(email)).filter((event) => event.name === "signup").length)
    .toBe(1);

  const storeAfterSignup = await readStore();
  const user = storeAfterSignup.users.find((entry) => entry.email === email);
  expect(user?.analytics_consent).toBe(true);

  await page.getByRole("button", { name: "Create API key" }).click();
  const keyText = await page.locator("p.break-all").first().textContent();
  expect(keyText).toMatch(/^tct_live_[A-Za-z0-9_-]+$/);

  const api = await request.post("http://127.0.0.1:3101/api/v1/pick_fonts", {
    headers: { Authorization: `Bearer ${keyText!.trim()}` },
    data: { vibe: "technical, editorial", industry: "developer tools", use_case: "landing", count: 1 },
  });
  expect(api.status()).toBe(200);
  expect((await api.json()).ok).toBe(true);

  await expect
    .poll(async () => (await eventsFor(email)).filter((event) => event.name === "first_api_call").length)
    .toBe(1);

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByText(/1\s*\/\s*50/).first()).toBeVisible();

  const upgradeRequests: unknown[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/analytics/events")) upgradeRequests.push(request.postDataJSON());
  });
  await page.goto("/pricing", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Join Pro waitlist" }).click();
  await expect.poll(() => upgradeRequests.length, { timeout: 10_000 }).toBeGreaterThan(0);

  await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
  await Promise.all([
    page.waitForResponse((response) => response.url().includes("/api/dev/plan")),
    page.getByRole("button", { name: "pro", exact: true }).click(),
  ]);
  await expect.poll(async () => (await readStore()).users.find((entry) => entry.email === email)?.id).toBeTruthy();
  await page.evaluate(() => sessionStorage.setItem("tact_upgrade_pending", "1"));
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByText("Pro", { exact: true }).first()).toBeVisible();

  await expect
    .poll(async () => (await eventsFor(email)).filter((event) => event.name === "upgrade_success").length)
    .toBe(1);

  const events = await eventsFor(email);
  expect(events.map((event) => event.name).sort()).toEqual([
    "first_api_call",
    "signup",
    "upgrade_click",
    "upgrade_success",
  ]);
  expect(events.find((event) => event.name === "upgrade_success")?.dedupe_key).toContain(user!.id);
  expect(events.find((event) => event.name === "first_api_call")?.properties).toMatchObject({
    tool: "pick_fonts",
  });
  expect(events.find((event) => event.name === "upgrade_success")?.properties).toMatchObject({
    plan: "pro",
  });
});

test("declining consent records no signup and sends no browser events", async ({ page }) => {
  const email = `declined-${Date.now()}@example.com`;
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/analytics/events")) requests.push(request.url());
  });

  await signIn(page, email, "decline");
  await page.waitForTimeout(500);

  const store = await readStore();
  const user = store.users.find((entry) => entry.email === email);
  expect(user).toBeTruthy();
  expect(user?.analytics_consent ?? false).toBe(false);
  expect(store.analytics_events.filter((event) => event.user_id === user?.id)).toEqual([]);

  await openKeyPanel(page);
  await page.getByRole("button", { name: "Create API key" }).click();
  await expect(page.locator("p.break-all").first()).toContainText("tct_live_");
  await page.goto("/pricing", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Join Pro waitlist" }).click();
  await page.waitForTimeout(500);

  expect(requests).toEqual([]);
  const after = await readStore();
  expect(after.analytics_events.filter((event) => event.user_id === user?.id)).toEqual([]);
});
