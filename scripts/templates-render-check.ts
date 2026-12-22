import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { allTemplateRefs, buildTemplate } from "../src/lib/templates/catalog";
import { renderPage } from "../src/lib/templates/render";

/**
 * Opens templates in a browser and reports what reading the HTML cannot: a page
 * wider than the phone, text running out of its box, two blocks of text on top
 * of each other.
 *
 *   npx tsx scripts/templates-render-check.ts ["regex for slugs"]
 */

const wanted = new RegExp(process.argv[2] ?? ".");
const refs = allTemplateRefs().filter((ref) => wanted.test(ref.slug));

const inspect = `(() => {
  const out = [];
  const wide = document.documentElement.scrollWidth - innerWidth;
  if (wide > 0) out.push("page is " + wide + "px too wide");
  const boxes = [];
  for (const el of document.querySelectorAll("h1,h2,h3,p,li>b,li>span,dt,dd,label,td,th")) {
    if (!el.offsetWidth || el.querySelector('.sr') || el.closest(".sr,[aria-hidden=true],table.db-table thead,details:not([open]) p")) continue;
    if (el.querySelector("h1,h2,h3,p,input")) continue;
    const range = document.createRange(); range.selectNodeContents(el);
    const text = range.getBoundingClientRect();
    if (!text.width || !el.textContent.trim()) continue;
    if (text.right > innerWidth + 1 || text.left < -1) out.push("off the page: " + el.textContent.slice(0, 40));
    boxes.push([text, el]);
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < Math.min(boxes.length, i + 40); j++) {
    const [a, x] = boxes[i], [b, y] = boxes[j];
    if (x.contains(y) || y.contains(x)) continue;
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    // Tight display leading lets line boxes touch by a few pixels without any letter meeting another.
    if (w > 3 && h > 0.45 * Math.min(parseFloat(getComputedStyle(x).fontSize), parseFloat(getComputedStyle(y).fontSize))) out.push('"' + x.textContent.slice(0, 30) + '" is over "' + y.textContent.slice(0, 30) + '"');
  }
  return out.slice(0, 5);
})()`;

async function main() {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ reducedMotion: "reduce" });
  // Pictures come from disk, and each stylesheet and font file is fetched once.
  const cache = new Map<string, { status: number; headers: Record<string, string>; body: Buffer }>();
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.includes("/photos/")) return route.fulfill({ body: readFileSync(path.join("public/photos", path.basename(new URL(url).pathname))), contentType: "image/webp" });
    let hit = cache.get(url);
    if (!hit) {
      try {
        const response = await route.fetch();
        hit = { status: response.status(), headers: response.headers(), body: await response.body() };
        cache.set(url, hit);
      } catch {
        return route.abort();
      }
    }
    return route.fulfill(hit);
  });
  let bad = 0;
  for (const ref of refs) {
    const html = renderPage(buildTemplate(ref));
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate("document.fonts.ready");
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const found = (await page.evaluate(inspect)) as string[];
      if (found.length) {
        bad += 1;
        console.log(`${ref.slug} at ${width}: ${found.join("; ")}`);
      }
    }
  }
  await browser.close();
  console.log(`${refs.length} templates checked at 390 and 1440, ${bad} problems.`);
  if (bad) process.exitCode = 1;
}

void main();
