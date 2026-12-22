import { expect, test, type Page } from "@playwright/test";
import { buildDesignFixtures, type DesignFixture, type FixtureKey } from "./design-render";

let fixtures: Map<FixtureKey, DesignFixture>;

test.beforeAll(async () => {
  fixtures = await buildDesignFixtures();
});

test.use({ viewport: { width: 1280, height: 720 } });

async function render(page: Page, key: FixtureKey): Promise<DesignFixture> {
  const fixture = fixtures.get(key)!;
  await page.setContent(fixture.html, { waitUntil: "load" });
  await assertRegions(page, fixture);
  await assertTheme(page, fixture);
  return fixture;
}

async function assertRegions(page: Page, fixture: DesignFixture) {
  const sectionsByOrder = new Map(fixture.design.sections.map((section) => [section.order, section]));
  const mapped = new Map<number, string>();
  for (const region of fixture.design.page.regions) {
    for (const order of region.section_orders) {
      expect(mapped.has(order), `section ${order} appears in more than one region`).toBe(false);
      mapped.set(order, region.id);
      const section = sectionsByOrder.get(order);
      expect(section, `region ${region.id} references unknown section ${order}`).toBeDefined();
      if (!section) continue;
      expect(region.id).toBe(section.region);
      const locator = page.locator(`[data-order="${order}"]`);
      await expect(locator).toHaveCount(1);
      await expect(locator).toHaveAttribute("data-region", section.region);
    }
  }
  for (const section of fixture.design.sections) {
    expect(mapped.has(section.order), `section ${section.order} is missing from page.regions`).toBe(true);
  }
}

async function assertTheme(page: Page, fixture: DesignFixture) {
  const expectedFamily = fixture.design.tokens.typography.heading.family.toLowerCase();
  const families = await page
    .locator("[data-content] h1, [data-content] h2, [data-content] h3")
    .evaluateAll((elements) => elements.map((element) => getComputedStyle(element).fontFamily));
  expect(families.some((family) => family.toLowerCase().includes(expectedFamily))).toBe(true);

  const background = await page.locator("#page").evaluate((element) =>
    getComputedStyle(element).getPropertyValue("--color-background").trim(),
  );
  expect(background.toLowerCase()).toBe(fixture.design.tokens.colors.background.toLowerCase());
}

async function gridColumnCount(page: Page): Promise<number> {
  return page.locator("#page").evaluate((element) => {
    const columns = getComputedStyle(element).gridTemplateColumns.trim();
    return columns ? columns.split(/\s+/).length : 0;
  });
}

async function box(page: Page, id: string) {
  const locator = page.locator(`[data-id="${id}"]`);
  await expect(locator).toBeVisible();
  const result = await locator.boundingBox();
  expect(result, `missing box for ${id}`).not.toBeNull();
  return result!;
}

async function innerBox(page: Page, id: string, selector: string) {
  const locator = page.locator(`[data-id="${id}"] ${selector}`);
  const result = await locator.boundingBox();
  expect(result, `missing ${selector} in ${id}`).not.toBeNull();
  return result!;
}

test("docs render as header + sidebar + prose + TOC columns", async ({ page }) => {
  const fixture = await render(page, "docs");
  expect(fixture.design.page.layout).toBe("docs");

  const topBar = await box(page, "top-bar");
  const leftNav = await box(page, "left-nav");
  const content = await box(page, "content");
  const toc = await box(page, "on-this-page");
  const contentContainer = await innerBox(page, "content", "[data-container]");
  const contentGrid = await innerBox(page, "content", "[data-content]");

  expect(await gridColumnCount(page)).toBe(3);
  expect(topBar.width).toBeGreaterThan(1270);
  expect(leftNav.x).toBeLessThan(4);
  expect(leftNav.width).toBeGreaterThan(250);
  expect(leftNav.width).toBeLessThan(262);
  expect(content.x).toBeGreaterThan(leftNav.x + leftNav.width - 2);
  expect(toc.x).toBeGreaterThan(content.x + content.width - 2);
  expect(toc.x + toc.width).toBeLessThanOrEqual(1281);
  expect(contentGrid.width).toBeLessThanOrEqual(681);
  expect(contentGrid.width).toBeLessThan(contentContainer.width - 20);
  expect(Math.abs(leftNav.y - content.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(toc.y - content.y)).toBeLessThanOrEqual(1);

  await page.evaluate(() => window.scrollTo(0, 700));
  await page.waitForTimeout(100);
  const scrolledContent = await box(page, "content");
  const stickyNav = await box(page, "left-nav");
  const stickyToc = await box(page, "on-this-page");
  expect(scrolledContent.y).toBeLessThan(0);
  for (const sticky of [stickyNav, stickyToc]) {
    expect(sticky.y).toBeGreaterThanOrEqual(23);
    expect(sticky.y).toBeLessThanOrEqual(25);
  }
});

test("dashboard sidebar occupies column one and the rows the contract claims", async ({ page }) => {
  const fixture = await render(page, "dashboard");
  expect(fixture.design.page.layout).toBe("dashboard");

  const sidebar = await box(page, "sidebar");
  const topBar = await box(page, "top-bar");
  const kpi = await box(page, "kpi-row");
  const chart = await box(page, "primary-chart");

  expect(await gridColumnCount(page)).toBe(2);
  expect(sidebar.x).toBeLessThan(4);
  expect(sidebar.width).toBeGreaterThan(250);
  expect(sidebar.width).toBeLessThan(262);
  expect(topBar.x).toBeGreaterThan(sidebar.x + sidebar.width - 2);
  expect(kpi.x).toBeGreaterThan(sidebar.x + sidebar.width - 2);
  expect(chart.x).toBeGreaterThan(sidebar.x + sidebar.width - 2);
  expect(Math.abs(sidebar.y - topBar.y)).toBeLessThanOrEqual(1);
  expect(sidebar.height).toBeGreaterThan(topBar.height + 20);
  // The sidebar runs down the whole page, not only beside the first row.
  expect(sidebar.y + sidebar.height).toBeGreaterThanOrEqual(chart.y + chart.height - 1);
});

test("checkout payment and summary occupy separate columns and the summary stays sticky", async ({ page }) => {
  const fixture = await render(page, "checkout");
  expect(fixture.design.page.layout).toBe("checkout");

  const header = await box(page, "minimal-header");
  const payment = await box(page, "contact-payment");
  const summary = await box(page, "order-summary");
  const pay = await box(page, "pay-button-guarantee");

  expect(await gridColumnCount(page)).toBe(2);
  expect(header.width).toBeGreaterThan(1270);
  expect(payment.x).toBeLessThan(4);
  expect(summary.x).toBeGreaterThan(payment.x + payment.width - 2);
  expect(summary.width).toBeGreaterThan(370);
  expect(pay.x).toBeLessThan(4);
  expect(pay.y).toBeGreaterThan(payment.y);

  const form = page.locator('[data-id="contact-payment"] form');
  await expect(form).toBeVisible();
  await expect(form.getByLabel("Email")).toBeVisible();
  await expect(form.getByRole("button", { name: "Join the waitlist" })).toBeVisible();
  const input = page.locator('[data-id="contact-payment"] input');
  expect((await input.boundingBox())!.width).toBeGreaterThan(100);

  await page.evaluate(() => window.scrollTo(0, 700));
  await page.waitForTimeout(100);
  const sticky = await box(page, "order-summary");
  const scrolledPayment = await box(page, "contact-payment");
  expect(scrolledPayment.y).toBeLessThan(0);
  expect(sticky.y).toBeGreaterThanOrEqual(23);
  expect(sticky.y).toBeLessThanOrEqual(25);
});

test("PDP gallery and buy box sit side by side", async ({ page }) => {
  const fixture = await render(page, "pdp");
  expect(fixture.design.page.layout).toBe("pdp");

  const breadcrumb = await box(page, "breadcrumb");
  const gallery = await box(page, "gallery");
  const buyBox = await box(page, "buy-box");

  expect(await gridColumnCount(page)).toBe(2);
  expect(breadcrumb.width).toBeGreaterThan(1270);
  expect(gallery.x).toBeLessThan(4);
  expect(buyBox.x).toBeGreaterThan(gallery.x + gallery.width - 2);
  expect(gallery.width).toBeGreaterThan(600);
  expect(buyBox.width).toBeGreaterThan(600);
  expect(Math.abs(gallery.y - buyBox.y)).toBeLessThanOrEqual(2);
});

test("the single-column page stacks every section", async ({ page }) => {
  const fixture = await render(page, "saas");
  expect(fixture.design.page.layout).toBe("single_column");

  expect(await gridColumnCount(page)).toBe(1);
  const sections = page.locator("section");
  const count = await sections.count();
  expect(count).toBeGreaterThan(5);
  let previousBottom = Number.NEGATIVE_INFINITY;
  for (let index = 0; index < count; index += 1) {
    const bounds = await sections.nth(index).boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeLessThan(2);
    expect(bounds!.width).toBeGreaterThan(1270);
    expect(bounds!.y).toBeGreaterThanOrEqual(previousBottom - 1);
    previousBottom = bounds!.y + bounds!.height;
  }

  const nav = await box(page, "nav");
  const hero = await box(page, "hero");
  expect(hero.y).toBeGreaterThanOrEqual(nav.y + nav.height - 1);
});

test("an unknown page type still renders as a single-column fallback", async ({ page }) => {
  const fixture = await render(page, "fallback");
  expect(fixture.design.layout.confidence).toBe("none");
  expect(fixture.design.page.layout).toBe("single_column");
  expect(await gridColumnCount(page)).toBe(1);

  const sections = page.locator("section");
  const count = await sections.count();
  expect(count).toBeGreaterThan(5);
  let previousBottom = Number.NEGATIVE_INFINITY;
  for (let index = 0; index < count; index += 1) {
    const bounds = await sections.nth(index).boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeLessThan(2);
    expect(bounds!.width).toBeGreaterThan(1270);
    expect(bounds!.y).toBeGreaterThanOrEqual(previousBottom - 1);
    previousBottom = bounds!.y + bounds!.height;
  }
  expect(fixture.design.notes.join(" ")).toContain("quantum basket weaving");
});
