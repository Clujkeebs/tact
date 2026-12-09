import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GET as feed } from "../src/app/changelog.xml/route";
import sitemap from "../src/app/sitemap";
import { CHANGELOG, changelogMarkdown } from "../src/data/changelog";
import { buildLlmsTxt } from "../src/lib/llms";
import { PROMPTS } from "../src/lib/prompts/library";

describe("changelog", () => {
  it("is newest first with unique ISO dates and non-empty entries", () => {
    const dates = CHANGELOG.map((entry) => entry.date);
    expect(new Set(dates).size).toBe(dates.length);
    expect([...dates].sort().reverse()).toEqual(dates);
    for (const entry of CHANGELOG) {
      expect(entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(entry.changes.length).toBeGreaterThan(0);
    }
  });

  it("keeps the committed CHANGELOG.md in sync (npm run changelog)", () => {
    expect(readFileSync(join(process.cwd(), "CHANGELOG.md"), "utf8")).toBe(changelogMarkdown());
  });

  it("serves an RSS feed with one escaped item per release", async () => {
    const response = feed();
    expect(response.headers.get("content-type")).toContain("application/rss+xml");
    const xml = await response.text();
    expect(xml.match(/<item>/g)).toHaveLength(CHANGELOG.length);
    expect(xml).toContain(`#${CHANGELOG[0].date}</guid>`);
    expect(xml).not.toMatch(/<li>[^<]*my_<name>/);
  });

  it("is discoverable from the sitemap and llms.txt with the prompts page", () => {
    const urls = sitemap().map((entry) => entry.url);
    expect(urls.some((url) => url.endsWith("/changelog"))).toBe(true);
    expect(urls.some((url) => url.endsWith("/prompts"))).toBe(true);
    const llms = buildLlmsTxt("https://tact.test");
    expect(llms).toContain("https://tact.test/changelog.xml");
    expect(llms).toContain("https://tact.test/api/v1/reprompt");
    for (const prompt of PROMPTS) expect(llms).toContain(`**${prompt.name}**`);
  });
});
