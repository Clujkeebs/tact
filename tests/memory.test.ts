import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  CLAUDE_CODE_HOOKS,
  LOOP_REMINDER,
  MEMORY_LIMITS,
  clearMemory,
  exportRulesFor,
  forget,
  learnLesson,
  missionMemory,
  readMemories,
  recall,
  recordLesson,
  remember,
  reviewPlan,
  reviewPlanFor,
  sameMemory,
} from "../src/lib/agent/memory";
import { LocalStore } from "../src/lib/store/local";

const store = () => new LocalStore(mkdtempSync(join(tmpdir(), "tact-mem-")));

describe("memory", () => {
  it("treats the same instruction saved twice as one, but keeps opposites and different numbers apart", async () => {
    const s = store();
    await remember(s, "u1", "pro", { kind: "preference", text: "Do the work without asking questions; keep replies short and direct." });
    const again = await remember(s, "u1", "pro", { kind: "preference", text: "Do it without asking questions" });
    expect(again.duplicate).toBe(true);
    await remember(s, "u1", "pro", { kind: "rule", text: "Build things that actually work in production, not demos: test end to end." });
    expect((await remember(s, "u1", "pro", { kind: "preference", text: "Build things that actually work, no demos" })).duplicate).toBe(true);
    expect((await readMemories(s, "u1")).length).toBe(2);

    expect(sameMemory({ kind: "rule", text: "Never use em dashes in copy" }, { kind: "rule", text: "Always use em dashes in copy" })).toBe(false);
    expect(sameMemory({ kind: "rule", text: "Run the dev server on port 3000" }, { kind: "rule", text: "Run the dev server on port 4000" })).toBe(false);
    // "don't" is a no, however the apostrophe is typed.
    expect(sameMemory({ kind: "rule", text: "Don't squash commits before merging" }, { kind: "rule", text: "Always squash commits before merging" })).toBe(false);
    expect(sameMemory({ kind: "rule", text: "Don\u2019t squash commits before merging" }, { kind: "rule", text: "Do not squash commits before merging" })).toBe(true);
    // Rules in another alphabet are compared by their words, not all read as empty and so as one rule.
    expect(sameMemory({ kind: "rule", text: "Всегда пиши тесты" }, { kind: "rule", text: "Используй короткие ответы" })).toBe(false);
    expect(sameMemory({ kind: "rule", text: "Всегда пиши тесты" }, { kind: "rule", text: "всегда пиши тесты." })).toBe(true);
    expect(sameMemory({ kind: "stack", text: "Hosted on Railway with Postgres" }, { kind: "rule", text: "Hosted on Railway with Postgres" })).toBe(false);
  });

  it("stops treating a lesson as a trap once a run resolves it, until it comes back", async () => {
    const s = store();
    const what = "The webhook signature check failed";
    await learnLesson(s, "u1", "pro", { what });
    const trap = await learnLesson(s, "u1", "pro", { what, fix: "read the raw body first" });
    expect(trap).toMatchObject({ repeated: true, seen: 2 });
    const resolved = await learnLesson(s, "u1", "pro", { what, fix: "read the raw body first", resolved: true });
    expect(resolved).toMatchObject({ repeated: true, seen: 3, resolved: true });
    expect((await readMemories(s, "u1"))[0].resolved_at).toBeTruthy();
    const back = await learnLesson(s, "u1", "pro", { what });
    expect(back.resolved).toBeUndefined();
    expect((await readMemories(s, "u1"))[0].resolved_at).toBeUndefined();
  });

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
    // Without the app's address there is no link, but the price is still named.
    expect(full.next).toContain("Pro ($7 a month) keeps 300 memories");

    // With the app's address, the message carries the link that opens checkout for the next plan.
    const linked = await remember(s, "u1", "free", { kind: "rule", text: "One more rule that does not fit" }, { appUrl: "https://tact.dev/" });
    expect(linked.saved).toBe(false);
    expect(linked.next).toContain("Memory is full (25 on this plan)");
    expect(linked.next).toContain("Pro ($7 a month) keeps 300 memories");
    expect(linked.next).toContain("https://tact.dev/pricing?buy=pro");
  });

  it("makes room by dropping only what Tact recorded itself, never a known trap", async () => {
    const s = store();
    const once = await learnLesson(s, "u1", "free", { what: "The image path was wrong in the build" });
    const trap = { what: "The webhook signature check failed", fix: "read the raw body first" };
    await learnLesson(s, "u1", "free", trap);
    await learnLesson(s, "u1", "free", trap);
    for (let i = 2; i < MEMORY_LIMITS.free; i++) {
      await remember(s, "u1", "free", { kind: "fact", text: `Fact number ${i} about the project` });
    }
    expect(await readMemories(s, "u1")).toHaveLength(MEMORY_LIMITS.free);

    expect((await remember(s, "u1", "free", { kind: "rule", text: "Always run the build before pushing" })).saved).toBe(true);
    const kept = await readMemories(s, "u1");
    expect(kept).toHaveLength(MEMORY_LIMITS.free);
    expect(kept.some((memory) => memory.id === once.id)).toBe(false);
    expect(kept.find((memory) => memory.kind === "lesson")).toMatchObject({ seen: 2, text: "When the webhook signature check failed. Fix: read the raw body first" });

    // Nothing of Tact's own is left to drop: the user's memories and the trap stay, and the new entries are refused.
    expect((await remember(s, "u1", "free", { kind: "rule", text: "One more rule that does not fit" })).saved).toBe(false);
    expect((await learnLesson(s, "u1", "free", { what: "A new problem with nowhere to go" })).id).toBeNull();
    // A known problem is still counted at the limit: counting needs no room.
    expect(await learnLesson(s, "u1", "free", trap)).toMatchObject({ repeated: true, seen: 3 });
  });

  it("counts a lesson that comes back instead of saving it twice, and takes the fix when it arrives", async () => {
    const s = store();
    const now = new Date("2026-12-10T00:00:00.000Z");
    const first = await learnLesson(s, "u1", "pro", { what: "The webhook signature check failed.", scope: "billing-api", now });
    expect(first).toMatchObject({ repeated: false, seen: 1, text: "Unsolved: The webhook signature check failed." });
    expect(first.id).not.toBeNull();

    const later = new Date("2026-12-11T00:00:00.000Z");
    const second = await learnLesson(s, "u1", "pro", {
      what: "The webhook signature check failed",
      cause: "the body was parsed as JSON first",
      fix: "read the raw body before verifying",
      scope: "billing-api",
      now: later,
    });
    const solved = "When the webhook signature check failed: the body was parsed as JSON first. Fix: read the raw body before verifying";
    expect(second).toEqual({ id: first.id, text: solved, repeated: true, seen: 2 });

    // Reported again with no cause: the same problem, and the known fix is kept.
    expect(await learnLesson(s, "u1", "pro", { what: "The webhook signature check failed", scope: "billing-api", now: later })).toEqual({
      id: first.id,
      text: solved,
      repeated: true,
      seen: 3,
    });

    const stored = await readMemories(s, "u1");
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ kind: "lesson", scope: "billing-api", source: "run", seen: 3, created_at: now.toISOString(), last_seen: later.toISOString() });

    // The same words in another project, or for another account, are a lesson of their own.
    expect((await learnLesson(s, "u1", "pro", { what: "The webhook signature check failed", scope: "marketing-site" })).repeated).toBe(false);
    expect((await learnLesson(s, "u2", "pro", { what: "The webhook signature check failed", scope: "billing-api" })).repeated).toBe(false);
    expect(await readMemories(s, "u2")).toHaveLength(1);
  });

  it("reads a problem with a colon in it as the same problem once it is solved", async () => {
    const s = store();
    const first = await learnLesson(s, "u1", "pro", { what: "TypeError: plan is undefined in the pricing table" });
    const second = await learnLesson(s, "u1", "pro", {
      what: "TypeError: plan is undefined in the pricing table",
      cause: "the prop is optional and the default was removed",
      fix: "restore the default plan",
    });
    expect(second).toMatchObject({ id: first.id, repeated: true, seen: 2 });
    expect(second.text.startsWith("When TypeError: plan is undefined in the pricing table: the prop is optional")).toBe(true);
  });

  it("leads the lessons with known traps, and never throws from a learning write", async () => {
    const s = store();
    await learnLesson(s, "u1", "pro", { what: "The date picker breaks in Safari", fix: "use the native input" });
    await learnLesson(s, "u1", "pro", { what: "The preview deploy times out" });
    await learnLesson(s, "u1", "pro", { what: "The preview deploy times out" });
    await learnLesson(s, "u1", "pro", { what: "The font flashes on first load", fix: "preload the heading font" });

    const all = await recall(s, "u1");
    const lessons = all.briefing.split("Lessons from past mistakes (do not repeat them):\n")[1].split("\n");
    expect(lessons[0]).toBe("- Unsolved: The preview deploy times out.");
    // A trap is standing knowledge: it comes back whatever the task is.
    expect((await recall(s, "u1", { query: "write the pricing headline" })).memories.map((memory) => memory.text)).toEqual(["Unsolved: The preview deploy times out."]);

    expect(await learnLesson(s, "u1", "pro", { what: "ab" })).toMatchObject({ id: null, repeated: false, seen: 0 });
    const broken = { cacheGet: async () => Promise.reject(new Error("down")), cacheSet: async () => undefined };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await expect(learnLesson(broken as never, "u1", "pro", { what: "The store is down while learning" })).resolves.toMatchObject({ id: null });
      expect(warn).toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it("keeps a project's design system and always returns it for that project", async () => {
    const s = store();
    const design = "Fraunces for headings, Inter for text, 12px radius, one green accent on warm white";
    expect((await remember(s, "u1", "pro", { kind: "design", text: design, scope: "brewly" })).saved).toBe(true);
    await remember(s, "u1", "pro", { kind: "fact", text: "Deploys happen on every push" });

    const forProject = await recall(s, "u1", { query: "fix the footer links", scope: "brewly" });
    expect(forProject.memories.map((memory) => memory.kind)).toEqual(["design"]);
    expect(forProject.briefing).toContain("Design system (keep every page consistent with it):");
    expect((await recall(s, "u1", { query: "fix the footer links", scope: "another-site" })).count).toBe(0);

    const rules = await exportRulesFor(s, "u1", { client: "codex", scope: "brewly" });
    expect(rules.content).toContain(`## Design system\n\n- ${design}`);
  });

  it("strips control characters from what it stores", async () => {
    const s = store();
    const bell = String.fromCharCode(7);
    const zeroWidth = String.fromCharCode(0x200b);
    await remember(s, "u1", "pro", { kind: "rule", text: `Never${zeroWidth} push${bell}\n\nto   main` });
    const [memory] = await readMemories(s, "u1");
    expect(memory.text).toBe("Never push to main");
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
    expect(cursor.hooks).toBeUndefined();
  });

  it("leads every rules file with the start and finish loop", async () => {
    const s = store();
    for (const client of ["claude-code", "cursor", "codex", "windsurf", "copilot", "other"] as const) {
      const rules = await exportRulesFor(s, "u1", { client });
      const first = rules.content.split("## How to work\n\n")[1].split("\n")[0];
      expect(first, client).toBe(`- ${LOOP_REMINDER}`);
    }
    expect(LOOP_REMINDER).toContain("call Tact `start` with the request before any work");
    expect(LOOP_REMINDER).toContain("call Tact `finish`");
  });

  it("offers Claude Code two hooks that repeat the loop: on every prompt and when a session starts or is compacted", async () => {
    const s = store();
    const claude = await exportRulesFor(s, "u1", { client: "claude-code" });
    expect(claude.hooks?.path).toBe(".claude/settings.json");
    // One line that says where it goes and how to check it, and that nothing is applied without a yes.
    expect(claude.hooks?.note).not.toContain("\n");
    // The snippet carries its own hooks key, so the note says to add its events to the file's key, not to nest it.
    expect(claude.hooks?.note).toContain("Add the two events under hooks here to the hooks key of .claude/settings.json");
    expect(claude.hooks?.note).toContain("never nesting a second hooks key");
    expect(claude.hooks?.note).toContain("/hooks");
    expect(claude.hooks?.note).toContain("Not tested on Windows without Git Bash");
    expect(claude.hooks?.note).toContain("Apply only with the user's go-ahead");

    // The snippet is a settings file on its own: valid JSON with one top-level key.
    type Entry = { matcher?: string; hooks: { type: string; command: string }[] };
    const settings = JSON.parse(claude.hooks!.content) as { hooks: Record<string, Entry[]> };
    expect(Object.keys(settings)).toEqual(["hooks"]);
    expect(Object.keys(settings.hooks)).toEqual(["UserPromptSubmit", "SessionStart"]);
    expect(settings).toEqual(CLAUDE_CODE_HOOKS);

    // UserPromptSubmit takes no matcher. SessionStart is matched so the reminder also comes back after a compaction.
    expect(settings.hooks.UserPromptSubmit).toHaveLength(1);
    expect(settings.hooks.UserPromptSubmit[0].matcher).toBeUndefined();
    expect(settings.hooks.SessionStart).toHaveLength(1);
    expect(settings.hooks.SessionStart[0].matcher).toBe("startup|resume|compact");

    for (const event of ["UserPromptSubmit", "SessionStart"]) {
      const [entry] = settings.hooks[event];
      expect(entry.hooks, event).toHaveLength(1);
      const [hook] = entry.hooks;
      expect(hook.type, event).toBe("command");
      // The command prints one sentence and nothing else. Nothing in it can end the quoted string or be expanded by a shell.
      const printed = /^echo "([^"]+)"$/.exec(hook.command)?.[1] ?? "";
      expect(printed.length, event).toBeGreaterThan(40);
      expect(printed, event).not.toMatch(/[$`\\'\n]/);
      // A server's tools are named after the key the user gave it, so the sentence names the server and never a tool id.
      expect(printed, event).not.toContain("mcp__");
      expect(printed, event).toContain("Tact MCP server");
      expect(printed, event).toContain("start tool");
      expect(printed, event).toContain("finish tool");
    }
    expect(settings.hooks.SessionStart[0].hooks[0].command).toContain("After a compaction, call start again");
  });

  it("gives hooks only to Claude Code", async () => {
    const s = store();
    for (const client of ["cursor", "codex", "windsurf", "copilot", "other"] as const) {
      const rules = await exportRulesFor(s, "u1", { client });
      expect(rules.hooks, client).toBeUndefined();
    }
  });
});
