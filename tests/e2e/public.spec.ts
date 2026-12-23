import { expect, test } from "@playwright/test";

const ORIGIN = "http://127.0.0.1:3101";

const ROUTES = [
  { path: "/agents", h1: /How does an agent use Tact/i },
  { path: "/demos", h1: /See Tact grade a page, then fix it/i },
  { path: "/", h1: /^Your AI stops making the same mistake twice\.$/ },
  { path: "/pricing", h1: /Pay for calls/i },
  { path: "/docs", h1: /The loop, then every tool/i },
  { path: "/blog", h1: /How to get better work from your coding agent/i },
  { path: "/prompts", h1: /Turn a rough request into a testable prompt/i },
  { path: "/blog/seo-aeo-geo-launch-checks", h1: /SEO, AEO and GEO checks/i },
  { path: "/blog/mcp-design-sequence", h1: /MCP call sequence/i },
  { path: "/blog/landing-page-section-order", h1: /Landing page section order/i },
  { path: "/blog/hero-copy-brief", h1: /hero copy brief/i },
  { path: "/font-pairing-generator", h1: /Font pairing generator/i },
  { path: "/color-palette-generator", h1: /accessible colour palette generator/i },
  { path: "/landing-page-audit", h1: /Landing page audit/i },
  { path: "/privacy", h1: /Privacy, cookies and analytics consent/i },
  { path: "/logo-coach", h1: /Your agent draws the logo/i },
  { path: "/login", h1: /Connect your agent to Tact/i },
];

test("every public page is 200 with unique title, description and canonical", async ({ page }) => {
  const titles = new Set<string>();
  const descriptions = new Set<string>();

  for (const route of ROUTES) {
    const response = await page.goto(route.path, { waitUntil: "domcontentloaded" });
    expect(response?.status(), route.path).toBe(200);
    await expect(page.locator("h1").first(), route.path).toBeVisible();
    await expect(page.locator("h1").first(), route.path).toHaveText(route.h1);

    const title = await page.title();
    expect(title.length, route.path).toBeGreaterThan(10);
    expect(titles.has(title), `duplicate title on ${route.path}: ${title}`).toBe(false);
    titles.add(title);

    const description = await page.locator('meta[name="description"]').getAttribute("content");
    expect(description, route.path).toBeTruthy();
    expect(descriptions.has(description!), `duplicate description on ${route.path}`).toBe(false);
    descriptions.add(description!);

    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(canonical, route.path).toBeTruthy();
    const parsed = new URL(canonical!);
    expect(parsed.origin, route.path).toBe(ORIGIN);
    expect(parsed.pathname, route.path).toBe(route.path);
  }

  expect(titles.size).toBe(ROUTES.length);
  expect(descriptions.size).toBe(ROUTES.length);
});

test("a prebuilt launch guide is readable without hydration", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.goto(ORIGIN + "/blog/seo-aeo-geo-launch-checks");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator('main [rel="author"]')).toBeVisible();
  await expect(page.locator('main a[href*="developers.google.com"]')).toBeVisible();
  await page.close();
});

test("blog posts and SEO pages expose a visible breadcrumb and a matching BreadcrumbList", async ({ page }) => {
  const cases = [
    {
      path: "/blog/mcp-design-sequence",
      labels: ["Home", "Blog", "The MCP call sequence that gives a coding agent taste"],
      count: 3,
    },
    { path: "/font-pairing-generator", labels: ["Home", "Font pairing generator"], count: 2 },
    { path: "/pricing", labels: ["Home", "Pricing"], count: 2 },
    { path: "/docs", labels: ["Home", "Documentation"], count: 2 },
  ];

  for (const entry of cases) {
    await page.goto(entry.path, { waitUntil: "domcontentloaded" });
    const nav = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(nav).toBeVisible();
    for (const label of entry.labels) {
      await expect(nav.getByText(label, { exact: true })).toBeVisible();
    }

    const schemas = await page.evaluate(() =>
      Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((script) =>
        JSON.parse(script.textContent ?? "{}"),
      ),
    );
    const breadcrumb = schemas.find((schema) => schema["@type"] === "BreadcrumbList");
    expect(breadcrumb, entry.path).toBeTruthy();
    expect(breadcrumb.itemListElement).toHaveLength(entry.count);
    expect(breadcrumb.itemListElement.map((item: { position: number }) => item.position)).toEqual(
      Array.from({ length: entry.count }, (_, index) => index + 1),
    );
    for (const item of breadcrumb.itemListElement) {
      expect(item.item.startsWith(ORIGIN)).toBe(true);
    }
  }
});

test("blog posts link into SEO pages and the SEO pages link back", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  // The bar's lists open on a press, so wait until the page is interactive.
  await expect(page.getByLabel("Analytics consent")).toBeVisible();
  await page.waitForLoadState("networkidle");
  // Blog sits in the Docs list of the grouped bar: open the list, then follow the link.
  const main = page.getByRole("navigation", { name: "Main" });
  await main.getByRole("button", { name: "Docs", exact: true }).click();
  await main.getByRole("link", { name: "Blog", exact: true }).click();
  await expect(page).toHaveURL(/\/blog$/);

  await page.getByRole("link", { name: /MCP call sequence/i }).first().click();
  await expect(page).toHaveURL(/\/blog\/mcp-design-sequence$/);
  await page.getByRole("complementary").getByRole("link", { name: "Font pairing generator" }).click();
  await expect(page).toHaveURL(/\/font-pairing-generator$/);
  await expect(page.locator("h1")).toHaveText(/Font pairing generator for pages your agent ships/i);

  await page.getByRole("link", { name: /MCP call sequence/i }).first().click();
  await expect(page).toHaveURL(/\/blog\/mcp-design-sequence$/);
});

test("the small-screen menu opens, links to a page and closes after navigation", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Analytics consent")).toBeVisible();
  await page.waitForLoadState("networkidle");

  const menu = page.getByRole("button", { name: "Menu", exact: true });
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("header").getByRole("link", { name: "Pricing", exact: true })).toBeHidden();

  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  const pricing = page.locator("header").getByRole("link", { name: "Pricing", exact: true });
  await expect(pricing).toBeVisible();

  await pricing.click();
  await expect(page).toHaveURL(/\/pricing$/);
  await expect(menu).toHaveAttribute("aria-expanded", "false");
});

test("sitemap and robots expose the public surface", async ({ request }) => {
  const sitemap = await request.get(`${ORIGIN}/sitemap.xml`);
  expect(sitemap.status()).toBe(200);
  const files = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  expect(files).toEqual(["pages", "guides", "blog", "references"].map((kind) => `${ORIGIN}/sitemap-${kind}.xml`));
  const xml = (await Promise.all(files.map(async (file) => (await request.get(file)).text()))).join("");
  for (const path of [
    "/pricing",
    "/docs",
    "/blog",
    "/blog/mcp-design-sequence",
    "/font-pairing-generator",
    "/color-palette-generator",
    "/landing-page-audit",
    "/privacy",
  ]) {
    expect(xml).toContain(`<loc>${ORIGIN}${path}</loc>`);
  }
  expect(xml).not.toContain(ORIGIN + "/templates");
  expect(xml).toContain(`<loc>${ORIGIN}/references</loc>`);
  // Single-site notes stay open to people and out of search until one is edited to stand alone.
  expect(xml).not.toContain(ORIGIN + "/references/apple");
  expect(await (await request.get(`${ORIGIN}/references/apple`)).text()).toContain('<meta name="robots" content="noindex, follow"/>');
  for (const path of ["/dashboard", "/login", "/status"]) {
    expect(xml).not.toMatch(new RegExp(`<loc>${ORIGIN}${path}(/[^<]*)?</loc>`));
  }

  const robots = await request.get(`${ORIGIN}/robots.txt`);
  expect(robots.status()).toBe(200);
  const txt = await robots.text();
  expect(txt).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
  expect(txt).toContain("Disallow: /dashboard");
});

test("global security headers cover the app and authenticated pages", async ({ request }) => {
  for (const path of ["/", "/login", "/dashboard"]) {
    const response = await request.get(`${ORIGIN}${path}`, { maxRedirects: 0 });
    const headers = response.headers();
    expect(headers["x-frame-options"], path).toBe("DENY");
    expect(headers["content-security-policy"], path).toContain("frame-ancestors 'none'");
    expect(headers["strict-transport-security"], path).toContain("max-age=63072000");
    expect(headers["permissions-policy"], path).toContain("camera=()");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
  }
});

test("signed-out or forged dashboard requests get a real 307", async ({ request }) => {
  const response = await request.get(`${ORIGIN}/dashboard`, { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers()["location"]).toContain("/login?next=%2Fdashboard");

  const forged = await request.get(`${ORIGIN}/dashboard`, {
    maxRedirects: 0,
    headers: { cookie: "tact_session=forged.value" },
  });
  expect(forged.status()).toBe(307);
  expect(forged.headers()["location"]).toContain("/login?next=%2Fdashboard");
});

test("status page renders the live health contract and setup gaps", async ({ page }) => {
  const response = await page.goto("/status", { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(200);
  await expect(page.locator("h1")).toHaveText(/Is Tact working right now/i);
  await expect(page.getByText("Needs configuration", { exact: true })).toBeVisible();
  await expect(page.getByText(/ALLOW_DEV_AUTH is enabled in production/i)).toBeVisible();
  await expect(page.getByText("Production database", { exact: true })).toBeVisible();
  await expect(page.getByText("Hosting and domain", { exact: true })).toBeVisible();
  await expect(page.getByText("Manual", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "/api/health" })).toHaveAttribute("href", "/api/health");
});

test("status page retries after an unusable health payload", async ({ page }) => {
  await page.route("**/api/health", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "null" }),
  );
  const response = await page.goto("/status", { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(200);
  await expect(page.getByText("The health endpoint returned an unexpected payload.")).toBeVisible();

  await page.unroute("**/api/health");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Needs configuration", { exact: true })).toBeVisible();
  await expect(page.getByText("Production database", { exact: true })).toBeVisible();
});

test("status page has a no-JavaScript path to the health JSON", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  const response = await page.goto("/status", { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(200);
  await expect(page.getByText(/JavaScript is off/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Read the health JSON" })).toHaveAttribute("href", "/api/health");
  await context.close();
});

test("unknown routes render the designed 404", async ({ page }) => {
  const response = await page.goto("/this-page-does-not-exist", { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(404);
  await expect(page.getByText("404", { exact: true })).toBeVisible();
  await expect(page.locator("h1")).toHaveText(/never made it to production/i);
  await expect(page.getByRole("link", { name: "Back home" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Read the docs" })).toBeVisible();
});

test("an unknown template slug is a 404, not the listing", async ({ page }) => {
  const response = await page.goto("/templates/nope--nope--bold", { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(404);
  await expect(page.getByText("404", { exact: true })).toBeVisible();
  await expect(page.locator("h1")).toHaveText(/never made it to production/i);
});

test("key pages have no horizontal overflow at 375px and 1440px", async ({ page }) => {
  const paths = ["/", "/pricing", "/docs", "/blog", "/blog/mcp-design-sequence", "/font-pairing-generator", "/privacy", "/status"];
  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    for (const path of paths) {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("load");
      await page.evaluate(() => document.fonts.ready);
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflow.scrollWidth, `${path} at ${width}px`).toBeLessThanOrEqual(overflow.innerWidth + 1);
    }
  }
});

test("forms handled in JavaScript cannot submit before hydration or put an email in the URL", async ({ page, request }) => {
  const html = await (await request.get("/login")).text();
  // Server HTML: the form posts (never a GET with the email in the query) and its button waits for hydration.
  expect(html).toMatch(/<form[^>]*method="post"/);
  expect(html).toMatch(/<button type="submit" disabled=""/);
  await page.goto("/login");
  await expect(page.locator("main form button[type=submit]").first()).toBeEnabled();
});

test("the install tabs have a Freebuff tab with its config path and rules line", async ({ page }) => {
  await page.goto("/docs");
  await page.getByRole("tab", { name: "Freebuff" }).first().click();
  const panel = page.getByRole("tabpanel").first();
  await expect(panel).toContainText("~/.agents/mcp.json");
  await expect(panel).toContainText('"type": "http"');
  await expect(panel).toContainText("tact__start");
});

test("turns a rough request into a checked prompt locally on mobile", async ({ page, context }) => {
  await context.addCookies([{ name: "tact_analytics_consent", value: "denied", url: ORIGIN }]);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/prompts");
  const sent: string[] = [];
  page.on("request", r => { if ((r.url() + r.postData()).includes("LOCAL_ONLY")) sent.push(r.url()); });
  const optimizer = page.locator("#optimizer");
  await optimizer.getByLabel("Your request").fill("Checkout fails if I tap twice. Keep LOCAL_ONLY unchanged.");
  await expect(optimizer).toContainText("one order per cart");
  await optimizer.getByText("Constraints kept").click();
  await expect(optimizer.locator("li")).toHaveText("Keep LOCAL_ONLY unchanged.");
  await optimizer.getByLabel("Prompt detail").selectOption("review");
  await expect(optimizer).toContainText("counterexample");
  await optimizer.getByRole("button", { name: "Draft for X" }).click();
  await expect(optimizer).toContainText("unpublished and unscheduled");
  await optimizer.getByRole("button", { name: "Clear" }).click();
  await expect(optimizer.getByRole("button", { name: "Copy prompt" })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(sent).toEqual([]);
});

test("homepage preview carries an edited request into the optimizer privately and only once", async ({ page, context }) => {
  await context.addCookies([{ name: "tact_analytics_consent", value: "denied", url: ORIGIN }]);
  const sent: string[] = [];
  page.on("request", r => { if ((r.url() + r.postData()).includes("HOME_ONLY")) sent.push(r.url()); });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByText("A rambling message, read into a job list").click();
  const preview = page.getByRole("group", { name: "Try the prompt optimizer" });
  await preview.getByRole("button", { name: "Quick question" }).click();
  await expect(preview).toContainText("deciding tradeoff");
  const input = "Fix the double tap checkout bug. Keep HOME_ONLY unchanged.";
  await preview.getByLabel("Your words").fill(input);
  await expect(preview).toContainText("one order per cart");
  await page.getByRole("link", { name: "Try the optimizer" }).click();
  await expect(page.getByLabel("Your request")).toHaveValue(input);
  expect(page.url()).not.toContain("HOME_ONLY");
  await page.reload();
  await expect(page.getByLabel("Your request")).not.toHaveValue(input);
  expect(sent).toEqual([]);
});

test("a missed requirement leads to a specific follow-up and a measured revision on mobile", async ({ page, context }) => {
  await context.addCookies([{ name: "tact_analytics_consent", value: "denied", url: ORIGIN }]);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/prompts", { waitUntil: "networkidle" });
  const sent: string[] = [];
  page.on("request", r => { if ((r.url() + r.postData()).includes("DRAFT_ONLY")) sent.push(r.url()); });
  const view = page.locator("#optimizer");
  await view.getByRole("button", { name: "Check a reply" }).click();
  await view.getByRole("button", { name: "Try a sample answer" }).click();
  await expect(view).toContainText("1 of 4 format checks passed");
  await view.getByRole("button", { name: "Copy follow-up" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("No hashtags");
  await view.getByRole("button", { name: "Check a revision" }).click();
  const answer = view.getByLabel("Agent’s answer");
  await answer.fill("- Try Tact now\n- Check your work\n- Copy the result DRAFT_ONLY");
  await expect(view).toContainText("4 of 4 format checks passed");
  await expect(view).toContainText("Previous answer passed 1");
  await expect(view.getByRole("button", { name: "Copy follow-up" })).toHaveCount(0);
  await view.getByLabel("Your request").fill("Write exactly 2 bullets.");
  await expect(answer).toHaveValue(/DRAFT_ONLY/);
  await expect(view).toContainText("0 of 1 format checks passed");
  await expect(view).not.toContainText("Previous answer");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(sent).toEqual([]);
});

test("dictation replaces the example, keeps speech corrections editable and handles denial", async ({ page, request, context }) => {
  await context.addCookies([{ name: "tact_analytics_consent", value: "denied", url: ORIGIN }]);
  // Only the pages with a Speak button may ask for their own microphone: every other page stays blocked.
  for (const path of ["/", "/prompts", "/go", "/redesign", "/login", "/pricing"]) {
    const response = await request.get(path);
    expect(response.headers()["permissions-policy"]).toContain(
      ["/", "/prompts", "/go", "/redesign"].includes(path) ? "microphone=(self)" : "microphone=()"
    );
  }
  await page.addInitScript(() => {
    let starts = 0;
    class FakeSpeech {
      onresult?: (event: unknown) => void;
      onend?: () => void;
      onerror?: (event: unknown) => void;
      start() {
        if (starts++) return this.onerror?.({ error: "not-allowed" });
        const item = { 0: { transcript: "Um, write five, actually three bullet points." }, isFinal: true };
        this.onresult?.({ resultIndex: 0, results: [item] });
        this.onresult?.({ resultIndex: 0, results: [item] });
      }
      stop() { this.onend?.(); }
    }
    Object.defineProperty(window, "SpeechRecognition", { value: FakeSpeech });
  });
  await page.goto("/prompts");
  const view = page.locator("#optimizer");
  await view.getByRole("button", { name: "Speak" }).click();
  await expect(view.getByLabel("Your request")).toHaveValue("Um, write five, actually three bullet points.");
  await expect(view).toContainText("write three bullet points.");
  await view.getByRole("button", { name: "Stop listening" }).click();
  await view.getByRole("button", { name: "Speak" }).click();
  await expect(view.getByRole("alert")).toContainText("Microphone access is blocked");
  await view.getByLabel("Your request").fill("What is DNS?");
  await expect(view).toContainText("Question prompt");
});

test("keyboard visitors can explore a sample before opening an account at phone and tablet widths", async ({ page, context }) => {
  await context.addCookies([{ name: "tact_analytics_consent", value: "denied", url: ORIGIN }]);
  for (const width of [375, 768]) {
    await page.setViewportSize({ width, height: 1024 });
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("link", { name: "See what your agent gets back", exact: true }).press("Enter");
    await expect(page.locator("#try-tact")).toBeFocused();
    await page.keyboard.press("Tab");
    const tabs = page.getByRole("tablist", { name: "Sample requests" }).getByRole("tab");
    await expect(tabs.first()).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await page.getByRole("link", { name: "Create free account" }).first().press("Enter");
    await expect(page.getByRole("heading", { name: "Connect your agent to Tact" })).toBeVisible();
    await expect(page.getByLabel("Email", { exact: true })).toHaveValue("");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});

test("Twitterbot sees a single canonical and fetchable card without hydration", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, userAgent: "Twitterbot/1.0" });
  for (const [path, card] of [
    ["/", "home"],
    ["/docs", "home"],
    ["/prompts", "prompts"],
    ["/blog/resume-ai-coding-task-after-compaction", "article"],
  ]) {
    const target = ORIGIN + path;
    await page.goto(target + "?utm_source=x&utm_medium=organic&utm_campaign=launch");
    const canonical = page.locator('link[rel="canonical"]');
    await expect(canonical).toHaveCount(1);
    expect(new URL((await canonical.getAttribute("href"))!).href).toBe(target);
    const url = ORIGIN + "/share-" + card + "-v2.png";
    for (const selector of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
      await expect(page.locator(selector)).toHaveCount(1);
      await expect(page.locator(selector)).toHaveAttribute("content", url);
    }
    await expect(page.locator('meta[name="twitter:image:alt"]')).toHaveAttribute("content", /sample|failure/i);
    const png = await page.request.get(url);
    expect(png.status()).toBe(200);
    expect(png.headers()["content-type"]).toContain("image/png");
    const data = await png.body();
    expect([data.readUInt32BE(16), data.readUInt32BE(20)]).toEqual([1200, 630]);
  }
  await page.close();
});

test("Contribute explains disclosure and opens only the chosen blank issue form", async ({ page }) => {
  const outbound: { url: string; method: string; referrer?: string }[] = [];
  // Stop before GitHub. No real account, issue or third-party request.
  await page.route("https://github.com/Clujkeebs/tact/issues/**", async route => {
    const request = route.request();
    outbound.push({ url: request.url(), method: request.method(), referrer: request.headers().referer });
    await route.fulfill({ status: 204 });
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.getByRole("button", { name: "No thanks" }).click();
  await page.getByRole("contentinfo").getByRole("link", { name: "Contribute" }).click();
  await expect(page).toHaveURL(/\/docs#contribute$/);
  const section = page.getByRole("region", { name: "Help improve Tact" });
  await expect(section).toContainText("GitHub issues are public");
  await expect(section).toContainText("Review your draft");
  await expect(section).toContainText("FSL-1.1-ALv2");
  await expect(section.locator("form, input, textarea")).toHaveCount(0);
  expect(outbound).toHaveLength(0);
  for (const [index, [width, height, slug]] of ([[375, 812, "workflow"], [820, 1180, "bug"]] as const).entries()) {
    await page.setViewportSize({ width, height });
    const link = section.getByRole("link", { name: "Open " + slug + " form on GitHub" });
    await expect(link).toBeVisible();
    expect(await link.evaluate(el => el.getBoundingClientRect().height >= 44 && el.getBoundingClientRect().right <= innerWidth)).toBe(true);
    expect(await section.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await link.click();
    await expect.poll(() => outbound.length).toBe(index + 1);
    expect(outbound[index]).toEqual({ method: "GET", referrer: undefined,
      url: "https://github.com/Clujkeebs/tact/issues/new?template=" + slug + ".yml" });
  }
});

test("entry links work without JavaScript and demos wait for a deliberate call", async ({ page, browser }) => {
  const reader = await browser.newPage({ javaScriptEnabled: false });
  await reader.goto(ORIGIN + "/agents");
  await expect(reader.locator("main")).toContainText("tools/list");
  await expect(reader.getByRole("link", { name: "Full reference" })).toHaveAttribute("href", "/llms-full.txt");
  await reader.close();
  let calls = 0;
  page.on("request", request => { if (request.url().includes("/api/demo/")) calls++; });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/#demo");
  await page.getByRole("button", { name: "No thanks" }).click();
  await page.getByRole("link", { name: "Open tool demos" }).click();
  await expect(page.getByText("Nothing sent yet.")).toBeVisible();
  expect(calls).toBe(0);
  await page.route("**/api/demo/audit_page", route => route.fulfill({ status: 429, json: { error: { message: "Sample limit reached" } } }));
  // The audit opens on a saved grade. A visitor's own page is sent only when they ask.
  await page.getByLabel("Page address").fill("example.com");
  await page.getByRole("button", { name: "Grade my page" }).click();
  await expect(page.getByText("Sample limit reached")).toBeVisible();
  await page.getByRole("tab", { name: "Colour" }).click();
  // The saved result already answers the example, so a press spends no call on it. A changed field does.
  await page.getByRole("button", { name: "Run colour" }).click();
  await expect(page.getByText("No call was used.")).toBeVisible();
  expect(calls).toBe(1);
  await page.getByLabel("Brand", { exact: true }).fill("Harbour");
  await page.getByRole("button", { name: "Run colour" }).click();
  await expect(page.getByText(/result ready below/i)).toBeVisible();
  expect(calls).toBe(2);
  // The audit keeps its place behind the open tab, so its message is off screen and not gone.
  await expect(page.getByText("Sample limit reached")).toBeHidden();
  for (const width of [375, 820, 1280]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const path of ["/demos", "/agents"]) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), path + width).toBe(true);
    }
  }
});

test("a phone opens on the one-button install, a computer on the terminal line, and a pick is kept", async ({ browser }) => {
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await phone.newPage();
  await page.goto("/");
  const install = page.locator("#install");
  await expect(install.getByRole("tab", { name: "Claude app" })).toHaveAttribute("aria-selected", "true");
  await expect(install.getByRole("link", { name: "Add to Claude" })).toBeVisible();
  await install.getByRole("tab", { name: "Codex" }).click();
  await expect(install.getByRole("tab", { name: "Codex" })).toHaveAttribute("aria-selected", "true");
  await phone.close();

  const desk = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const wide = await desk.newPage();
  await wide.goto("/");
  await expect(wide.locator("#install").getByRole("tab", { name: "Claude Code" })).toHaveAttribute("aria-selected", "true");
  await desk.close();
});

test("a phone's home screen gets the Tact icon", async ({ page, request }) => {
  await page.goto("/");
  const named = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  for (const path of [named!, "/apple-touch-icon.png", "/apple-touch-icon-precomposed.png"]) {
    const icon = await request.get(path);
    expect(icon.status(), path).toBe(200);
    expect(icon.headers()["content-type"], path).toBe("image/png");
  }
});
