// Run npx tsx scripts/share-cards.ts against a local production build on port 3000.
// Use the built-in public examples only. Bump filenames in seo.ts when refreshing.
import { chromium, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import brand from "../src/data/brand.generated.json";

const base = "http://127.0.0.1:3000";
const cards = [
  { name: "home", path: "/", title: "From prompt to <em>plan</em>", size: 116, top: 25, width: 1104, scale: 0.935, label: "Sample task" },
  { name: "prompts", path: "/prompts", title: "Did it follow the <em>brief?</em>", size: 108, top: 0, width: 1080, scale: 0.94, label: "Sample answer" },
  { name: "article", path: "/blog/resume-ai-coding-task-after-compaction", title: "<em>Resume</em> after compaction", size: 96, top: 391, width: 1200, scale: 1.29, label: "Sample checkpoint" },
];

async function example(page: Page, card: typeof cards[number]) {
  await page.goto(base + card.path, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  if (card.name === "home") return page.getByText("What Tact adds", { exact: true }).locator("..");
  if (card.name === "article") return page.locator("pre").first();
  await page.getByRole("button", { name: "Check a reply", exact: true }).click();
  await page.getByRole("button", { name: "Try a sample answer" }).click();
  return page.locator("#agent-response").locator("..").locator("ul");
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH });
  try {
    const demo = await browser.newPage({ viewport: { width: 450, height: 1024 }, deviceScaleFactor: 3, reducedMotion: "reduce" });
    await demo.route("**/*", route => {
      const req = route.request();
      return new URL(req.url()).origin === base && req.method() === "GET" ? route.continue() : route.abort();
    });
    const canvas = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    const font = (file: string) => readFileSync("public/fonts/" + file + ".woff2").toString("base64");
    const { roles } = brand.palette;
    for (const card of cards) {
      const image = await (await example(demo, card)).screenshot({ animations: "disabled" });
      const width = Math.round(card.width * card.scale);

      await canvas.setContent(`<!doctype html><style>
        @font-face{font-family:heading;src:url(data:font/woff2;base64,${font("newsreader-latin-400-normal")})}
        @font-face{font-family:heading;font-style:italic;src:url(data:font/woff2;base64,${font("newsreader-latin-400-italic")})}
        em{color:${roles.accent}}
        @font-face{font-family:body;src:url(data:font/woff2;base64,${font("inter-tight-latin-500-normal")})}
        body{margin:0;background:${roles.background};color:${roles.text};font-family:heading;padding:45px 72px}
        header{display:flex;align-items:center;font-size:57px;line-height:1;letter-spacing:-2px}
        b{display:grid;grid-template-columns:repeat(2,18px);gap:5px;margin-right:16px;transform:translateY(-6px)}
        i{height:18px;background:${roles.accent};border-radius:3px} i:nth-child(2),i:nth-child(3){opacity:.3}
        span{margin-left:auto;letter-spacing:0;font:36px body;color:${roles.accent};transform:translateY(-6px)}
        h1{margin:20px 0 14px;font:400 ${card.size}px/1 heading;letter-spacing:-.045em;white-space:nowrap}
        section{position:absolute;top:260px;left:72px;width:1056px;height:312px;display:flex;justify-content:${card.name==='article'?'start':'center'};background:${card.name==="home"?roles.text:card.name==="prompts"?roles.elevated:roles.background};border-radius:25px;outline:2px solid ${roles.border};overflow:hidden}
        div{flex:none;width:${width}px;overflow:hidden}
        img{display:block;width:100%;transform:translateY(-${card.top * card.scale}px)}
      </style><header><b><i></i><i></i><i></i><i></i></b>tact<span>${card.label}</span></header>
      <h1>${card.title}</h1><section><div><img src="data:image/png;base64,${image.toString("base64")}"></div></section>`);
      await canvas.evaluate(() => document.fonts.ready);
      await canvas.screenshot({ path: "public/share-" + card.name + "-v2.png" });
    }
  } finally { await browser.close(); }
}
void main();
