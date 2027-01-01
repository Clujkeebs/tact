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
  await page.getByLabel("Another app, or the steps for one above").selectOption("codex");
  await expect(page.getByLabel("Another app, or the steps for one above")).toHaveValue("codex");
});

test("setup links to the measured comparison and the benchmark copies the lean command through sign-in", async ({page, context, baseURL}) => {
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  await page.setViewportSize({width:390,height:844});
  await page.goto("/#install");
  await page.getByRole("link", {name: "Compare the full and lean tool lists"}).press("Enter");
  await expect(page).toHaveURL(/\/blog\/mcp-server-token-cost$/);
  await expect(page.getByRole("region", {name: /Serialized tools/})).toContainText("26,103");
  await page.getByRole("link", {name: "try a first task in Claude Code with the lean list"}).press("Enter");
  const path = "/go?client=claude-code&tools=lean";
  await expect(page).toHaveURL(baseURL + path);
  const panel = page.getByRole("region",{name:"Connect your app"});
  const command = "claude mcp add --transport http tact " + baseURL + "/mcp";
  async function checkCopy(lean: boolean) {
    await expect(panel.getByRole("combobox")).toHaveValue("claude-code");
    await expect(panel).toContainText(lean ? "Lean · 6 tools listed" : "Full tool list");
    await page.evaluate(() => navigator.clipboard.writeText(""));
    await panel.getByRole("button",{name:"Copy command"}).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(command + (lean ? "/lean" : ""));
  }
  await checkCopy(true);
  await panel.getByRole("link",{name:/Sign in to check/}).click();
  expect(new URL(page.url()).searchParams.get("next")).toBe(path);
  await page.locator('input[type=email]').fill(`lean-setup-${Date.now()}@example.invalid`);
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await expect(page).toHaveURL(baseURL + path);
  await checkCopy(true);
  await panel.getByRole("combobox").selectOption("codex");
  await expect(panel.locator("code").first()).toHaveText("codex mcp add tact --url " + baseURL + "/mcp");
  await panel.getByRole("combobox").selectOption("manual");
  await expect(panel.getByRole("button",{name:"Copy standalone task"})).toBeVisible();
  for (const suffix of ["", "&tools=lean&tools=full", "&tools=invalid"]) {
    await page.goto("/go?client=claude-code" + suffix);
    await checkCopy(false);
  }
});
