import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GET as feed } from "../src/app/changelog.xml/route";
import sitemap from "../src/lib/sitemap";
import { CHANGELOG, changelogMarkdown } from "../src/data/changelog";
import { MISSION_KINDS } from "../src/lib/agent/mission";
import { AGENTWORK_SKILLS } from "../src/lib/agent/skills-agentwork";
import { buildLlmsTxt } from "../src/lib/llms";
import { PLANS } from "../src/lib/plans";
import { PROMPTS } from "../src/lib/prompts/library";
import { WORDMARK_STYLES } from "../src/lib/templates/identity";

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

  it("backs every number in the launch entry with the code, and states the breaking change", () => {
    const launch = CHANGELOG.find((entry) => entry.date === "2026-12-16")!;
    const text = [launch.title, launch.summary, ...launch.changes.map((change) => change.text)].join("\n");
    const codingSkills = AGENTWORK_SKILLS.split("\n").filter((row) => /^[a-z]+\.[a-z0-9-]+ \| /.test(row)).length;
    expect(text).toContain(`${codingSkills} skills for coding work`);
    expect(text).toContain(`${MISSION_KINDS.length} kinds of work`);
    const kept = (plan: keyof typeof PLANS) => PLANS[plan].agent.savedSkills;
    expect(text).toContain(`The Free plan keeps ${kept("free")}, Pro ${kept("pro")} and Builder ${kept("builder")}.`);
    expect(WORDMARK_STYLES).toBe(6);
    expect(text).toContain("one of six wordmark settings");
    expect(text).toContain("Templates no longer carry generated logos and design_logo no longer returns starter concepts");
    expect(text).toContain("design_logo no longer returns `concepts`");
    expect(text).toContain("ignores `logo_symbol`");
    expect(text).toContain("/logo-maker page moved to /logo-coach");
    expect(text).not.toMatch(/[–—]/);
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
