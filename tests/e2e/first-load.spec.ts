import { expect, test } from "@playwright/test";

test("the first task works by keyboard and the closed design demo defers its artwork", async ({page}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const art: string[] = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/demo-art/") || path === "/photos/furniture-sm.webp") art.push(path);
  });
  const home = await page.goto("/", { waitUntil: "networkidle" });
  const markup = await home!.text();
  expect(markup).toContain("/demo-art/og.svg");
  expect(art).toEqual([]);
  const demo = page.locator("details").filter({ hasText: "A page designed from one brief" });
  await demo.locator("summary").press("Enter");
  const ads = demo.locator('img[src^="/demo-art/"]');
  await expect(ads).toHaveCount(4);
  await ads.last().scrollIntoViewIfNeeded();
  await demo.locator("img").evaluateAll(images => Promise.all(images.map(image => (image as HTMLImageElement).decode())));
  expect(new Set(art).size).toBe(5);
  await page.getByRole("link", { name: "Try a first task", exact: true }).press("Enter");
  await expect(page).toHaveURL(/\/go$/);
  await page.getByLabel("Set up your app").selectOption("codex");
  await expect(page.getByLabel("Set up your app")).toHaveValue("codex");
});

test("setup links to the measured comparison and the benchmark opens the chosen client", async ({page}) => {
  await page.goto("/#install");
  await page.getByRole("link", {name: "Compare the full and lean tool lists"}).press("Enter");
  await expect(page).toHaveURL(/\/blog\/mcp-server-token-cost$/);
  await expect(page.getByRole("region", {name: /Serialized tools/})).toContainText("26,103");
  await page.getByRole("link", {name: "try a first task in Claude Code"}).press("Enter");
  await expect(page.getByLabel("Set up your app")).toHaveValue("claude-code");
});
