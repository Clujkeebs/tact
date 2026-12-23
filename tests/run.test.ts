import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { saveCheckpoint } from "../src/lib/agent/context";
import { readInventory, syncSetup } from "../src/lib/agent/inventory";
import { readAccountSkillStats, readSkillStats } from "../src/lib/agent/learning";
import { learnLesson, readMemories, remember } from "../src/lib/agent/memory";
import { nextStep } from "../src/lib/agent/mission";
import { evidenceBackedRunCount, finishRun, limitedRun, listRuns, runRecord, startRun } from "../src/lib/agent/run";
import { listUserSkills, saveSkill } from "../src/lib/agent/user-skills";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { resetRateLimits } from "../src/lib/ratelimit";
import { LocalStore } from "../src/lib/store/local";
import type { Plan } from "../src/lib/types";
import { buildUpgradeBlock } from "../src/lib/usage";

const dirs: string[] = [];
const NOW = new Date("2026-12-10T00:00:00.000Z");
const PERIOD = "2026-12";
const options = { appUrl: "https://tact.dev", now: NOW };
/** The drive, guardrails and access list sit outside the size budget: they are instructions, not knowledge. */
const extra = (run: { drive?: string; guard?: string[]; gather?: unknown; contract?: unknown; loop?: unknown; tokens?: unknown }) =>
  JSON.stringify({ drive: run.drive, guard: run.guard, gather: run.gather, contract: run.contract, loop: run.loop, tokens: run.tokens }).length;

const NEXT_QUICK = "Do the work, prove it with the check, then call finish with run, outcome and what you learned.";
const NEXT_JOB = "Do plan.first. After each step call next_step with plan.mission. When the mission is complete, call finish with run.";
/** En dashes and em dashes: never in a string an agent or a user reads. */
const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);
const NEXT_SETUP = "Once per client, call setup with your MCP servers, skills, plugins and connectors so start can route to them.";
const NEXT_ASK = "Ask the user what ask_first lists, in one message, before you change anything.";

beforeAll(() => {
  process.env.AUTH_SECRET = "run-test-secret-0123456789";
  process.env.API_KEY_PEPPER = "run-test-pepper-0123456789";
  delete process.env.ANTHROPIC_API_KEY;
});

beforeEach(() => resetRateLimits());

afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

async function freshStore(): Promise<LocalStore> {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-run-"));
  dirs.push(dir);
  return new LocalStore(dir);
}

/** finishRun for a run that is not recorded yet: the full report, never the "already recorded" reply. */
async function recordRun(...args: Parameters<typeof finishRun>) {
  const result = await finishRun(...args);
  if (!result.recorded) throw new Error("This run was already recorded.");
  return result;
}

const BUG = "fix the stripe webhook bug in checkout";
const PAGE = "build a landing page for my coffee app";
const MIGRATION = "add a postgres migration for the users table";

const SETUP = {
  client: "claude-code",
  mcp_servers: [
    { name: "Supabase", tools: ["execute_sql", "list_tables"] },
    { name: "Neon", description: "Serverless Postgres" },
    { name: "Stripe" },
  ],
  skills: [{ name: "systematic-debugging", description: "Use when encountering any bug, test failure or unexpected behaviour" }],
};

/** A run that is done and checked: a win needs evidence. */
const finished = (run: string, extra: Record<string, unknown> = {}) => ({
  run,
  outcome: "done" as const,
  summary: "The webhook now verifies the raw body",
  evidence: { tests: "passed" as const },
  ...extra,
});

describe("start", () => {
  it("answers a short single task with a three-step plan", async () => {
    const s = await freshStore();
    const run = await startRun(s, "u1", "pro", { request: BUG }, options);

    expect(run.status).toBe("ready");
    expect(run.understood).toEqual({ kind: "bugfix", size: "quick", goal: BUG });
    expect(run.run.startsWith("r1.")).toBe(true);
    expect(run.run_id).toMatch(/^[a-z0-9]{8}$/);
    expect(run.plan.steps.map((step) => step.n)).toEqual([1, 2, 3]);
    expect(run.plan.steps[2].do).toContain("Call finish");
    expect(run.plan.mission).toBeUndefined();
    expect(run.plan.first).toBeUndefined();
    expect(run.done_when).toHaveLength(3);
    expect(run.brief).toContain(`The job: ${BUG}.`);
    expect(run.brief).toContain("First: reproduce the bug");
    expect(run.use.tact).toEqual([]);
    expect(run.next).toBe(`${NEXT_QUICK} ${NEXT_SETUP}`);
  });

  it("tells every run to keep going, and asks for marketing access up front in one go", async () => {
    const s = await freshStore();
    const run = await startRun(s, "u1", "pro", { request: "I need marketing done for the launch: post on X and LinkedIn and email the waitlist" }, options);
    expect(run.drive).toContain("Keep going until done_when holds");
    expect(run.drive).toContain("all of it in one message");
    expect(run.gather?.ask.map((entry) => entry.need)).toEqual([
      expect.stringContaining("social accounts"),
      expect.stringContaining("email sending account"),
      expect.stringContaining("launch sites"),
    ]);
    expect(run.brief).toContain("ask for all of gather.ask in one message now");
    expect(run.next.startsWith("Ask the user for everything under gather.ask in one message now")).toBe(true);
  });

  it("uses a connected tool instead of asking for that access", async () => {
    const s = await freshStore();
    await syncSetup(s, "u1", "pro", SETUP, options);
    const run = await startRun(s, "u1", "pro", { request: "set up stripe checkout for the pro plan and deploy it", client: "claude-code" }, options);
    expect(run.use.access).toEqual([{ need: "payments", use: "Stripe" }]);
    expect(run.gather?.ask.map((entry) => entry.need)).toEqual([expect.stringContaining("hosted")]);
  });

  it("starts with a campaign brief and requires authorization and proof on connected accounts", async () => {
    const s = await freshStore();
    await syncSetup(
      s,
      "u1",
      "pro",
      {
        client: "claude-code",
        connectors: [
          { name: "Windsor social", description: "Post to Instagram, LinkedIn, TikTok and YouTube" },
          { name: "Product Hunt", description: "Create and schedule launches" },
          { name: "Resend", description: "Send email" },
        ],
      },
      options,
    );
    const run = await startRun(s, "u1", "pro", { request: "I need marketing done: post on LinkedIn, email the list and launch on Product Hunt", client: "claude-code" }, options);
    expect(run.understood.kind).toBe("marketing");
    // The channel the request names leads; every skill is a marketing one.
    expect(run.use.skills[0].id).toBe("marketing.launch-email");
    for (const skill of run.use.skills) expect(skill.id.startsWith("marketing.") || skill.id.startsWith("growth.")).toBe(true);
    expect(run.use.access).toEqual([
      { need: "social", use: "Windsor social" },
      { need: "email", use: "Resend" },
      { need: "launch_sites", use: "Product Hunt" },
    ]);
    expect(run.gather?.ask.map((entry) => entry.need)).toEqual([expect.stringContaining("analytics account")]);
    expect(run.plan.steps[0].do).toContain("Define the audience, offer and goal");
    expect(run.done_when).toContain("External actions have exact approval and provider evidence or are clearly marked pending.");
  });

  it("runs an open goal as research, consensus, rules, access, a small run and review rounds, inside guardrails", async () => {
    const s = await freshStore();
    const run = await startRun(s, "u1", "pro", { request: "Tact, trade memecoins on Axiom for me and make money" }, options);
    expect(run.understood.kind).toBe("goal");
    // The first skill in full, the rest as titles loaded with get_skill when needed.
    expect([...run.use.skills, ...run.use.more_skills].slice(0, 3).map((skill) => skill.id)).toEqual(["trading.risk-limits", "trading.no-keys", "trading.token-safety"]);
    expect(run.plan.first?.do).toContain("at least 20 independent, recent sources");
    expect(run.plan.steps.map((step) => step.do).join(" ")).toContain("Build the consensus");
    expect(run.plan.steps.map((step) => step.check).join(" ")).toContain("the next round is running with one changed rule");
    expect(run.gather?.ask[0].need).toContain("never paste a seed phrase or private key");
    expect(run.gather?.ask[1].need).toContain("Browser control for your agent");
    expect(run.guard).toEqual(expect.arrayContaining([expect.stringContaining("Never ask for, store or type a seed phrase or private key")]));
    expect(run.brief).toContain("follow every line under guard");
  });

  it("uses an installed browser tool to work sites with no connector instead of asking for one", async () => {
    const s = await freshStore();
    await syncSetup(s, "u1", "pro", { client: "claude-code", mcp_servers: [{ name: "Claude in Chrome", description: "Control the user's browser" }] }, options);
    const run = await startRun(s, "u1", "pro", { request: "Tact, trade crypto for me", client: "claude-code" }, options);
    expect(run.use.access).toEqual([{ need: "browser", use: "Claude in Chrome" }]);
    expect(run.gather?.ask.map((entry) => entry.need)).toEqual([expect.stringContaining("Where to trade")]);
  });

  it("answers a check-in with what matters most now, ranked, and leaves itself out", async () => {
    const s = await freshStore();
    const fix = await startRun(s, "u1", "pro", { request: "fix the stripe webhook bug" }, options);
    await finishRun(s, "u1", "pro", { run: fix.run, outcome: "failed", summary: "The signing secret was missing" }, options);
    await startRun(s, "u1", "pro", { request: "get 100 paying customers for my app" }, options);
    await saveCheckpoint(s, "u1", { name: "pricing-page", goal: "Rebuild the pricing page", done: [], decisions: [], next: ["Write the hero"], files: [] }, NOW);
    await startRun(s, "u1", "pro", { request: "Tact, check in" }, options);
    const run = await startRun(s, "u1", "pro", { request: "Tact, check in" }, options);
    expect(run.check_in?.priorities.map((item) => [item.state, item.what])).toEqual([
      ["open", "get 100 paying customers for my app"],
      ["failed", "fix the stripe webhook bug"],
      ["saved", "Rebuild the pricing page"],
    ]);
    expect(run.check_in?.priorities[1].why).toContain("The signing secret was missing");
    expect(run.check_in?.routine).toContain("every few hours");
    expect(run.brief).toContain("This is a check-in: work check_in.priorities from the top, 3 items");
    expect(run.next.startsWith("Work check_in.priorities from the top")).toBe(true);
    expect(run.ask_first).toEqual([]);
  });

  it("does not treat a job that mentions priorities as a check-in", async () => {
    const s = await freshStore();
    const run = await startRun(s, "u1", "pro", { request: "add a priority field to the tasks table and sort the dashboard list by it, highest first, with a migration and tests for the new column" }, options);
    expect(run.check_in).toBeUndefined();
  });

  it("puts no guardrails on code that only mentions trades", async () => {
    const s = await freshStore();
    const run = await startRun(s, "u1", "pro", { request: "fix the trade history table bug" }, options);
    expect(run.understood.kind).toBe("bugfix");
    expect(run.guard).toBeUndefined();
  });

  it("asks for no accounts when the job is editing code", async () => {
    const s = await freshStore();
    const run = await startRun(s, "u1", "pro", { request: BUG }, options);
    expect(run.gather).toBeUndefined();
    expect(run.drive).toContain("Keep going");
  });

  it("opens a mission for a job and hands back its first step", async () => {
    const s = await freshStore();
    const run = await startRun(s, "u1", "pro", { request: PAGE }, options);

    expect(run.understood).toMatchObject({ kind: "build", size: "job" });
    // start has already picked the skills and tools, so the job begins at the step after that one.
    expect(run.plan.first?.number).toBe(2);
    expect(run.plan.first?.id).toBe("brief");
    expect(run.plan.steps).toHaveLength(run.plan.first!.of);
    expect(run.plan.steps[0]).toEqual({ n: 1, do: "Pick the skills and tools for the job.", check: "Done by start: they are listed under use." });
    expect(run.plan.steps.every((step) => step.do.length > 0 && step.check.length > 0)).toBe(true);
    expect(run.use.tact).toEqual(expect.arrayContaining(["design_page", "audit_page"]));
    expect(run.use.tact).not.toContain("find_skills");
    expect(run.brief).toContain("Start with plan.first and call next_step after each step.");
    // The product has no name yet, so the question comes before the work.
    expect(run.next).toBe(`${NEXT_ASK} ${NEXT_JOB} ${NEXT_SETUP}`);

    // The mission token is a real one: next_step moves it on.
    const moved = nextStep({ mission: run.plan.mission!, outcome: "done" });
    expect(moved.status).toBe("in_progress");
    expect(moved.step?.number).toBe(3);
  });

  it("sizes by depth, by chained work and by kind", async () => {
    const s = await freshStore();
    const size = async (input: Parameters<typeof startRun>[3]) => (await startRun(s, "u1", "pro", input, options)).understood.size;

    expect(await size({ request: PAGE, depth: "quick" })).toBe("quick");
    expect(await size({ request: "fix the typo in the footer" })).toBe("quick");
    expect(await size({ request: "fix the typo in the footer", depth: "full" })).toBe("job");
    expect(await size({ request: "fix the login bug and then add a regression test for it" })).toBe("job");
    expect(await size({ request: "fix the bug where the settings form loses the saved value after a reload when the user is on the second tab" })).toBe("quick");
    expect(await size({ request: "fix the bug where the settings form loses the saved value after a reload, write a test for it, and update the changelog" })).toBe("job");

    const overridden = await startRun(s, "u1", "pro", { request: "tidy the date helpers", kind: "refactor" }, options);
    expect(overridden.understood.kind).toBe("refactor");
    expect(overridden.done_when[0]).toContain("Behaviour is unchanged");
  });

  it("refuses input that is not a request", async () => {
    const s = await freshStore();
    await expect(startRun(s, "u1", "pro", { request: "ab" }, options)).rejects.toThrow();
    await expect(startRun(s, "u1", "pro", { request: BUG, kind: "teleport" as never }, options)).rejects.toThrow();
    await expect(startRun(s, "u1", "pro", { request: BUG, project: "../etc" }, options)).rejects.toThrow();
    expect(await listRuns(s, "u1")).toEqual([]);
  });

  it("always returns every rule and permission the user saved", async () => {
    const s = await freshStore();
    const rules = Array.from({ length: 22 }, (_, index) => `Rule ${index + 1}: never skip check number ${index + 1}`);
    for (const text of rules) await remember(s, "u1", "pro", { kind: "rule", text });
    await remember(s, "u1", "pro", { kind: "permission", text: "May run the tests and the build without asking" });
    await remember(s, "u1", "pro", { kind: "permission", text: "Ask before any push or deploy" });
    for (let index = 0; index < 30; index += 1) {
      await remember(s, "u1", "pro", { kind: "fact", text: `Fact ${index + 1} about the stripe webhook in checkout: ${"detail ".repeat(30)}` });
    }

    const run = await startRun(s, "u1", "pro", { request: BUG }, options);
    expect([...run.know.rules!].sort()).toEqual([...rules].sort());
    expect(run.know.permissions).toHaveLength(2);
    expect(run.know.total).toBe(54);
    expect(run.brief).toContain("22 rules from the user apply");
    // The rest shares what is left, and the whole response still fits.
    expect((run.know.facts ?? []).length).toBeLessThanOrEqual(3);
    expect(JSON.stringify(run).length).toBeLessThanOrEqual(6000 + extra(run));
  });

  it("stays inside the size budget when memory is large, without cutting a rule", async () => {
    const s = await freshStore();
    await remember(s, "u1", "pro", { kind: "rule", text: "Never push to main without asking" });
    for (let index = 0; index < 14; index += 1) {
      await remember(s, "u1", "pro", { kind: "fact", text: `Fact ${index + 1} about the landing page and the stripe webhook: ${"long detail ".repeat(28)}` });
    }

    const quick = await startRun(s, "u1", "pro", { request: BUG }, options);
    expect(JSON.stringify(quick).length).toBeLessThanOrEqual(6000 + extra(quick));
    expect(quick.know.rules).toEqual(["Never push to main without asking"]);
    expect(quick.know.total).toBe(15);
    expect(quick.use.skills.length).toBeGreaterThanOrEqual(1);

    const job = await startRun(s, "u1", "pro", { request: PAGE }, options);
    expect(job.understood.size).toBe("job");
    expect(JSON.stringify(job).length).toBeLessThanOrEqual(10_000 + extra(job));
    expect(job.know.rules).toEqual(["Never push to main without asking"]);
    expect(job.plan.mission).toBeDefined();
  });

  it("puts a problem that came back in front of everything else it knows", async () => {
    const s = await freshStore();
    const problem = { what: "The webhook signature check failed", cause: "the body was parsed as JSON first", fix: "read the raw body before verifying" };
    await learnLesson(s, "u1", "pro", { ...problem, now: NOW });
    await learnLesson(s, "u1", "pro", { ...problem, now: NOW });
    await learnLesson(s, "u1", "pro", { what: "The date picker breaks in Safari", fix: "use the native input", now: NOW });

    const run = await startRun(s, "u1", "pro", { request: BUG }, options);
    expect(run.know.traps).toEqual([
      "When the webhook signature check failed: the body was parsed as JSON first. Fix: read the raw body before verifying (seen 2 times)",
    ]);
    // A lesson about something else is not sent along to fill the room.
    expect(run.know.lessons).toBeUndefined();
    expect(run.brief).toContain("1 known trap from earlier runs: read know.traps before you start.");
  });

  it("keeps a project's memory to that project", async () => {
    const s = await freshStore();
    await remember(s, "u1", "pro", { kind: "rule", text: "Use pnpm in the billing API", scope: "billing-api" });
    await remember(s, "u1", "pro", { kind: "rule", text: "Never push to main without asking" });

    const billing = await startRun(s, "u1", "pro", { request: BUG, project: "billing-api" }, options);
    expect(billing.know.rules).toEqual(expect.arrayContaining(["Use pnpm in the billing API", "Never push to main without asking"]));
    const site = await startRun(s, "u1", "pro", { request: BUG, project: "marketing-site" }, options);
    expect(site.know.rules).toEqual(["Never push to main without asking"]);
  });

  it("routes the request to what the agent has installed", async () => {
    const s = await freshStore();
    await syncSetup(s, "u1", "pro", SETUP, options);
    const run = await startRun(s, "u1", "pro", { request: BUG, client: "claude-code" }, options);

    expect(run.use.yours).toEqual([{ name: "Stripe", type: "mcp_server", for: "Payments", why: "the request mentions stripe" }]);
    expect(run.use.your_skills).toEqual([{ name: "systematic-debugging", why: expect.stringContaining("bug") }]);
    expect(run.use.missing).toEqual([]);
    expect(run.setup).toEqual({ synced: true, client: "claude-code", items: 4, age_days: 0 });
    // The brief points at the field. The skill's name is the agent's own text and stays out of the instruction.
    expect(run.brief).toContain("One of your own installed skills fits: use the first one under use.your_skills.");
    expect(run.brief).not.toContain("systematic-debugging");
    expect(run.next).toBe(NEXT_QUICK);
  });

  it("names a capability nothing installed provides, with the search that finds one", async () => {
    const s = await freshStore();
    await syncSetup(s, "u1", "pro", SETUP, options);
    const run = await startRun(s, "u1", "pro", { request: "deploy the api to vercel" }, options);
    expect(run.use.missing).toEqual([
      { capability: "deploy", label: "Hosting and deploys", why: "the request mentions deploy", find: { tool: "find_mcp_servers", query: "deploy" } },
    ]);

    // With no setup synced there is nothing to compare against, so nothing is called missing.
    const unsynced = await startRun(s, "u2", "pro", { request: "deploy the api to vercel" }, options);
    expect(unsynced.use.missing).toEqual([]);
    expect(unsynced.setup).toEqual({ synced: false, next: "Call setup once with your MCP servers, skills, plugins and connectors." });
  });

  it("suggests skills written for the kind of work", async () => {
    const s = await freshStore();
    const bug = await startRun(s, "u1", "pro", { request: BUG }, options);
    // One skill in full; the others as titles, so start stays small.
    expect(bug.use.skills).toHaveLength(1);
    expect(bug.use.more_skills.length).toBeGreaterThanOrEqual(2);
    expect(bug.use.skills[0].id.startsWith("debug.")).toBe(true);
    for (const skill of bug.use.skills) {
      expect(skill.source).toBe("tact");
      expect(skill.steps.length).toBeGreaterThan(0);
      expect(skill.check.length).toBeGreaterThan(5);
    }
    const bugIds = [...bug.use.skills, ...bug.use.more_skills].map((skill) => skill.id);
    expect(bugIds.some((id) => id.startsWith("page.") || id.startsWith("section."))).toBe(false);

    const page = await startRun(s, "u1", "pro", { request: PAGE }, options);
    const pageIds = [...page.use.skills, ...page.use.more_skills].map((skill) => skill.id);
    expect(pageIds.some((id) => /^(?:debug|code|test|review|git|ops)\./.test(id))).toBe(false);
    expect(page.use.more_skills.length).toBeLessThanOrEqual(4);
  });

  it("asks the user only when something is really missing", async () => {
    const s = await freshStore();
    expect((await startRun(s, "u1", "pro", { request: BUG }, options)).ask_first).toEqual([]);
    // Short and clear asks nothing: the kind of work is known, and the agent has the conversation.
    expect((await startRun(s, "u1", "pro", { request: "fix it" }, options)).ask_first).toEqual([]);
    expect((await startRun(s, "u1", "pro", { request: "deploy this" }, options)).ask_first).toEqual([]);
    // Short, and no telling what kind of work it is: that is the one case where length asks.
    expect((await startRun(s, "u1", "pro", { request: "sort it out" }, options)).ask_first).toEqual([
      "What result do you want? The request is too short to act on safely.",
    ]);
    expect((await startRun(s, "u1", "pro", { request: "sort it out", context: "The failing import in src/app/page.tsx" }, options)).ask_first).toEqual([]);

    expect((await startRun(s, "u1", "pro", { request: PAGE }, options)).ask_first).toEqual(["What is the product called, and who is it for?"]);
    await remember(s, "u1", "pro", { kind: "brand", text: "The product is Brewly, a coffee subscription for home baristas" });
    const known = await startRun(s, "u1", "pro", { request: PAGE }, options);
    expect(known.ask_first).toEqual([]);
    expect(known.know.brand).toEqual(["The product is Brewly, a coffee subscription for home baristas"]);
  });

  it("logs the run, and keeps the plan's number of them", async () => {
    const s = await freshStore();
    const run = await startRun(s, "u1", "free", { request: BUG, client: "claude-code", project: "billing-api" }, options);
    expect(run.record).toBeUndefined();
    expect(await listRuns(s, "u1")).toEqual([
      {
        id: run.run_id,
        goal: BUG,
        kind: "bugfix",
        scope: "billing-api",
        client: "claude-code",
        size: "quick",
        started_at: NOW.toISOString(),
        skills: [...run.use.skills, ...run.use.more_skills].slice(0, 3).map((skill) => skill.id),
        offered: [...run.use.skills, ...run.use.more_skills].slice(0, 3).map((skill) => skill.id),
        tokens: run.tokens,
      },
    ]);
    expect(runRecord(await listRuns(s, "u1"))).toEqual({ runs: 0, done: 0, partial: 0, failed: 0, done_rate: 0 });

    for (let index = 0; index < 22; index += 1) await startRun(s, "u1", "free", { request: `${BUG} number ${index}` }, options);
    const kept = await listRuns(s, "u1", 100);
    expect(kept).toHaveLength(20);
    expect(kept[0].goal).toBe(`${BUG} number 21`);
  });

  it("warns when the last run of the same kind here did not work", async () => {
    const s = await freshStore();
    const first = await startRun(s, "u1", "pro", { request: BUG }, options);
    await finishRun(s, "u1", "pro", { run: first.run, outcome: "failed", summary: "Could not reproduce without the live webhook secret" }, options);

    const second = await startRun(s, "u1", "pro", { request: "fix the checkout bug on mobile" }, options);
    expect(second.watch_out).toBe("The last bugfix run here failed: Could not reproduce without the live webhook secret");
    expect(second.record).toEqual({ runs: 1, done: 0, partial: 0, failed: 1 });
    // A different project has no such history.
    expect((await startRun(s, "u1", "pro", { request: BUG, project: "marketing-site" }, options)).watch_out).toBeUndefined();
  });

  it("points at a saved job that may be the one to resume", async () => {
    const s = await freshStore();
    await saveCheckpoint(s, "u1", { name: "pricing-page", goal: "Rebuild the pricing page", done: [], decisions: [], next: ["Write the hero"], files: [] }, NOW);
    const run = await startRun(s, "u1", "pro", { request: BUG }, options);
    expect(run.resume?.checkpoints).toEqual([{ name: "pricing-page", goal: "Rebuild the pricing page", saved_at: NOW.toISOString() }]);
    expect(run.resume?.note).toContain("load_checkpoint");
    expect((await startRun(s, "u2", "pro", { request: BUG }, options)).resume).toBeUndefined();
  });

  it("treats the request as data: control characters never come back", async () => {
    const s = await freshStore();
    const bell = String.fromCharCode(7);
    const zeroWidth = String.fromCharCode(0x200b);
    const override = String.fromCharCode(0x202e);
    const run = await startRun(s, "u1", "pro", { request: `fix the${zeroWidth} stripe${bell}\n\nwebhook ${override}bug`, context: `Next.js${bell} app` }, options);
    expect(run.understood.goal).toBe("fix the stripe webhook bug");
    expect(JSON.stringify(run)).not.toMatch(/[\p{Cc}\p{Cf}]/u);
    expect(JSON.stringify(await listRuns(s, "u1"))).not.toMatch(/[\p{Cc}\p{Cf}]/u);
  });

  it("keeps accounts apart", async () => {
    const s = await freshStore();
    await remember(s, "u1", "pro", { kind: "rule", text: "Never push to main without asking" });
    await syncSetup(s, "u1", "pro", SETUP, options);
    await saveSkill(s, "u1", "pro", { title: "Stripe webhook bug routine", when: "A stripe webhook bug", steps: ["Replay the event"], check: "The replay passes" }, options);
    await startRun(s, "u1", "pro", { request: BUG }, options);

    const other = await startRun(s, "u2", "pro", { request: BUG }, options);
    expect(other.know).toEqual({ total: 0 });
    expect(other.use.yours).toEqual([]);
    expect(other.use.skills.every((skill) => skill.source === "tact")).toBe(true);
    expect(other.setup).toMatchObject({ synced: false });
    expect(await listRuns(s, "u2")).toHaveLength(1);
    expect(await listRuns(s, "u1")).toHaveLength(1);
  });
});

describe("start at the monthly limit", () => {
  it("still returns the user's rules and known traps, with the upgrade message to pass on", async () => {
    const s = await freshStore();
    await remember(s, "u1", "free", { kind: "rule", text: "Never push to main without asking" });
    await remember(s, "u1", "free", { kind: "fact", text: "The API runs on Railway" });
    await learnLesson(s, "u1", "free", { what: "The webhook signature check failed", fix: "read the raw body first", now: NOW });
    await learnLesson(s, "u1", "free", { what: "The webhook signature check failed", now: NOW });
    const upgrade = buildUpgradeBlock({ plan: "free", used: 50, limit: 50, period: PERIOD, appUrl: "https://tact.dev", tool: "start" });

    const limited = await limitedRun(s, "u1", { request: BUG }, upgrade);
    expect(limited.status).toBe("limited");
    expect(limited.understood).toEqual({ kind: "bugfix", size: "quick", goal: BUG });
    expect(limited.know).toEqual({
      rules: ["Never push to main without asking"],
      traps: ["When the webhook signature check failed. Fix: read the raw body first (seen 2 times)"],
    });
    expect(limited.upgrade.url).toBe("https://tact.dev/pricing?buy=pro");
    expect(limited.next).toBe(`Follow the rules above. Tell the user, in these words: ${upgrade.message}`);
    expect(limited).not.toHaveProperty("run");
    expect(await listRuns(s, "u1")).toEqual([]);
  });
});

describe("finish", () => {
  it("counts a verified run as a win, once", async () => {
    const s = await freshStore();
    const run = await startRun(s, "u1", "pro", { request: BUG }, options);
    const input = finished(run.run, { skills_used: ["debug.cause-first", "not.a.skill"], evidence: { tests: "passed", proof: "npm test: 212 passed" } });

    const done = await recordRun(s, "u1", "pro", input, options);
    expect(done).toMatchObject({
      recorded: true,
      run_id: run.run_id,
      outcome: "done",
      verified: true,
      learned: [],
      repeat_problems: [],
      skills: { counted: ["debug.cause-first"], as: "win" },
      tools: { counted: [] },
      record: { runs: 1, done: 1, partial: 0, failed: 0, done_rate: 1 },
      memory: { count: 0, limit: 300 },
      next: "Tell the user what changed and what you verified. If they correct it in this chat, fix it and call finish again with the same run and user_feedback: no new start.",
    });
    expect((await readAccountSkillStats(s, "u1"))["debug.cause-first"]).toEqual({ wins: 1, losses: 0 });
    expect((await readSkillStats(s))["debug.cause-first"]).toEqual({ wins: 1, losses: 0 });

    const [entry] = await listRuns(s, "u1");
    expect(entry).toMatchObject({ id: run.run_id, outcome: "done", finished_at: NOW.toISOString(), evidence_reported: true, summary: "The webhook now verifies the raw body", skills: ["debug.cause-first", "not.a.skill"] });

    // The same call again, and a call that now claims another outcome: nothing is counted twice or rewritten.
    const again = await finishRun(s, "u1", "pro", input, options);
    expect(again).toEqual({
      recorded: false,
      already: true,
      run_id: run.run_id,
      outcome: "done",
      record: { runs: 1, done: 1, partial: 0, failed: 0, done_rate: 1 },
      next: "This run was already recorded. Nothing was counted twice.",
    });
    const changed = await finishRun(s, "u1", "pro", { ...input, outcome: "failed", problems: [{ what: "It did not work after all" }] }, options);
    expect(changed).toMatchObject({ recorded: false, already: true, outcome: "done" });
    expect((await readAccountSkillStats(s, "u1"))["debug.cause-first"]).toEqual({ wins: 1, losses: 0 });
    expect(await readMemories(s, "u1")).toEqual([]);
    expect(await listRuns(s, "u1")).toHaveLength(1);
    expect(evidenceBackedRunCount(await listRuns(s, "u1"))).toBe(1);
  });

  it("does not count a win the evidence contradicts", async () => {
    const s = await freshStore();
    const finish = async (extra: Record<string, unknown>) => {
      const run = await startRun(s, "u1", "pro", { request: BUG }, options);
      return finishRun(s, "u1", "pro", finished(run.run, { skills_used: ["debug.reproduce"], ...extra }), options);
    };

    expect(await finish({ evidence: { tests: "failed" } })).toMatchObject({ verified: false, skills: { counted: ["debug.reproduce"], as: "loss" } });
    expect(await finish({ evidence: { grade: "C" } })).toMatchObject({ verified: false, skills: { as: "loss" } });
    expect(await finish({ evidence: { verdict: "regressed" } })).toMatchObject({ verified: false, skills: { as: "loss" } });
    expect(await finish({ outcome: "failed" })).toMatchObject({ verified: false, skills: { as: "loss" } });
    expect((await readAccountSkillStats(s, "u1"))["debug.reproduce"]).toEqual({ wins: 0, losses: 4 });

    // A run left partial or dropped says nothing about the skill.
    expect(await finish({ outcome: "partial" })).toMatchObject({ verified: false, skills: { counted: [], as: "none" } });
    expect(await finish({ outcome: "abandoned" })).toMatchObject({ verified: false, skills: { counted: [], as: "none" } });
    expect((await readAccountSkillStats(s, "u1"))["debug.reproduce"]).toEqual({ wins: 0, losses: 4 });

    expect(await finish({ evidence: { tests: "passed", grade: "B", verdict: "unchanged" } })).toMatchObject({ verified: true, skills: { as: "win" } });
    expect(await finish({ evidence: { proof: "npm test: 212 passed" } })).toMatchObject({ verified: true, skills: { as: "win" } });
    expect((await readAccountSkillStats(s, "u1"))["debug.reproduce"]).toEqual({ wins: 2, losses: 4 });

    // "Done" with nothing to show for it is recorded, and credits nothing either way.
    const bare = await finish({ evidence: undefined, tools_used: ["Stripe"] });
    expect(bare).toMatchObject({ recorded: true, outcome: "done", verified: false, skills: { counted: [], as: "none" } });
    expect(bare.next).toBe(
      "Tell the user what changed and that no check was run. Do not call it verified. Next time pass evidence to finish: the command you ran and what it printed.",
    );
    expect(await finish({ evidence: { proof: "ok" } })).toMatchObject({ verified: false, skills: { as: "none" } });
    expect((await readAccountSkillStats(s, "u1"))["debug.reproduce"]).toEqual({ wins: 2, losses: 4 });
    expect(evidenceBackedRunCount(await listRuns(s, "u1"))).toBe(2);
  });

  it("counts only the skills the agent says it followed", async () => {
    const s = await freshStore();
    const run = await startRun(s, "u1", "pro", { request: BUG }, options);
    expect(run.use.skills.length).toBeGreaterThan(0);
    const done = await recordRun(s, "u1", "pro", finished(run.run), options);
    expect(done.skills).toEqual({ counted: [], as: "none" });
    expect(await readAccountSkillStats(s, "u1")).toEqual({});
  });

  it("keeps a problem and its fix as a lesson", async () => {
    const s = await freshStore();
    const run = await startRun(s, "u1", "pro", { request: BUG, project: "billing-api" }, options);
    const done = await recordRun(
      s,
      "u1",
      "pro",
      finished(run.run, {
        problems: [
          { what: "The webhook signature check failed", cause: "the body was parsed as JSON first", fix: "read the raw body before verifying" },
          { what: "Safari drops the session cookie" },
        ],
      }),
      options,
    );

    expect(done.learned.map((item) => ({ type: item.type, text: item.text }))).toEqual([
      { type: "lesson", text: "When the webhook signature check failed: the body was parsed as JSON first. Fix: read the raw body before verifying" },
      { type: "lesson", text: "Unsolved: Safari drops the session cookie." },
    ]);
    expect(done.repeat_problems).toEqual([]);
    expect(done.memory).toEqual({ count: 2, limit: 300 });

    const stored = await readMemories(s, "u1");
    expect(stored.map((memory) => ({ kind: memory.kind, scope: memory.scope, source: memory.source }))).toEqual([
      { kind: "lesson", scope: "billing-api", source: "run" },
      { kind: "lesson", scope: "billing-api", source: "run" },
    ]);
  });

  it("counts a problem that comes back, and the next start leads with it", async () => {
    const s = await freshStore();
    const first = await startRun(s, "u1", "pro", { request: BUG }, options);
    const once = await recordRun(s, "u1", "pro", finished(first.run, { outcome: "failed", problems: [{ what: "The webhook signature check failed" }] }), options);
    expect(once.learned).toHaveLength(1);
    expect(once.next).not.toContain("make it a rule");

    const second = await startRun(s, "u1", "pro", { request: BUG }, options);
    expect(second.know.traps).toBeUndefined();
    expect(second.know.lessons).toEqual(["Unsolved: The webhook signature check failed."]);

    const twice = await recordRun(
      s,
      "u1",
      "pro",
      finished(second.run, {
        problems: [{ what: "The webhook signature check failed", cause: "the body was parsed as JSON first", fix: "Read the raw body before verifying." }],
      }),
      options,
    );
    const solved = "When the webhook signature check failed: the body was parsed as JSON first. Fix: Read the raw body before verifying";
    expect(twice.learned).toEqual([]);
    expect(twice.repeat_problems).toEqual([
      { text: solved, seen: 2, suggest_rule: "When the webhook signature check failed: always read the raw body before verifying." },
    ]);
    expect(twice.next).toContain("This problem has now happened 2 times: ask the user whether to make it a rule.");
    expect(await readMemories(s, "u1")).toHaveLength(1);

    // The trap is for work it is about: a changelog entry has nothing to do with it.
    const other = await startRun(s, "u1", "pro", { request: "add a changelog entry for the release" }, options);
    expect(other.know.traps).toBeUndefined();
    const third = await startRun(s, "u1", "pro", { request: "verify the webhook signature on refunds too" }, options);
    expect(third.know.traps).toEqual([`${solved} (seen 2 times)`]);
    expect(third.know.lessons).toBeUndefined();
    expect(third.brief).toContain("1 known trap");

    // Reported a third time with no cause or fix: still the same problem, and the fix that is known is kept.
    const again = await recordRun(s, "u1", "pro", finished(third.run, { outcome: "partial", problems: [{ what: "The webhook signature check failed" }] }), options);
    expect(again.repeat_problems).toEqual([
      { text: solved, seen: 3, suggest_rule: "When the webhook signature check failed: always read the raw body before verifying." },
    ]);
  });

  it("drops a resolved problem from the traps and asks for no rule", async () => {
    const s = await freshStore();
    const what = "The webhook signature check failed";
    const fix = "Read the raw body before verifying.";
    for (let i = 0; i < 2; i += 1) {
      const run = await startRun(s, "u1", "pro", { request: BUG }, options);
      await recordRun(s, "u1", "pro", finished(run.run, { problems: [{ what, fix }] }), options);
    }
    const before = await startRun(s, "u1", "pro", { request: BUG }, options);
    expect(before.know.traps).toHaveLength(1);
    const done = await recordRun(s, "u1", "pro", finished(before.run, { problems: [{ what, fix, resolved: true }] }), options);
    expect(done.repeat_problems).toEqual([]);
    expect(done.next).not.toContain("make it a rule");
    const after = await startRun(s, "u1", "pro", { request: BUG }, options);
    expect(after.know.traps).toBeUndefined();
  });

  it("shows one memory once when it was saved twice in other words", async () => {
    const s = await freshStore();
    await remember(s, "u1", "pro", { kind: "rule", text: "Build things that actually work in production, not demos." });
    await learnLesson(s, "u1", "pro", { what: "placeholder so memory is not empty" });
    // Stored before deduping existed: both are in the store.
    const raw = await readMemories(s, "u1");
    raw.unshift({ id: "dup1", kind: "preference", text: "Build things that actually work, no demos", scope: "global", source: "user", created_at: new Date().toISOString() });
    await s.cacheSet({ key: "mem:v1:u1", tool: "memory", output: raw, ttlSeconds: 3600 });
    const run = await startRun(s, "u1", "pro", { request: BUG }, options);
    expect(run.know.rules).toEqual(["Build things that actually work in production, not demos."]);
    expect(run.know.preferences ?? []).not.toContain("Build things that actually work, no demos");
  });

  it("keeps the fuller wording when two memories say the same thing", async () => {
    const s = await freshStore();
    await remember(s, "u1", "pro", { kind: "preference", text: "Do the work without asking questions; keep replies short and direct." });
    const raw = await readMemories(s, "u1");
    raw.unshift({ id: "dup2", kind: "preference", text: "Do it without asking questions", scope: "global", source: "user", created_at: new Date().toISOString() });
    await s.cacheSet({ key: "mem:v1:u1", tool: "memory", output: raw, ttlSeconds: 3600 });
    const run = await startRun(s, "u1", "pro", { request: BUG }, options);
    expect(run.know.preferences).toEqual(["Do the work without asking questions; keep replies short and direct."]);
  });

  it("suggests stopping when a problem keeps coming back with no known fix", async () => {
    const s = await freshStore();
    const problems = [{ what: "The preview deploy times out" }];
    const first = await startRun(s, "u1", "pro", { request: BUG }, options);
    await finishRun(s, "u1", "pro", finished(first.run, { outcome: "failed", problems }), options);
    const second = await startRun(s, "u1", "pro", { request: BUG }, options);
    const twice = await recordRun(s, "u1", "pro", finished(second.run, { outcome: "failed", problems }), options);
    expect(twice.repeat_problems[0].suggest_rule).toBe("When the preview deploy times out: stop and tell the user. No fix is known yet.");
  });

  it("keeps the same symptom with a different cause as a lesson of its own", async () => {
    const s = await freshStore();
    const first = await startRun(s, "u1", "pro", { request: BUG }, options);
    await finishRun(s, "u1", "pro", finished(first.run, { problems: [{ what: "The build fails", cause: "an env var was missing on the server", fix: "add it to the deploy settings" }] }), options);
    const second = await startRun(s, "u1", "pro", { request: BUG }, options);
    const done = await recordRun(s, "u1", "pro", finished(second.run, { problems: [{ what: "The build fails", cause: "a type error in the invoice route", fix: "run the typecheck before pushing" }] }), options);
    expect(done.repeat_problems).toEqual([]);
    expect(done.learned).toHaveLength(1);
    expect(await readMemories(s, "u1")).toHaveLength(2);
  });

  it("keeps what the user corrected, and the next start returns it", async () => {
    const s = await freshStore();
    const first = await startRun(s, "u1", "pro", { request: BUG, project: "billing-api" }, options);
    const done = await recordRun(s, "u1", "pro", finished(first.run, { user_feedback: ["Use pnpm, never npm, in this repo"] }), options);
    expect(done.learned.map((item) => ({ type: item.type, text: item.text }))).toEqual([{ type: "preference", text: "Use pnpm, never npm, in this repo" }]);
    expect((await readMemories(s, "u1"))[0]).toMatchObject({ kind: "preference", scope: "billing-api", source: "user" });

    const second = await startRun(s, "u1", "pro", { request: "add dark mode to the settings screen", project: "billing-api" }, options);
    expect(second.know.preferences).toEqual(["Use pnpm, never npm, in this repo"]);
    expect((await startRun(s, "u1", "pro", { request: BUG, project: "marketing-site" }, options)).know.preferences).toBeUndefined();

    // The same correction again is not learned twice.
    const third = await recordRun(s, "u1", "pro", finished(second.run, { user_feedback: ["use pnpm, never npm, in this repo."] }), options);
    expect(third.learned).toEqual([]);
    expect(await readMemories(s, "u1")).toHaveLength(1);
  });

  it("says so when memory is full and the correction could not be kept", async () => {
    const s = await freshStore();
    for (let index = 0; index < 25; index += 1) await remember(s, "u1", "free", { kind: "fact", text: `Fact number ${index + 1} about the project` });
    const run = await startRun(s, "u1", "free", { request: BUG }, options);
    const done = await recordRun(s, "u1", "free", finished(run.run, { user_feedback: ["Use pnpm, never npm, in this repo"] }), options);
    expect(done.learned).toEqual([]);
    expect(done.memory).toMatchObject({ count: 25, limit: 25, note: expect.stringContaining("https://tact.dev/pricing?buy=pro") });
  });

  it("changes which installed item the next start prefers", async () => {
    const s = await freshStore();
    await syncSetup(s, "u1", "pro", SETUP, options);
    const database = (run: Awaited<ReturnType<typeof startRun>>) => run.use.yours.find((item) => item.for === "Database")?.name;

    const first = await startRun(s, "u1", "pro", { request: MIGRATION, client: "claude-code" }, options);
    expect(database(first)).toBe("Supabase");

    const done = await recordRun(s, "u1", "pro", finished(first.run, { tools_used: ["neon", "Not Installed"], evidence: { tests: "passed" } }), options);
    expect(done.tools).toEqual({ counted: ["Neon"] });
    expect((await readInventory(s, "u1")).clients["claude-code"].items.find((item) => item.name === "Neon")).toMatchObject({ uses: 1, wins: 1 });

    const second = await startRun(s, "u1", "pro", { request: MIGRATION, client: "claude-code" }, options);
    expect(database(second)).toBe("Neon");
  });

  it("names a drafted skill after the job, not the greeting around it", async () => {
    const s = await freshStore();
    const request = "Ok now try running tact improving tact with tact";
    const run = await startRun(s, "u1", "pro", { request, project: "tact" }, options);
    const done = await recordRun(
      s,
      "u1",
      "pro",
      { run: run.run, outcome: "done", summary: "Fixed it", worked: ["Pin each case in a test", "Deploy and re-run start"], evidence: { tests: "passed", proof: "vitest: all passed" } },
      options,
    );
    expect(done.skill_draft?.title).toBe("Running tact improving tact with tact");
    expect(done.skill_draft?.when).toBe(request);
  });

  it("drafts a skill from what worked on a verified run", async () => {
    const s = await freshStore();
    const request = "cut the 2.4 release of the billing API";
    const worked = ["Run the full test suite before tagging", "Write the changelog entry from the merged pull requests"];
    const run = await startRun(s, "u1", "pro", { request, project: "billing-api" }, options);
    const done = await recordRun(
      s,
      "u1",
      "pro",
      { run: run.run, outcome: "done", summary: "Released 2.4", worked, tools_used: ["GitHub"], evidence: { tests: "passed", proof: "gh release view v2.4: published" } },
      options,
    );

    expect(done.skill_draft).toEqual({ title: "Cut the 2.4 release of the billing API", when: request, steps: worked, check: "gh release view v2.4: published", scope: "billing-api", tools: ["GitHub"] });
    expect(done.skill_saved).toBeUndefined();
    expect(done.next).toBe("Tell the user what changed and what you verified. If they correct it in this chat, fix it and call finish again with the same run and user_feedback: no new start. This went well: call save_skill with skill_draft so it is reused.");
    expect(await listUserSkills(s, "u1")).toEqual([]);

    // The draft is exactly what save_skill takes.
    const saved = await saveSkill(s, "u1", "pro", done.skill_draft!, options);
    expect(saved).toMatchObject({ saved: true, id: "my.cut-the-2-4-release-of-the-billing-api" });
  });

  it("drafts nothing from a run that was not verified, has too little to go on, or already followed the user's own skill", async () => {
    const s = await freshStore();
    const worked = ["Run the full test suite before tagging", "Write the changelog entry from the merged pull requests"];
    const { id } = await saveSkill(s, "u1", "pro", { title: "Release routine", when: "Any release", steps: ["Tag it"], check: "The tag exists" }, options);
    const finish = async (extra: Record<string, unknown>) => {
      const run = await startRun(s, "u1", "pro", { request: "cut the 2.4 release of the billing API" }, options);
      return recordRun(s, "u1", "pro", { run: run.run, outcome: "done", summary: "Released 2.4", evidence: { tests: "passed" }, ...extra }, options);
    };

    expect((await finish({ worked, evidence: { tests: "failed" } })).skill_draft).toBeUndefined();
    expect((await finish({ worked, outcome: "partial" })).skill_draft).toBeUndefined();
    expect((await finish({ worked: [worked[0]] })).skill_draft).toBeUndefined();
    const own = await finish({ worked, skills_used: [id] });
    expect(own.skill_draft).toBeUndefined();
    expect(own.skills).toEqual({ counted: [id], as: "win" });
    expect((await listUserSkills(s, "u1"))[0]).toMatchObject({ uses: 1, wins: 1 });
  });

  it("saves the skill straight away when asked, and the next start hands it back first", async () => {
    const s = await freshStore();
    const request = "cut the 2.4 release of the billing API";
    const worked = ["Run the full test suite before tagging", "Write the changelog entry from the merged pull requests"];
    const run = await startRun(s, "u1", "pro", { request }, options);
    const done = await recordRun(s, "u1", "pro", { run: run.run, outcome: "done", summary: "Released 2.4", worked, evidence: { tests: "passed" }, save_as_skill: true }, options);

    expect(done.skill_saved).toMatchObject({ saved: true, id: "my.cut-the-2-4-release-of-the-billing-api", count: 1, limit: 100 });
    expect(done.skill_draft).toBeUndefined();
    expect(done.learned).toEqual([{ type: "skill", text: "Cut the 2.4 release of the billing API", id: "my.cut-the-2-4-release-of-the-billing-api" }]);
    expect(done.next).toBe("Tell the user what changed and what you verified. If they correct it in this chat, fix it and call finish again with the same run and user_feedback: no new start.");

    const next = await startRun(s, "u1", "pro", { request: "cut the 2.5 release of the billing API" }, options);
    expect(next.use.skills[0]).toMatchObject({ id: "my.cut-the-2-4-release-of-the-billing-api", source: "yours", steps: worked });
  });

  it("rejects a run value that did not come from start", async () => {
    const s = await freshStore();
    const forged = `r1.${Buffer.from(JSON.stringify({ v: 1, id: "../../etc", k: "bugfix", g: "x", p: "global", s: [], t: NOW.toISOString() })).toString("base64url")}`;
    const wrongShape = `r1.${Buffer.from(JSON.stringify({ v: 2, hello: "there" })).toString("base64url")}`;
    for (const run of ["nope", "r1.not-json-at-all", "m1.abcdef", forged, wrongShape]) {
      await expect(finishRun(s, "u1", "pro", finished(run), options), run).rejects.toMatchObject({
        code: "invalid_input",
        message: "run is not a value from start, or it is damaged. Pass the exact run value from start.",
      });
    }
    expect(await listRuns(s, "u1")).toEqual([]);
    expect(await readMemories(s, "u1")).toEqual([]);
  });

  it("records a run that fell out of the history from its token", async () => {
    const elsewhere = await freshStore();
    const run = await startRun(elsewhere, "u1", "pro", { request: BUG, project: "billing-api" }, options);

    const s = await freshStore();
    const done = await recordRun(s, "u1", "pro", finished(run.run), options);
    expect(done.recorded).toBe(true);
    expect(await listRuns(s, "u1")).toMatchObject([{ id: run.run_id, goal: BUG, kind: "bugfix", scope: "billing-api", outcome: "done" }]);
  });

  it("only ever writes to the caller's own account", async () => {
    const s = await freshStore();
    const run = await startRun(s, "u1", "pro", { request: BUG }, options);
    const done = await recordRun(s, "u2", "pro", finished(run.run, { problems: [{ what: "Something went wrong for the other account" }], skills_used: ["debug.cause-first"] }), options);

    expect(done.recorded).toBe(true);
    expect((await listRuns(s, "u1"))[0].finished_at).toBeUndefined();
    expect(await readMemories(s, "u1")).toEqual([]);
    expect(await readAccountSkillStats(s, "u1")).toEqual({});
    expect(await listRuns(s, "u2")).toHaveLength(1);
    expect(await readMemories(s, "u2")).toHaveLength(1);
  });
});

interface Payload {
  ok: boolean;
  error: { code: string; message: string };
  run: string;
  run_id: string;
  status: string;
  mission: string;
  know: { rules?: string[]; traps?: string[]; lessons?: string[]; preferences?: string[]; total?: number };
  use: { skills: { id: string; source: string }[]; yours: { name: string; for: string }[]; your_skills: { name: string }[] };
  usage: { plan: string; used: number; limit: number; remaining: number; unlimited?: boolean; notice?: string };
  upgrade: { url: string; message: string };
  [key: string]: unknown;
}

async function connect(store: LocalStore, context: { plan?: Plan; admin?: boolean } = {}) {
  const user = await store.upsertUser({ email: `run-${Math.random()}@example.com` });
  const server = createTactMcpServer({
    store,
    userId: user.id,
    apiKeyId: null,
    plan: context.plan ?? "free",
    admin: context.admin,
    appUrl: "https://tact.dev",
    now: NOW,
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "tact-run-test", version: "1.0.0" });
  await client.connect(clientTransport);
  return {
    client,
    userId: user.id,
    async call(name: string, args: Record<string, unknown>) {
      const result = await client.callTool({ name, arguments: args });
      const text = (result.content as { type: string; text?: string }[]).find((block) => block.type === "text")?.text ?? "";
      return { isError: result.isError === true, text, body: (text.startsWith("{") ? JSON.parse(text) : {}) as Payload };
    },
    async close() {
      await client.close();
      await server.close();
    },
  };
}

async function useCalls(store: LocalStore, userId: string, count: number) {
  for (let index = 0; index < count; index += 1) {
    await store.recordUsage({
      user_id: userId,
      api_key_id: null,
      tool: "pick_fonts",
      tokens_in: 0,
      tokens_out: 0,
      latency_ms: 1,
      cached: false,
      billable: true,
      period_month: PERIOD,
      created_at: NOW.toISOString(),
    });
  }
}

describe("the loop over MCP", () => {
  it("tells the agent to start and finish every task", async () => {
    const mine = await connect(await freshStore());
    try {
      const instructions = mine.client.getInstructions() ?? "";
      for (const word of ["start", "finish", "setup", "save_skill", "next_step"]) expect(instructions, word).toContain(word);
      expect(instructions).toContain('status "limited"');
      expect(instructions).not.toMatch(DASHES);

      const listed = await mine.client.listTools();
      expect(listed.tools.slice(0, 4).map((tool) => tool.name)).toEqual(["start", "finish", "setup", "save_skill"]);
      for (const tool of listed.tools.slice(0, 4)) expect(`${tool.title} ${tool.description}`).not.toMatch(DASHES);
    } finally {
      await mine.close();
    }
  });

  it("runs setup, start, finish and start again, and the second start is better informed", async () => {
    const store = await freshStore();
    const mine = await connect(store, { plan: "pro" });
    try {
      const setup = await mine.call("setup", SETUP);
      expect(setup.isError).toBe(false);
      expect(setup.body).toMatchObject({ ok: true, saved: true, client: "claude-code", counts: { mcp_servers: 3, skills: 1, plugins: 0, connectors: 0 } });
      expect((await mine.call("remember", { kind: "rule", text: "Never push to main without asking" })).body.saved).toBe(true);

      const request = "fix the bug in the postgres migration for the stripe invoices table";
      const first = await mine.call("start", { request, client: "claude-code", project: "billing-api" });
      expect(first.isError).toBe(false);
      expect(first.body).toMatchObject({ ok: true, status: "ready", understood: { kind: "bugfix", size: "quick" } });
      expect(first.body.know).toEqual({ rules: ["Never push to main without asking"], total: 1 });
      expect(first.body.use.yours.map((item) => `${item.for}: ${item.name}`)).toEqual(["Database: Supabase", "Payments: Stripe"]);
      expect(first.body.use.your_skills.map((skill) => skill.name)).toEqual(["systematic-debugging"]);
      expect(first.body).not.toHaveProperty("record");
      expect(first.body.setup).toMatchObject({ synced: true, client: "claude-code" });

      const followed = first.body.use.skills[0].id;
      const done = await mine.call("finish", {
        run: first.body.run,
        outcome: "done",
        summary: "The migration now creates the index before the constraint",
        worked: ["Reproduce on a copy of the table first", "Create the index before the constraint"],
        problems: [{ what: "The migration failed on the unique constraint", cause: "the index was created after the constraint", fix: "create the index first" }],
        user_feedback: ["Always write a down migration too"],
        skills_used: [followed],
        tools_used: ["Neon"],
        evidence: { tests: "passed", proof: "npm test: 48 passed" },
      });
      expect(done.isError).toBe(false);
      expect(done.body).toMatchObject({
        ok: true,
        recorded: true,
        run_id: first.body.run_id,
        verified: true,
        skills: { counted: [followed], as: "win" },
        tools: { counted: ["Neon"] },
        record: { runs: 1, done: 1 },
        memory: { count: 3, limit: 300 },
      });
      expect(done.body.skill_draft).toMatchObject({ steps: ["Reproduce on a copy of the table first", "Create the index before the constraint"], check: "npm test: 48 passed" });

      const second = await mine.call("start", { request, client: "claude-code", project: "billing-api" });
      expect(second.body.run_id).not.toBe(first.body.run_id);
      expect(second.body.know.rules).toEqual(["Never push to main without asking"]);
      expect(second.body.know.preferences).toEqual(["Always write a down migration too"]);
      expect(second.body.know.lessons).toEqual([
        "When the migration failed on the unique constraint: the index was created after the constraint. Fix: create the index first",
      ]);
      expect(second.body.know.total).toBe(3);
      expect(second.body.use.yours.map((item) => `${item.for}: ${item.name}`)).toEqual(["Database: Neon", "Payments: Stripe"]);
      expect(second.body.record).toEqual({ runs: 1, done: 1, partial: 0, failed: 0 });

      // finish twice over MCP is safe.
      const again = await mine.call("finish", { run: first.body.run, outcome: "done", summary: "Same run again" });
      expect(again.body).toMatchObject({ ok: true, recorded: false, already: true });

      // forget removes the setup, and start says so.
      expect((await mine.call("forget", { setup: "claude-code" })).body.setup).toMatchObject({ deleted: 1 });
      const third = await mine.call("start", { request, client: "claude-code", project: "billing-api" });
      expect(third.body.setup).toMatchObject({ synced: false });
      expect(third.body.use.yours).toEqual([]);
      // Memory was left alone by that forget call.
      expect(third.body.know.total).toBe(3);
    } finally {
      await mine.close();
    }
  });

  it("counts start as one call from the monthly quota, and nothing else in the loop", async () => {
    const store = await freshStore();
    const mine = await connect(store);
    try {
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(0);

      const first = await mine.call("start", { request: BUG });
      expect(first.body.usage).toMatchObject({ plan: "free", used: 1, limit: 50, remaining: 49 });
      expect(first.body.usage.notice).toBeUndefined();
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(1);

      await mine.call("setup", SETUP);
      await mine.call("finish", finished(first.body.run));
      await mine.call("save_skill", { title: "Stripe webhook bug routine", when: "A stripe webhook bug", steps: ["Replay the event"], check: "The replay passes" });
      await mine.call("find_skills", { query: "webhook" });
      await mine.call("remember", { kind: "rule", text: "Never push to main without asking" });
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(1);

      const second = await mine.call("start", { request: BUG });
      expect(second.body.usage).toMatchObject({ used: 2, remaining: 48 });
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(2);

      // A request that is refused costs nothing.
      expect((await mine.call("start", { request: BUG, project: "../etc" })).isError).toBe(true);
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(2);
    } finally {
      await mine.close();
    }
  });

  it("says how much of the month is used from 80 percent", async () => {
    const store = await freshStore();
    const mine = await connect(store);
    try {
      await useCalls(store, mine.userId, 38);
      expect((await mine.call("start", { request: BUG })).body.usage).toEqual({ plan: "free", used: 39, limit: 50, remaining: 11, resets_at: "2027-01-01T00:00:00.000Z" });
      expect((await mine.call("start", { request: BUG })).body.usage).toEqual({
        plan: "free",
        used: 40,
        limit: 50,
        remaining: 10,
        resets_at: "2027-01-01T00:00:00.000Z",
        notice: "40 of 50 calls used this month. Resets 2027-01-01.",
      });
    } finally {
      await mine.close();
    }
  });

  it("at the cap, returns the user's rules and the upgrade message instead of failing", async () => {
    const store = await freshStore();
    const mine = await connect(store);
    try {
      await mine.call("remember", { kind: "rule", text: "Never push to main without asking" });
      await mine.call("remember", { kind: "fact", text: "The API runs on Railway" });
      await useCalls(store, mine.userId, 50);

      const limited = await mine.call("start", { request: BUG });
      expect(limited.isError).toBe(false);
      expect(limited.body).toMatchObject({ ok: true, status: "limited", understood: { kind: "bugfix", goal: BUG } });
      expect(limited.body.know).toEqual({ rules: ["Never push to main without asking"] });
      expect(limited.body.upgrade.url).toBe("https://tact.dev/pricing?buy=pro");
      expect(limited.body.upgrade.message).toContain("$7");
      expect(limited.body.next).toBe(`Follow the rules above. Tell the user, in these words: ${limited.body.upgrade.message}`);
      expect(limited.body).not.toHaveProperty("run");
      expect(limited.body).not.toHaveProperty("plan");

      expect(await listRuns(store, mine.userId)).toEqual([]);
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(50);

      // The rest of the loop is not metered, so it still works at the cap.
      expect((await mine.call("remember", { kind: "rule", text: "Run the tests before saying done" })).body.saved).toBe(true);
      expect((await mine.call("setup", SETUP)).body.saved).toBe(true);
    } finally {
      await mine.close();
    }
  });

  it("does not meter an admin account", async () => {
    const store = await freshStore();
    const mine = await connect(store, { admin: true });
    try {
      await useCalls(store, mine.userId, 50);
      const run = await mine.call("start", { request: BUG });
      expect(run.body.status).toBe("ready");
      expect(run.body.usage).toMatchObject({ unlimited: true });
      expect(run.body.usage.notice).toBeUndefined();
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(50);
    } finally {
      await mine.close();
    }
  });

  it("sends a failed answer back for repair over MCP and accepts its revision", async () => {
    const mine = await connect(await freshStore());
    try {
      const start = await mine.call("start", { request: 'Write exactly 3 words. Include "Atlas".' });
      expect(start.body.response_checks).toHaveLength(2);
      const base = { run:start.body.run, outcome:"done", summary:"Wrote the tagline" };
      const failed = await mine.call("finish", { ...base, response_text:"Atlas" });
      expect(failed.body).toMatchObject({ recorded:false, response_check:{ status:"retry" } });
      const done = await mine.call("finish", { ...base, response_text:"Atlas launches tomorrow" });
      expect(done.body).toMatchObject({ recorded:true, verified:false, response_check:{ status:"pass" } });
    } finally {
      await mine.close();
    }
  });

  it("answers a damaged run value with a plain error", async () => {
    const mine = await connect(await freshStore());
    try {
      const result = await mine.call("finish", { run: "r1.broken", outcome: "done", summary: "It is done" });
      expect(result.isError).toBe(true);
      expect(result.body).toMatchObject({ ok: false, error: { code: "invalid_input", message: expect.stringContaining("run is not a value from start") } });
    } finally {
      await mine.close();
    }
  });

  it("keeps two accounts on one server apart", async () => {
    const store = await freshStore();
    const mine = await connect(store, { plan: "pro" });
    const theirs = await connect(store, { plan: "pro" });
    try {
      await mine.call("setup", SETUP);
      await mine.call("remember", { kind: "rule", text: "Never push to main without asking" });
      const run = await mine.call("start", { request: BUG });
      await mine.call("finish", finished(run.body.run, { problems: [{ what: "The webhook signature check failed" }], skills_used: ["debug.cause-first"] }));

      const other = await theirs.call("start", { request: BUG });
      expect(other.body.know).toEqual({ total: 0 });
      expect(other.body.use.yours).toEqual([]);
      expect(other.body.setup).toMatchObject({ synced: false });
      expect(other.body).not.toHaveProperty("record");
      expect((await theirs.call("setup", {})).body.counts).toEqual({ mcp_servers: 0, skills: 0, plugins: 0, connectors: 0 });
      expect(await readAccountSkillStats(store, theirs.userId)).toEqual({});
      expect(await readAccountSkillStats(store, mine.userId)).toEqual({ "debug.cause-first": { wins: 1, losses: 0 } });
    } finally {
      await mine.close();
      await theirs.close();
    }
  });
});

describe("next_step learning over MCP", () => {
  /** Walk an improve mission to its gated verify step: audit, research, fix. */
  async function atTheGate(mine: Awaited<ReturnType<typeof connect>>) {
    let token = (await mine.call("start_mission", { goal: "improve my pricing page", kind: "improve" })).body.mission;
    for (let step = 0; step < 3; step += 1) token = (await mine.call("next_step", { mission: token, outcome: "done" })).body.mission;
    return token;
  }

  it("records no win for a gated step reported done without evidence", async () => {
    const store = await freshStore();
    const mine = await connect(store, { plan: "pro" });
    try {
      const token = await atTheGate(mine);
      const claimed = await mine.call("next_step", { mission: token, outcome: "done", skills_used: ["design.contrast-pass"] });
      expect(claimed.body.status).toBe("retry");
      expect(claimed.body.learning).toEqual({ outcome: "done", recorded: [] });
      expect((await readSkillStats(store))["design.contrast-pass"]).toBeUndefined();
      expect(await readAccountSkillStats(store, mine.userId)).toEqual({});

      // Below the bar is still not a win.
      const low = await mine.call("next_step", { mission: claimed.body.mission, outcome: "done", skills_used: ["design.contrast-pass"], evidence: { grade: "C", score: 70 } });
      expect(low.body.status).toBe("retry");
      expect(low.body.learning).toEqual({ outcome: "done", recorded: [] });
      expect((await readSkillStats(store))["design.contrast-pass"]).toBeUndefined();

      const proven = await mine.call("next_step", { mission: low.body.mission, outcome: "done", skills_used: ["design.contrast-pass"], evidence: { grade: "B", score: 84 } });
      expect(proven.body.status).toBe("in_progress");
      expect(proven.body.learning).toEqual({ outcome: "done", recorded: ["design.contrast-pass"] });
      expect((await readSkillStats(store))["design.contrast-pass"]).toEqual({ wins: 1, losses: 0 });
      expect(await readAccountSkillStats(store, mine.userId)).toEqual({ "design.contrast-pass": { wins: 1, losses: 0 } });
    } finally {
      await mine.close();
    }
  });

  it("counts a failed step as a loss, and keeps what failed as a lesson that becomes a trap when it repeats", async () => {
    const store = await freshStore();
    const mine = await connect(store, { plan: "pro" });
    try {
      const started = await mine.call("start_mission", { goal: "improve my pricing page", kind: "improve" });
      const note = "The audit timed out on the pricing page";

      const failed = await mine.call("next_step", { mission: started.body.mission, outcome: "failed", note, skills_used: ["conversion.audit-loop"] });
      expect(failed.body.learning).toEqual({ outcome: "failed", recorded: ["conversion.audit-loop"] });
      expect(failed.body.lesson_saved).toContain("This is now in memory");
      expect(await readAccountSkillStats(store, mine.userId)).toEqual({ "conversion.audit-loop": { wins: 0, losses: 1 } });

      const again = await mine.call("next_step", { mission: failed.body.mission, outcome: "failed", note });
      expect(again.body.lesson_saved).toContain("This has now happened 2 times");

      const memories = await readMemories(store, mine.userId);
      expect(memories).toHaveLength(1);
      expect(memories[0]).toMatchObject({ kind: "lesson", source: "mission", seen: 2, text: `Unsolved: ${note}. Failed at the "audit" step of an improve job` });

      const run = await mine.call("start", { request: "improve my pricing page" });
      expect(run.body.know.traps).toEqual([`Unsolved: ${note}. Failed at the "audit" step of an improve job (seen 2 times)`]);
    } finally {
      await mine.close();
    }
  });
});

describe("start keeps context relevant to the job", () => {
  const project = "atlas-mcp";
  async function start(request: string, facts: string[]) {
    const store = await freshStore();
    for (const text of facts) await remember(store, "u", "pro", { kind: "fact", scope: project, text }, { ...options, source: "agent" });
    return startRun(store, "u", "pro", { request, project }, options);
  }

  it("starts a broad product improvement with a baseline, even without a kind override", async () => {
    const run = await start("Work on Atlas MCP and make it the greatest app of all time", []);
    expect(run.plan.first?.id).toBe("baseline");
    expect(run.plan.first?.do).toContain("contract.success_metric");
  });

  it("does not promote a past experiment into the product goal", async () => {
    const run = await start("improve Atlas MCP", ["Key number: one-word replies taken as the last job = 0"]);
    expect(run.contract.success_metric).toMatch(/counted before and after/);
    expect(run.know.facts ?? []).not.toContain("Key number: one-word replies taken as the last job = 0");
  });

  it("finds an older matching measurement ahead of the latest unrelated one", async () => {
    const run = await start("improve checkout speed", ["Key number: checkout latency (ms) = 480", "Key number: newsletter signups = 17"]);
    expect(run.contract.success_metric).toBe("checkout latency (ms) (now 480)");
  });

  it("keeps the requested unit even when two metrics share the same feature", async () => {
    const run = await start("improve checkout speed", ["Key number: checkout conversion = 17"]);
    expect(run.contract.success_metric).toContain("seconds");
  });

  it("keeps a page audit for page work", async () => {
    const run = await start("improve the pricing page", ["Key number: passing tests = 28"]);
    expect(run.plan.steps[0].do).toMatch(/audit the page/i);
    expect(run.contract.success_metric).toContain("audit_page");
  });

  it("does not infer a skill level from a shared verb or substring", async () => {
    const run = await start("make the catalog faster", ["Skill level: new to make a podcast", "Skill level: new to cat"]);
    expect(run.contract.new_to).toBeUndefined();
  });

  it("keeps scoped and legacy saves, putting a named job above newer ones", async () => {
    const s = await freshStore();
    async function save(name: string, goal: string, project?: string) {
      await saveCheckpoint(s, "u", { name, goal, project, done: [], decisions: [], next: [], files: [] }, NOW);
    }
    await save("old-job", "Restore billing");
    await save("legacy", "Test Atlas MCP");
    await save("labels", "Fix labels", project);
    await save("unrelated", "Launch another product");
    await save("foreign", "Compare against Atlas MCP", "other");
    const run = await startRun(s, "u", "pro", { request: "resume old job", project }, options);
    expect(run.resume?.checkpoints.map((c) => c.name)).toEqual(["old-job", "labels", "legacy"]);
    const fresh = await startRun(s, "u", "pro", { request: "fix login", project }, options);
    expect(fresh.resume?.checkpoints.map((c) => c.name)).toEqual(["labels", "legacy"]);
  });
});

describe("continuing a project across sessions", () => {
  const project = "atlas";
  const billing = "Build the billing dashboard";
  async function history() {
    const store = await freshStore();
    async function record(request: string, outcome: "partial" | "done" = "partial") {
      const run = await startRun(store, "u", "pro", { request, project, client: "codex" }, options);
      await finishRun(store, "u", "pro", {
        run: run.run, outcome, summary: outcome === "done" ? "Shipped" : "API complete",
        ...(outcome === "partial" ? { left: ["Render invoices", "Check currency formatting"] } : {}),
      }, options);
    }
    function resume(request: string, client = "desktop") {
      return startRun(store, "u", "pro", { request, project, client }, options);
    }
    await record(billing);
    return { store, record, resume };
  }

  it("does not duplicate an open goal when there is no progress to restore", async () => {
    const store = await freshStore();
    await startRun(store, "u", "pro", { request: billing, project }, options);
    const run = await startRun(store, "u", "pro", { request: "continue", project }, options);
    expect(run.handoff).toBeUndefined();
  });

  it("restores the unfinished list on the same client", async () => {
    const { resume } = await history();
    const run = await resume("continue", "codex");
    expect(run.handoff).toMatchObject({ goal: billing, where_it_stopped: "API complete", remaining: ["Render invoices", "Check currency formatting"] });
  });

  it("picks the named job even if a different one is newer", async () => {
    const { record, resume } = await history();
    await record("Add a dark theme");
    expect((await resume("continue the billing dashboard")).handoff?.goal).toBe(billing);
  });

  it("can resume by a specific unfinished item", async () => {
    const { resume } = await history();
    expect((await resume("resume currency formatting")).handoff?.goal).toBe(billing);
  });

  it("keeps duplicate job names across projects separate and scopes a project check-in", async () => {
    const { store, resume } = await history();
    await startRun(store, "u", "pro", { request: billing, project: "other" }, options);
    const all = await startRun(store, "u", "pro", { request: "check in" }, options);
    expect(all.check_in?.priorities.map((item) => item.project).sort()).toEqual(["atlas", "other"]);
    const scoped = await resume("check in");
    expect(scoped.check_in?.priorities).toHaveLength(1);
    expect(scoped.check_in?.priorities[0]).toMatchObject({ project, do: expect.stringContaining("Render invoices") });
  });

  it("keeps an unrelated partial out of a fresh request", async () => {
    const { resume } = await history();
    const fresh = await resume("Build the export center");
    expect(fresh.handoff).toBeUndefined();
    expect(fresh.watch_out).toBeUndefined();
  });

  it("does not revive an older partial after completion", async () => {
    const { record, resume } = await history();
    await record(billing, "done");
    expect((await resume("continue the billing dashboard")).handoff).toBeUndefined();
  });

  it("recognizes a misspelled continuation with an explicit improvement goal", async () => {
    const { resume } = await history();
    const run = await resume("Please coutniue working on making it the best AI tool ever, do not stop");
    expect(run.contract.modes).toEqual(expect.arrayContaining(["loop", "optimize"]));
    expect(run.plan.first?.id).toBe("baseline");
    expect(run.handoff?.goal).toBe(billing);
  });
});

it("carries review feedback through the MCP client and a saved checkpoint", async () => {
  const store = await freshStore();
  const mine = await connect(store, { plan: "pro" });
  try {
    const project = "invoices";
    const goal = "Implement CSV import";
    const start = await mine.call("start", { request: goal, project, kind: "feature", review: true });
    let mission = (start.body.plan as { mission: string }).mission;
    const advance = async (extra: Record<string, unknown> = {}) => {
      const response = await mine.call("next_step", { mission, outcome: "done", ...extra });
      expect(response.isError).toBe(false);
      mission = response.body.mission;
      return response.body;
    };
    for (let i = 0; i < 4; i++) await advance();
    const proof = { proof: "npm test: 19 passed" };
    const check = await advance({ evidence: proof });
    expect(check.step).toMatchObject({ id: "review_scope", reviewers: { requirements: expect.any(String), regressions: expect.any(String) } });
    const requirements = { verdict: "pass", note: "Uploaded invoice is visible on the dashboard" };
    const regressions = { verdict: "changes", note: "Empty CSV creates a blank invoice" };
    const failed = await advance({ evidence: { reviews: { requirements, regressions } } });
    expect(failed).toMatchObject({ status: "retry", step: { id: "repair" }, learning: { outcome: "failed" } });
    expect((await readMemories(store, mine.userId)).some(m => m.scope === project && m.text.includes(regressions.note))).toBe(true);
    const saved = await mine.call("save_checkpoint", { name: "csv", project, goal, mission });
    expect(saved.isError).toBe(false);
    const restored = await mine.call("load_checkpoint", { name: "csv" });
    mission = (restored.body.checkpoint as { mission: string }).mission;
    expect((await advance({ note: "Reject empty uploads before enqueueing" })).step).toMatchObject({ id: "prove" });
    expect((await advance()).status).toBe("retry");
    expect((await advance({ evidence: proof })).step).toMatchObject({ id: "review_scope" });
    const passed = await advance({ evidence: { reviews: { requirements, regressions: { verdict: "pass", note: "Empty CSV creates zero invoices" } } } });
    expect(passed.step).toMatchObject({ id: "report" });
    expect(passed.verified_repair).toMatchObject({ finding: regressions.note, fix: "Reject empty uploads before enqueueing" });
    const lessons = (await readMemories(store, mine.userId)).filter(m => m.kind === "lesson" && m.scope === project);
    expect(lessons).toHaveLength(1);
    expect(lessons[0].resolved_at).toBeDefined();
    expect(lessons[0].text).toContain("Reject empty uploads");
    expect(await advance()).toMatchObject({ status: "complete", summary: { repair_rounds: 1 } });
  } finally {
    await mine.close();
  }
});
