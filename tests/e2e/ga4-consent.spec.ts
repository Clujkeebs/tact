import { expect, test } from "@playwright/test";

const id = process.env.NEXT_PUBLIC_TACT_GA4_MEASUREMENT_ID;
test.skip(!id, "Run in isolation with an explicit test tag ID");

test("GA4 tag requires fresh informed opt-in, sends one sanitized page view, and stops on revoke", async ({ page, context, baseURL }) => {
  let scripts = 0;
  let unexpectedGoogleRequests = 0;
  await context.route(/https:\/\/[^/]*(google|doubleclick)[^/]*\//, async (route) => {
    if (route.request().url().startsWith("https://www.googletagmanager.com/gtag/js?")) {
      scripts++;
      await route.fulfill({ body: "/* inert, local test only */", contentType: "application/javascript" });
    } else {
      unexpectedGoogleRequests++;
      await route.abort();
    }
  });
  await context.addCookies([{ url: baseURL!, name: "tact_analytics_consent", value: "granted" }]);
  await page.goto("/pricing?email=private%40example.test#token");
  await expect(page.getByRole("button", { name: "Allow analytics" })).toBeVisible();
  expect(scripts).toBe(0);
  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect.poll(() => scripts).toBe(1);

  const inspect = () => page.evaluate(() => {
    const layer = (window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? [];
    return Array.from(layer, (command) => Array.from(command));
  });
  await expect.poll(inspect).toEqual(expect.arrayContaining([
    ["consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" }],
    ["config", id, expect.objectContaining({ send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false })],
    ["event", "page_view", { send_to: id, page_location: "https://www.tactmcp.com/pricing", page_referrer: "", page_title: "" }],
  ]));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  expect((await inspect()).filter(([command]) => command === "event")).toHaveLength(1);
  await page.getByRole("button", { name: "Cookie settings" }).click();
  await page.getByRole("button", { name: "No thanks" }).click();
  await expect.poll(() => page.evaluate((measurementId) => Reflect.get(window, `ga-disable-${measurementId}`), id)).toBe(true);
  expect((await context.cookies()).some((item) => item.name === "tact_ga4_consent")).toBe(false);
  await page.reload();
  expect(scripts).toBe(1);
  expect(unexpectedGoogleRequests).toBe(0);
});

test("GPC prevents Google tag even if current consent cookies are present", async ({ page, context, baseURL }) => {
  let scripts = 0;
  await context.route(/https:\/\/[^/]*(google|doubleclick)[^/]*\//, async (route) => { scripts++; await route.abort(); });
  await context.addInitScript(() => Object.defineProperty(navigator, "globalPrivacyControl", { value: true }));
  await context.addCookies([
    { url: baseURL!, name: "tact_analytics_consent", value: "granted" },
    { url: baseURL!, name: "tact_ga4_consent", value: id! },
  ]);
  await page.goto("/");
  await expect.poll(() => page.evaluate((measurementId) => Reflect.get(window, `ga-disable-${measurementId}`), id)).toBe(true);
  expect(scripts).toBe(0);
});
