import { mkdirSync, writeFileSync } from "node:fs";
import lighthouse from "lighthouse";
import { launch } from "chrome-launcher";
import { getChromiumPath } from "./chromium.mjs";

const BASE = process.env.AUDIT_BASE ?? "http://127.0.0.1:3101";
const PAGES = ["/", "/pricing", "/blog/mcp-design-sequence", "/font-pairing-generator"];

const chromePath = await getChromiumPath();
const chrome = await launch({
  chromePath,
  chromeFlags: ["--headless", "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
});

const report = {};
try {
  for (const path of PAGES) {
    const result = await lighthouse(`${BASE}${path}`, {
      port: chrome.port,
      output: "json",
      logLevel: "error",
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
      formFactor: "mobile",
      screenEmulation: {
        mobile: true,
        width: 412,
        height: 823,
        deviceScaleFactor: 1.75,
        disabled: false,
      },
      throttling: {
        rttMs: 150,
        throughputKbps: 1638.4,
        cpuSlowdownMultiplier: 4,
        requestLatencyMs: 562.5,
        downloadThroughputKbps: 1474.56,
        uploadThroughputKbps: 675,
      },
    });

    if (!result) throw new Error(`Lighthouse produced no result for ${path}`);
    const scores = Object.fromEntries(
      Object.entries(result.lhr.categories).map(([key, category]) => [
        key,
        Math.round((category.score ?? 0) * 100),
      ]),
    );
    report[path] = scores;
    console.log(
      `${path.padEnd(30)} performance ${String(scores.performance).padStart(3)} · ` +
        `accessibility ${String(scores.accessibility).padStart(3)} · ` +
        `best-practices ${String(scores["best-practices"]).padStart(3)} · ` +
        `seo ${String(scores.seo).padStart(3)}`,
    );
  }

  mkdirSync(".logs", { recursive: true });
  writeFileSync(".logs/lighthouse.json", JSON.stringify(report, null, 2));
} finally {
  await chrome.kill();
}
