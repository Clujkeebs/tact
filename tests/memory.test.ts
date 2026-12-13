import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  MEMORY_LIMITS,
  clearMemory,
  exportRulesFor,
  forget,
  missionMemory,
  recall,
  recordLesson,
  remember,
  reviewPlan,
  reviewPlanFor,
} from "../src/lib/agent/memory";
import { LocalStore } from "../src/lib/store/local";

const store = () => new LocalStore(mkdtempSync(join(tmpdir(), "tact-mem-")));

describe("memory", () => {
  it("remembers, dedupes and briefs with rules first", async () => {
    const s = store();
    await remember(s, "u1", "free", { kind: "stack", text: "Next.js 16 on Railway with Postgres" });
    const rule = await remember(s, "u1", "free", { kind: "rule", text: "Never use em dashes in copy", source: "user" });
    const again = await remember(s, "u1", "free", { kind: "rule", text: "never use em dashes in copy." });
    expect(rule.saved).toBe(true);
    expect(again.duplicate).toBe(true);

    const all = await recall(s, "u1");
    expect(all.total).toBe(2);
    expect(all.briefing.indexOf("Rules (always follow)")).toBeLessThan(all.briefing.indexOf("Stack"));
    expect((await recall(s, "u2")).total).toBe(0);
  });

  it("ranks by the task but always keeps standing rules", async () => {
    const s = store();
    await remember(s, "u1", "pro", { kind: "lesson", text: "Pricing page audit failed on contrast: darken muted text" });
    await remember(s, "u1", "pro", { kind: "brand", text: "The product is called Tact MCP by Cluj Keebs" });
    await remember(s, "u1", "pro", { kind: "rule", text: "Ask before pushing to main" });
    const result = await recall(s, "u1", { query: "fix the pricing page contrast" });
    expect(result.memories[0].kind).toBe("lesson");
    expect(result.memories.map((m) => m.kind)).toContain("rule");
    expect(result.memories.map((m) => m.kind)).not.toContain("brand");
  });

  it("scopes project memories and forgets", async () => {
    const s = store();
    const a = await remember(s, "u1", "pro", { kind: "fact", text: "Deploys happen on every push", scope: "tact" });
    await remember(s, "u1", "pro", { kind: "fact", text: "Uses pnpm everywhere" });
    expect((await recall(s, "u1", { scope: "other" })).total).toBe(2);
    expect((await recall(s, "u1", { scope: "other" })).count).toBe(1);
    expect((await forget(s, "u1", { id: a.id })).forgotten).toBe(1);
    expect(await clearMemory(s, "u1")).toBe(1);
  });

  it("stops at the plan limit, but automatic lessons make room", async () => {
    const s = store();
    await recordLesson(s, "u1", "free", "Failed at build: the image path was wrong");
    for (let i = 1; i < MEMORY_LIMITS.free; i++) {
      await remember(s, "u1", "free", { kind: "fact", text: `Fact number ${i} about the project` });
    }
    const roomMade = await remember(s, "u1", "free", { kind: "rule", text: "Always run the build before pushing" });
    expect(roomMade.saved).toBe(true);
    const full = await remember(s, "u1", "free", { kind: "rule", text: "One more rule that does not fit" });
    expect(full.saved).toBe(false);
    expect(full.next).toContain("Pro keeps 300");
  });

  it("briefs a new mission, or says it knows nothing yet", async () => {
    const s = store();
    expect((await missionMemory(s, "u1", "build a page")).count).toBe(0);
    await remember(s, "u1", "free", { kind: "preference", text: "Prefers serif headlines on landing pages" });
    const memory = await missionMemory(s, "u1", "build a landing page");
    expect(memory.briefing).toContain("serif headlines");
  });
});

describe("review_plan", () => {
  it("flags a plan with no check and unguarded risky steps", () => {
    const result = reviewPlan({
      goal: "Clean up the users table",
      steps: ["Write the migration", "Drop table legacy_users", "Deploy to production"],
    });
    expect(result.verdict).toBe("revise");
    expect(result.gaps.some((gap) => gap.issue.includes("No step proves"))).toBe(true);
    expect(result.gaps.filter((gap) => gap.issue.includes("nothing guarding")).length).toBeGreaterThanOrEqual(2);
  });

  it("passes a guarded, verified plan and surfaces past mistakes", async () => {
    const s = store();
    await remember(s, "u1", "pro", { kind: "lesson", text: "Stripe webhook failed because the raw body was parsed first" });
    const result = await reviewPlanFor(s, "u1", {
      goal: "Add a Stripe webhook handler",
      steps: ["Read the existing billing code", "Write the webhook route", "Run the tests and the build"],
    });
    expect(result.verdict).toBe("ready_with_notes");
    expect(result.from_memory[0].text).toContain("raw body");
    expect(result.next).toContain("Do not wait for the user");
  });

  it("asks for a design spec and audit on interface work", () => {
    const result = reviewPlan({ goal: "Build a landing page", steps: ["Write the hero", "Run the build"] });
    expect(result.gaps.some((gap) => gap.fix.includes("audit_page"))).toBe(true);
  });
});

describe("export_rules", () => {
  it("writes a rules file for the client from memory", async () => {
    const s = store();
    await remember(s, "u1", "pro", { kind: "rule", text: "Never commit directly to main" });
    await remember(s, "u1", "pro", { kind: "lesson", text: "Lint fails on unused imports: remove them first" });
    const claude = await exportRulesFor(s, "u1", { client: "claude-code" });
    expect(claude.path).toBe("CLAUDE.md");
    expect(claude.content).toContain("## Rules");
    expect(claude.content).toContain("Never commit directly to main");
    expect(claude.content).toContain("## Lessons from past mistakes");
    expect(JSON.parse(claude.permissions!.content).permissions.deny).toContain("Read(./.env)");

    const cursor = await exportRulesFor(s, "u1", { client: "cursor" });
    expect(cursor.path).toBe(".cursor/rules/tact.mdc");
    expect(cursor.content.startsWith("---\n")).toBe(true);
    expect(cursor.permissions).toBeUndefined();
  });
});
