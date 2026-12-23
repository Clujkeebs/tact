import { describe, expect, it } from "vitest";
import { AGENT_POSTS, REPEATS_POST } from "../src/content/blog-agents";
import type { Block, BlogPost, Inline } from "../src/content/blocks";
import { totals, type Arm, type Setting } from "../src/lib/benchmark";
import { BENCHMARK } from "../src/lib/benchmark";

const GUIDES = [...AGENT_POSTS, REPEATS_POST];
const inline = (parts: Inline[]) => parts.map((part) => (typeof part === "string" ? part : part.text)).join("");
function words(block: Block): string {
  switch (block.type) {
    case "p": return inline(block.children);
    case "ul": case "ol": return block.items.map(inline).join("\n");
    case "table": return [block.caption, ...block.columns, ...block.rows.flat()].join("\n");
    case "callout": return `${block.title}\n${block.body}`;
    case "code": return `${block.title ?? ""}\n${block.code}`;
    default: return block.text;
  }
}
const text = (post: BlogPost) => post.blocks.map(words).join("\n");
const guide = (slug: string) => GUIDES.find((post) => post.slug === slug)!;
const row = (post: BlogPost, first: string) => post.blocks.flatMap((block) => (block.type === "table" ? block.rows : [])).find((cells) => cells[0] === first)?.slice(1);

const arms: Arm[] = ["none", "memory", "tact"];
const all = arms.map((arm) => totals("all", arm));
const repeats = (setting: Setting | "all") => arms.map((arm) => { const arm_ = totals(setting, arm); return `${arm_.repeats} of ${arm_.chances}`; });
const whole = (value: number) => Math.round(value).toLocaleString("en-US");

describe("agent guides", () => {
  it("are eight guides of a useful length, in plain words", () => {
    expect(GUIDES).toHaveLength(8);
    for (const post of GUIDES) {
      const prose = post.blocks.filter((block) => block.type !== "code").map(words).join(" ");
      const count = prose.split(/\s+/).length;
      expect(count, `${post.slug}: ${count} words`).toBeGreaterThanOrEqual(700);
      expect(count, `${post.slug}: ${count} words`).toBeLessThanOrEqual(1600);
      expect(Math.abs(post.readingMinutes - count / 220), `${post.slug} reading time, ${count} words`).toBeLessThan(1.2);
      const everything = [post.title, post.description, post.excerpt, text(post)].join("\n");
      expect(everything, post.slug).not.toMatch(/[\u2013\u2014]/);
      expect(everything, post.slug).not.toMatch(/open.source|game.?changer|seamless|unlock|leverage|delve/i);
    }
  });

  it("answer first, cite a source and link to each other", () => {
    for (const post of GUIDES) {
      expect(post.blocks[0].type, post.slug).toBe("p");
      const links = post.blocks.flatMap((block) => (block.type === "p" ? block.children : block.type === "ul" || block.type === "ol" ? block.items.flat() : [])).filter((part): part is { text: string; href: string } => typeof part !== "string");
      expect(links.some((entry) => /^https:\/\//.test(entry.href)), `${post.slug} sources`).toBe(true);
      expect(links.filter((entry) => entry.href.startsWith("/")).length, `${post.slug} internal links`).toBeGreaterThanOrEqual(3);
      for (const entry of links) expect(entry.text, post.slug).not.toMatch(/^(?:here|this|read more|click here|link)$/i);
    }
  });

  it("quote the benchmark exactly as it was measured", () => {
    const post = guide("claude-code-auto-memory-benchmark");
    expect(row(post, "Corrected mistakes repeated")).toEqual(repeats("all"));
    expect(row(post, "Right the first time")).toEqual(all.map((arm) => `${arm.rightFirst} of ${arm.tasks}`));
    expect(row(post, "Seconds a task")).toEqual(all.map((arm) => arm.seconds.toFixed(1)));
    expect(row(post, "Tokens a task")).toEqual(all.map((arm) => whole(arm.tokens)));
    expect(row(post, "Cost a task")).toEqual(all.map((arm) => `$${arm.costUsd.toFixed(3)}`));
    expect(row(post, "Each task on its own branch")).toEqual(repeats("branches"));
    expect(row(post, "All the work in one place")).toEqual(repeats("one-line"));
    expect(all.every((arm) => arm.passed === arm.tasks)).toBe(true);
    const spent = BENCHMARK.runs.reduce((sum, run) => sum + run.cost_usd, 0);
    expect(text(post)).toContain(`$${spent.toFixed(2)} in total`);

    expect(row(REPEATS_POST, "All runs")).toEqual(repeats("all"));
    expect(row(REPEATS_POST, "Earlier fix not merged yet")).toEqual(repeats("branches"));
    expect(row(REPEATS_POST, "Earlier fix already in the code")).toEqual(repeats("one-line"));
    const back = (fact: string) => BENCHMARK.runs.filter((run) => run.arm === "none" && run.repeated && run.fact === fact).length;
    expect([back("logs"), back("email_line")]).toEqual([4, 3]);
  });

  it("split the token bill the way the runs do", () => {
    const post = guide("mcp-server-token-cost");
    const mean = (arm: Arm, key: "turns" | "tact_calls") => { const rows = BENCHMARK.runs.filter((run) => run.arm === arm); return rows.reduce((sum, run) => sum + run[key], 0) / rows.length; };
    const [none, , tact] = all;
    const turns = [mean("none", "turns"), mean("tact", "turns")];
    const each = [none.tokens / turns[0], tact.tokens / turns[1]];
    const more = (after: number, before: number) => `${Math.round((after / before - 1) * 100)}% more`;
    expect(row(post, "Tokens")).toEqual([whole(none.tokens), whole(tact.tokens), `${(tact.tokens / none.tokens).toFixed(1)} times`]);
    expect(row(post, "Turns")).toEqual([turns[0].toFixed(1), turns[1].toFixed(1), `${(turns[1] - turns[0]).toFixed(1)} more`]);
    expect(row(post, "Tokens a turn")).toEqual([whole(each[0]), whole(each[1]), more(each[1], each[0])]);
    expect(row(post, "Seconds")).toEqual([none.seconds.toFixed(1), tact.seconds.toFixed(1), more(tact.seconds, none.seconds)]);
    expect(row(post, "Cost")).toEqual([`$${none.costUsd.toFixed(3)}`, `$${tact.costUsd.toFixed(3)}`, more(tact.costUsd, none.costUsd)]);
    const thousands = (value: number) => `about ${Math.round(value / 1000)},000 tokens`;
    expect(text(post)).toContain(thousands((turns[1] - turns[0]) * each[0]));
    expect(text(post)).toContain(thousands(turns[1] * (each[1] - each[0])));
    expect(text(post)).toContain(`$${((tact.costUsd - none.costUsd) * 80).toFixed(2)} more`);
    expect(mean("tact", "tact_calls").toFixed(1)).toBe("3.3");
  });
});
