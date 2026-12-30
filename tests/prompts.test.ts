import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { toolEnvelope } from "../src/lib/api/envelope";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { PromptArgumentError, PROMPTS, renderPrompt } from "../src/lib/prompts";
import { buildReprompt } from "../src/lib/prompts/reprompt";
import { SAVED_PROMPT_LIMIT, SavedPromptInput } from "../src/lib/prompts/saved";
import { LocalStore } from "../src/lib/store/local";
import { TOOLS, isToolName } from "../src/lib/tools";
import { WORKSPACE_TOOL_NAMES } from "../src/lib/mcp/workspace-catalogue";
import { auditPage } from "../src/lib/tools/audit-page";
import type { ExecutionResult } from "../src/lib/tools/execute";

const BAD_HTML = `<!doctype html><html><head><title>x</title></head><body>
<div><p>Welcome to our website. We do many things for many people in many industries.</p>
<p>Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.</p>
<img src="/hero.jpg"><img src="/team.jpg"></div></body></html>`;

const dirs: string[] = [];
afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});
beforeAll(() => {
  process.env.AUTH_SECRET = "prompts-test-secret-0123456789";
  process.env.API_KEY_PEPPER = "prompts-test-pepper-0123456789";
});

const FULL_ARGS: Record<string, string> = {
  task: "fix the flaky checkout test",
  product: "Tact, a design API for coding agents",
  audience: "developers using Claude Code",
  goal: "signup",
  vibe: "technical, editorial",
  url: "https://example.com",
  keep: "the logo",
  promise: "early access",
  launch: "January",
  scheme: "dark",
  brand_color: "#2f6b4f",
  current: "The best design API",
  proof: "",
  stack: "Next.js",
  brand: "Northwind",
  benefit: "ship invoices in one click",
  cta: "Start free",
};

describe("workflow prompt library", () => {
  it("has unique names, documented arguments and only real tools", () => {
    const names = PROMPTS.map((prompt) => prompt.name);
    expect(new Set(names).size).toBe(names.length);
    for (const prompt of PROMPTS) {
      expect(prompt.description.length).toBeGreaterThan(40);
      // A bare /mission resumes the saved mission, so its goal is the one optional-only argument.
      expect(prompt.name === "mission" || prompt.arguments.some((arg) => arg.required)).toBe(true);
      for (const tool of prompt.tools)
        expect(isToolName(tool) || (WORKSPACE_TOOL_NAMES as readonly string[]).includes(tool), `${prompt.name}: ${tool}`).toBe(true);
    }
  });

  it("only tells the agent to pass fields the named tool accepts", () => {
    for (const prompt of PROMPTS.filter((p) => p.name !== "reprompt")) {
      const text = renderPrompt(prompt.name, FULL_ARGS)!.text;
      for (const tool of prompt.tools) expect(text, `${prompt.name} mentions ${tool}`).toContain(tool);
      for (const line of text.split("\n")) {
        const call = /Call (\w+) (?:with|three times)(.*)/.exec(line);
        if (!call || !isToolName(call[1])) continue;
        const shape = TOOLS[call[1]].inputShape;
        for (const match of call[2].matchAll(/\b([a-z_]+) "/g)) {
          if (["and", "or", "then"].includes(match[1])) continue;
          expect(Object.keys(shape), `${prompt.name}: ${call[1]}.${match[1]}`).toContain(match[1]);
        }
      }
    }
  });

  it("renders arguments into the brief and refuses a missing required one", () => {
    const text = renderPrompt("build_landing_page", { product: "Acme invoices", goal: "purchase" })!.text;
    expect(text).toContain("Acme invoices");
    expect(text).toContain('goal "purchase"');
    expect(text).toContain("none: do not add any");
    expect(text).toMatch(/Definition of done/);
    expect(() => renderPrompt("build_landing_page", { goal: "signup" })).toThrow(PromptArgumentError);
    expect(renderPrompt("nope", {})).toBeNull();
  });

  it("leads with the run prompt: setup, start with the task as written, finish even on failure", () => {
    expect(PROMPTS[0].name).toBe("run");
    expect(PROMPTS[0].title).toBe("Run a task with Tact");
    expect(PROMPTS[0].arguments).toEqual([expect.objectContaining({ name: "task", required: true })]);
    const text = renderPrompt("run", { task: "fix the flaky checkout test" })!.text;
    expect(text).toContain("**Task:** fix the flaky checkout test");
    const order = ["`setup`", "`start`", "`finish`"].map((tool) => text.indexOf(tool));
    expect(order.every((at) => at > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(text).toContain("exactly as written");
    expect(text).toMatch(/failed/);
    expect(text).not.toMatch(/[–—]/);
    expect(() => renderPrompt("run", {})).toThrow(PromptArgumentError);
  });

  it("validates saved prompts", () => {
    expect(SavedPromptInput.safeParse({ name: "Hero-Fix", title: "Hero fix", body: "x".repeat(25) }).data?.name).toBe(
      "hero-fix",
    );
    expect(SavedPromptInput.safeParse({ name: "a", title: "Hi", body: "x".repeat(25) }).success).toBe(false);
    expect(SavedPromptInput.safeParse({ name: "ok_name", title: "Hi", body: "short" }).success).toBe(false);
    expect(SavedPromptInput.safeParse({ name: "ok_name", title: "Hi", body: "x".repeat(25), base: "made_up" }).success).toBe(
      false,
    );
  });
});

describe("reprompt", () => {
  it("turns a failing audit into at most five ordered fixes with checks and a budget", async () => {
    const audit = await auditPage({ html: BAD_HTML, goal: "signup" });
    const reprompt = buildReprompt({ result: { ok: true, tool: "audit_page", data: audit }, attempt: 1 });
    expect(reprompt.source).toBe("audit_page");
    expect(reprompt.status).toBe("retry");
    expect(reprompt.focus.length).toBeGreaterThan(0);
    expect(reprompt.focus.length).toBeLessThanOrEqual(5);
    expect(reprompt.focus.every((item) => item.acceptance.length > 20)).toBe(true);
    expect(reprompt.prompt).toContain("verify_fix");
    expect(reprompt.prompt).toContain("attempt 1 of 3");
    expect(reprompt.prompt).toMatch(/Do not invent testimonials/);
  });

  it("escalates instead of looping when the budget is spent", async () => {
    const audit = await auditPage({ html: BAD_HTML, goal: "signup" });
    const reprompt = buildReprompt({ result: audit, attempt: 3, max_attempts: 3 });
    expect(reprompt.status).toBe("escalate");
    expect(reprompt.prompt).toMatch(/Do not make further edits/);
  });

  it("accepts a passing audit as done", () => {
    const reprompt = buildReprompt({
      result: { grade: "A", scores: { overall: 92 }, findings: [{ id: "x", severity: "low", title: "Tiny", fix: "Polish" }], priorities: [] },
    });
    expect(reprompt.status).toBe("done");
  });

  const finding = (id: string, severity = "high") => ({ id, category: "cta", severity, title: `Finding ${id}`, evidence: "", fix: `Fix ${id}`, impact: 3, effort: 2 });
  const verify = (verdict: string, parts: { resolved?: unknown[]; persisting?: unknown[]; introduced?: unknown[]; grade?: string }) => ({
    comparison: { verdict },
    after: { grade: parts.grade ?? "C" },
    resolved: parts.resolved ?? [],
    persisting: parts.persisting ?? [],
    introduced: parts.introduced ?? [],
  });

  it("reads verify_fix verdicts: revert, did-not-land, progress and done", () => {
    expect(buildReprompt({ result: verify("regressed", { introduced: [finding("new")] }), attempt: 1 }).status).toBe("revert");
    const unchanged = buildReprompt({ result: verify("unchanged", { persisting: [finding("a")] }), attempt: 1 });
    expect(unchanged.status).toBe("retry");
    expect(unchanged.summary).toMatch(/never reached/);
    const progress = buildReprompt({ result: verify("improved", { resolved: [finding("a")], persisting: [finding("b")] }), attempt: 2 });
    expect(progress.status).toBe("retry");
    expect(progress.focus.map((f) => f.finding_id)).toEqual(["b"]);
    expect(buildReprompt({ result: verify("improved", { resolved: [finding("b")], grade: "B" }), attempt: 2 }).status).toBe("done");
    expect(buildReprompt({ result: verify("mixed", { persisting: [finding("b")] }), attempt: 3 }).status).toBe("escalate");
  });

  it("reprompts from error bodies and refuses unrelated input", () => {
    const limit = buildReprompt({ result: { ok: false, error: { code: "usage_limit_exceeded", message: "Upgrade at https://x/pricing" } } });
    expect(limit.status).toBe("escalate");
    expect(limit.prompt).toContain("Upgrade at https://x/pricing");
    const input = buildReprompt({ result: { ok: false, error: { code: "invalid_input", message: "bad", issues: [{ path: ["url"] }] } } });
    expect(input.status).toBe("fix_input");
    expect(input.prompt).toContain('"url"');
    expect(buildReprompt({ result: { ok: false, error: { code: "internal_error", message: "x", retryable: true } }, attempt: 1 }).status).toBe("retry");
    expect(buildReprompt({ result: "not json" }).status).toBe("fix_input");
    expect(buildReprompt({ result: JSON.stringify({ grade: "A", findings: [] }) }).status).toBe("done");
  });

  it("rides along on audit_page envelopes only", async () => {
    const audit = await auditPage({ html: BAD_HTML, goal: "signup" });
    const result = {
      tool: "audit_page",
      version: "v",
      output: audit,
      cached: false,
      latencyMs: 1,
      tokensIn: 0,
      tokensOut: 0,
      model: null,
      requestId: "r",
      quota: { plan: "free", used: 1, limit: 50, unlimited: false, allowed: true, period: "2026-12" },
    } as unknown as ExecutionResult;
    const envelope = toolEnvelope(result, "https://tact.dev") as { meta: { reprompt?: { status: string } } };
    expect(envelope.meta.reprompt?.status).toBe("retry");
    const other = toolEnvelope({ ...result, tool: "pick_fonts" } as ExecutionResult, "https://tact.dev") as {
      meta: Record<string, unknown>;
    };
    expect("reprompt" in other.meta).toBe(false);
  });
});

async function freshStore() {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-prompts-"));
  dirs.push(dir);
  return new LocalStore(dir);
}

describe("saved prompts (local store)", () => {
  it("creates, updates by name, isolates accounts, limits and deletes", async () => {
    const store = await freshStore();
    const a = await store.upsertUser({ email: "a@prompts.test" });
    const b = await store.upsertUser({ email: "b@prompts.test" });
    const first = await store.upsertSavedPrompt({ userId: a.id, name: "hero", title: "Hero", body: "x".repeat(30), base: null }, 2);
    const updated = await store.upsertSavedPrompt({ userId: a.id, name: "hero", title: "Hero 2", body: "y".repeat(30), base: "build_landing_page" }, 2);
    expect(updated?.id).toBe(first?.id);
    expect(updated?.title).toBe("Hero 2");
    await store.upsertSavedPrompt({ userId: a.id, name: "second", title: "Two", body: "z".repeat(30), base: null }, 2);
    expect(await store.upsertSavedPrompt({ userId: a.id, name: "third", title: "Three", body: "z".repeat(30), base: null }, 2)).toBeNull();
    expect(await store.listSavedPrompts(b.id)).toEqual([]);
    expect(await store.deleteSavedPrompt(b.id, first!.id)).toBe(false);
    expect(await store.deleteSavedPrompt(a.id, first!.id)).toBe(true);
    expect((await store.listSavedPrompts(a.id)).map((p) => p.name)).toEqual(["second"]);
    await store.deleteAccount(a.id);
    expect(await store.listSavedPrompts(a.id)).toEqual([]);
  });
});

describe("MCP prompts", () => {
  async function connect(store: LocalStore, userId: string) {
    const server = createTactMcpServer({
      store,
      userId,
      apiKeyId: null,
      plan: "free",
      appUrl: "https://tact.dev",
      savedPrompts: await store.listSavedPrompts(userId),
    });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    const client = new Client({ name: "tact-test", version: "1.0.0" });
    await client.connect(clientTransport);
    return { client, server };
  }

  it("lists the library plus the account's saved prompts and renders them", async () => {
    const store = await freshStore();
    const user = await store.upsertUser({ email: "mcp@prompts.test" });
    await store.upsertSavedPrompt(
      { userId: user.id, name: "pricing-fix", title: "Pricing fix", body: "Audit /pricing and fix the top issue.", base: null },
      SAVED_PROMPT_LIMIT,
    );
    const { client, server } = await connect(store, user.id);
    try {
      const listed = await client.listPrompts();
      const names = listed.prompts.map((prompt) => prompt.name);
      for (const prompt of PROMPTS) expect(names).toContain(prompt.name);
      expect(names).toContain("my_pricing_fix");
      const build = listed.prompts.find((prompt) => prompt.name === "build_landing_page");
      expect(build?.arguments?.find((arg) => arg.name === "product")?.required).toBe(true);

      const rendered = await client.getPrompt({ name: "build_landing_page", arguments: { product: "Acme" } });
      const message = rendered.messages[0].content;
      expect(message.type === "text" && message.text).toContain("Acme");

      const mine = await client.getPrompt({ name: "my_pricing_fix", arguments: {} });
      expect(mine.messages[0].content).toMatchObject({ text: "Audit /pricing and fix the top issue." });

      const reprompt = await client.getPrompt({
        name: "reprompt",
        arguments: { result: JSON.stringify({ ok: false, error: { code: "usage_limit_exceeded", message: "Quote me" } }) },
      });
      expect(reprompt.messages[0].content).toMatchObject({ text: expect.stringContaining("Quote me") });

      await expect(client.getPrompt({ name: "build_landing_page", arguments: {} })).rejects.toThrow();
    } finally {
      await client.close();
      await server.close();
    }
  });
});

it("closes only the static audit when the user rejects the design", () => {
  const result = buildReprompt({ goal: "The storefront looks terrible", result: { grade: "A", scores: { overall: 96 }, findings: [] } });
  expect(result.status).toBe("done");
  expect(result.summary).toContain("96/100");
  expect(result.prompt).toContain("mobile and desktop");
  expect(result.prompt).not.toMatch(/Ship it|page is ready/i);
});
