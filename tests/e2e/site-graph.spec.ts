import { expect, test } from "@playwright/test";
import { crawl } from "../helpers/crawl";
import { siteProblems } from "../helpers/site-graph";

/** Pages a visitor finds in the footer or header and nobody needs to be sent to from an article. */
export const FOOTER_ONLY = ["/terms", "/privacy", "/contact", "/security", "/changelog", "/about", "/agents"];

test("every page in the sitemap can be found, indexed and told apart", async ({ baseURL }) => {
  test.setTimeout(240_000);
  const { sitemap, pages } = await crawl(baseURL!);
  expect(sitemap.length).toBeGreaterThan(60);
  expect(siteProblems({ origin: baseURL!, sitemap, pages, footerOnly: FOOTER_ONLY })).toEqual([]);
});

test("a single design reference stays open to people and out of the index", async ({ page }) => {
  await page.goto("/references");
  const href = await page.locator('main a[href^="/references/"]').evaluateAll((links) => links.map((link) => link.getAttribute("href")!).find((path) => !/mobile-button-size|heading-size/.test(path))!);
  expect((await page.goto(href))?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex, follow/);
});
