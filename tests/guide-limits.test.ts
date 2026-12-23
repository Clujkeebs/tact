import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { AGENT_POSTS } from "../src/content/blog-agents";
import { getAnswer } from "../src/content/answers";
import { totals, type Arm } from "../src/lib/benchmark";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { PLANS } from "../src/lib/plans";
import { HEADINGS_BY_INDUSTRY, HEADING_SIZES } from "../src/lib/reference-findings";
import { LocalStore } from "../src/lib/store/local";

/** What a careful reader would call left out or overstated. */
const guide = (slug: string) => AGENT_POSTS.find((post) => post.slug === slug)!;
const text = (slug: string) => JSON.stringify(guide(slug));
const rows = (slug: string) => guide(slug).blocks.flatMap((block) => (block.type === "table" ? block.rows : []));

describe("what the guides must admit", () => {
  it("auto memory was cheaper than nothing in one setting and dearer in the other", () => {
    const cost = (arm: Arm) => (["branches", "one-line"] as const).map((setting) => `$${totals(setting, arm).costUsd.toFixed(3)}`);
    const [ours, theirs] = [rows("claude-code-auto-memory-benchmark"), (["none", "memory", "tact"] as const).map(cost)];
    expect(ours).toContainEqual(["Cost a task, on branches", ...theirs.map((pair) => pair[0])]);
    expect(ours).toContainEqual(["Cost a task, all in one place", ...theirs.map((pair) => pair[1])]);
    expect(guide("claude-code-auto-memory-benchmark").description).not.toMatch(/less than no memory/);
  });

  it("the model bill is not the whole price of our server", () => {
    expect(text("claude-code-auto-memory-benchmark")).toContain(`${PLANS.free.callsPerMonth} calls a month`);
    expect(rows("share-memory-between-claude-code-codex-cursor").find((row) => row[0] === "Cost")![3]).toMatch(/plan/);
  });

  it("which model ran, and that tool search was on", () => {
    for (const slug of ["claude-code-auto-memory-benchmark", "mcp-server-token-cost"]) expect(text(slug), slug).toContain("Claude Sonnet");
    // scripts/benchmark/run.mjs sets ENABLE_TOOL_SEARCH for every setup, so definitions did not load up front.
    expect(text("mcp-server-token-cost")).toContain("Tool search was on in every run");
  });

  it("the short tool list has to be asked for, and both lists weigh what the guide says", async () => {
    const post = text("mcp-server-token-cost");
    for (const lean of [false, true]) {
      const [near, far] = InMemoryTransport.createLinkedPair();
      const store = new LocalStore(path.join(tmpdir(), "tact-never-written"));
      await createTactMcpServer({ store, userId: "someone", apiKeyId: null, plan: "free", appUrl: "https://tact.test", lean }).connect(far);
      const client = new Client({ name: "test", version: "1.0.0" });
      await client.connect(near);
      const { tools } = await client.listTools();
      expect(post).toContain(`${tools.length} tools`);
      // Rounded, so a reworded description does not make the guide wrong.
      expect(post).toContain(`about ${Math.round(JSON.stringify(tools).length / 1000)},000 characters`);
    }
    expect(post).toContain("?tools=lean");
    expect(post).not.toContain("most clients get");
  });

  it("the error reference puts the auto-compact hint after a different message", () => {
    expect(text("claude-code-prompt-is-too-long")).not.toContain("The words after \\\"Prompt is too long\\\"");
    expect(text("claude-code-prompt-is-too-long")).toContain("2.1.345");
  });

  it("the older answer agrees on which file Claude Code reads", () => {
    const row = getAnswer("make-a-coding-agent-remember-my-rules")!.table!.rows.find((cells) => cells[0] === "Claude Code")!;
    expect(row[1]).toContain("AGENTS.md");
  });

  it("the drop from desktop to phone is no larger than the spread between kinds of site", () => {
    const desktop = HEADINGS_BY_INDUSTRY.map((row) => row.desktop);
    // So the page may not say the screen decides more than the industry.
    expect(HEADING_SIZES.desktop.median - HEADING_SIZES.phone.median).toBeLessThan(Math.max(...desktop) - Math.min(...desktop));
  });
});
