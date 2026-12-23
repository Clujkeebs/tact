import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = [
  "/",
  "/prompts",
  "/go",
  "/pricing",
  "/docs",
  "/blog",
  "/blog/mcp-design-sequence",
  "/blog/landing-page-section-order",
  "/blog/hero-copy-brief",
  "/blog/claude-code-auto-memory-benchmark",
  "/blog/share-claude-md-agents-md-cursor-rules",
  "/claude-md-checker",
  "/design-skills",
  "/references/mobile-button-size",
  "/references/heading-size-desktop-vs-mobile",
  "/font-pairing-generator",
  "/color-palette-generator",
  "/landing-page-audit",
  "/privacy",
  "/status",
  "/login",
  "/this-page-does-not-exist",
];

for (const path of PAGES) {
  test(`axe: ${path}`, async ({ page }) => {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("load");
    await page.evaluate(() => document.fonts.ready);
    if (path === "/login" || path === "/pricing") {
      // The submit button is faded until the form is ready, then fades in. Measure the state people use.
      const submit = page.locator('button[type="submit"]');
      await expect(submit).toBeEnabled();
      await submit.evaluate((button) => Promise.all(button.getAnimations().map((animation) => animation.finished)));
    }

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();

    expect(
      results.violations.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        nodes: violation.nodes.map((node) => node.target.join(" ")),
      })),
    ).toEqual([]);
  });
}
