import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("design comparison keeps edits local and exports the chosen direction and sources", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "tact_analytics_consent", value: "denied", url: baseURL! }]);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const sent: string[] = [];
  page.on("request", request => {
    if ((request.url() + request.postData()).includes("ONLY_LOCAL") ||
      /(?:refero\.design|reactbits\.dev|scrolltide\.co|landingfolio\.com|navbar\.gallery|cta\.gallery)/.test(request.url())) sent.push(request.url());
  });
  await page.goto("/redesign", { waitUntil: "networkidle" });
  const view = page.locator("#directions");
  await expect(view.getByRole("button", { name: /^Choose / })).toHaveCount(3);
  await expect(view.getByText("Download DESIGN.md", { exact: false })).toHaveCount(0);
  await view.getByLabel("Headline", { exact: true }).fill("Find your rhythm");
  await expect(view.getByText("Find your rhythm", { exact: true })).toHaveCount(3);
  await view.getByLabel("Project notes", { exact: false }).fill("Keep the ONLY_LOCAL logo");
  await view.getByText("Reference library", { exact: false }).click();
  await expect(view.getByRole("checkbox")).toHaveCount(6);
  await view.getByRole("checkbox", { name: "Scroll & 3D" }).uncheck();
  await view.getByRole("button", { name: "Copy three-option prompt" }).click();
  const read = () => page.evaluate(() => navigator.clipboard.readText());
  await expect.poll(read).toContain("wait for the user");
  expect(await read()).not.toContain("scrolltide");
  await view.getByRole("button", { name: "Choose Index" }).click();
  const downloaded = page.waitForEvent("download");
  await view.getByRole("button", { name: /Download DESIGN.md/ }).click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toBe("DESIGN.md");
  const chunks: Buffer[] = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk);
  const content = Buffer.concat(chunks).toString();
  for (const expected of ["# Index", "Find your rhythm", "ONLY_LOCAL", "JetBrains Mono", "#D3F680", "reduced motion", "navbar.gallery"]) {
    expect(content).toContain(expected);
  }
  expect(content).not.toContain("scrolltide");
  await view.getByRole("button", { name: "Copy build prompt" }).click();
  await expect.poll(read).toContain("Implement the selected design direction");
  expect(await read()).toContain("Find your rhythm");
  expect(await read()).not.toContain("scrolltide");
  await view.getByLabel("Brand", { exact: true }).fill("");
  await expect(view.getByRole("button", { name: /Download DESIGN.md/ })).toHaveCount(0);
  expect(sent).toEqual([]);
});

test("a mobile user can compare and choose a layout without horizontal scrolling", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "tact_analytics_consent", value: "denied", url: baseURL! }]);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/redesign", { waitUntil: "networkidle" });
  const view = page.locator("#directions");
  await view.getByRole("button", { name: "Coffee", exact: true }).click();
  const tabs = view.getByRole("group", { name: "Preview a layout" });
  // The three layouts sit in one row that is swiped. A tab brings its layout fully into the row's
  // visible width and is marked as the one on show; the other two stay out of the way to its sides.
  const onShow = () => view.getByRole("button", { name: /^Choose / }).evaluateAll(cards => cards.filter(card => {
    const row = card.parentElement!.getBoundingClientRect();
    const box = card.getBoundingClientRect();
    return box.left >= row.left - 1 && box.right <= row.right + 1;
  }).map(card => card.getAttribute("aria-label")));
  for (const name of ["Index", "Editorial", "Cinema"]) {
    await tabs.getByRole("button", { name }).click();
    await expect(view.getByRole("button", { name: "Choose " + name })).toBeVisible();
    await expect(view.getByRole("button", { name: /^Choose / })).toHaveCount(3);
    await expect.poll(onShow).toEqual(["Choose " + name]);
    await expect(tabs.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  }
  await view.getByRole("button", { name: "Choose Cinema" }).click();
  await expect(page.locator("#design-spec")).toBeFocused();
  await view.getByText("Read DESIGN.md").click();
  await expect(view.locator("pre")).toContainText("Roasted to order.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(scan.violations.map(v => v.id + " " + v.nodes.map(n => n.target))).toEqual([]);
});

test("the REST design prompt returns a complete proposal request", async ({ request }) => {
  const r = await request.post("/api/v1/prompts/design_directions", { data: { arguments: { product: "A creative agency", keep: "Use our existing logo" } } });
  expect(r.ok()).toBe(true);
  const body = await r.text();
  for (const part of ["A creative agency", "Use our existing logo", "reactbits.dev", "three visual directions", "before implementation"]) expect(body).toContain(part);
});
