import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dictatedPrompt, readDictation } from "../src/lib/agent/dictation";
import { intake } from "../src/lib/agent/intake";
import { remember } from "../src/lib/agent/memory";
import { missionView, nextStep, startMission } from "../src/lib/agent/mission";
import { startRun } from "../src/lib/agent/run";
import { activeMissions, missionCommand } from "../src/lib/agent/slash";
import { optimizePrompt } from "../src/lib/prompts/optimize";
import { LocalStore } from "../src/lib/store/local";

/**
 * A long voice-typed message with many asks is the request Tact most often
 * got wrong: it read the swearing as a bug report, kept one ask and dropped
 * ten. These pin the reading of a real one, word for word.
 */
const DICTATED =
  "Task is mid. Okay, I need you to continue working. I need the prompt optimization more. I need SEO, AEO, GEO features. I need blog writing features. I need like 100 more website design and setup features. I need more context and comprehension features for agents. I need more activeness from the agent to want to succeed, and do what I ask. We need more. I need you to lock in. /mission means /goal, you're gonna just work and lock the fuck in and not stop, okay? So that's exactly what you're gonna do. You're just not gonna stop. You're gonna work till you can't. You're gonna make it the ultimate AI app. You're gonna look at the top 1,000 best MCPs that help your agent do something else. And we're gonna obviously we can't rebuild Google MCP, but stuff that is here's my something or whatever, here's my thing that makes your agent do this better or this better. Just build all hundreds of thousands of features into this app and make it so your AI knows what, because I feel often my agents don't know what Tact is and don't know what it can do and aren't proactive enough. Once they understand all the things that Tact does, then it'll be better. Plus, they need to know how to balance their context and stuff with it too. I'm sending you this crazy long prompt. Now, Tact should take it before it even gets to you and put it in to Tact, optimize it, and make it good, right?";

const FED_UP =
  "Tact is just shit. You have to work till you can't anymore, because you're just not it's just not better. It's not saving context. Answers are just getting worse. And AIs are hallucinating. You're not doing good. No one is working. Wingman is doing terrible. So fix it, or I'm canceling anyway, but fix it, okay?";

const JOBS = [
  "More prompt optimization",
  "SEO, AEO, GEO features",
  "Blog writing features",
  "100 more website design and setup features",
  "More context and comprehension features for agents",
  "More activeness from the agent to want to succeed, and do what I ask",
  "Look at the top 1,000 best MCPs that help your agent do something else",
  "Build all hundreds of thousands of features into this app",
  "Fix: agents don't know what Tact is and don't know what it can do and aren't proactive enough",
  "Agents need to know how to balance their context with it",
  "Tact should take it before it even gets to you and put it in to Tact, optimize it, and make it good",
];

const NOW = new Date("2026-12-22T16:00:00.000Z");
const options = { appUrl: "https://tact.dev", now: NOW };
const dirs: string[] = [];
async function fresh() {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-dictation-"));
  dirs.push(dir);
  return new LocalStore(dir);
}
beforeAll(() => {
  process.env.AUTH_SECRET = "evals-test-secret-0123456789";
  process.env.API_KEY_PEPPER = "evals-test-pepper-0123456789";
});
afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("a long dictated message is read ask by ask", () => {
  const read = readDictation(DICTATED)!;

  it("keeps every ask, in order, in the user's words", () => {
    expect(read.jobs).toEqual(JOBS);
    expect(read.dropped).toBe(0);
  });

  it("separates how to work from what to build", () => {
    expect(read.headline).toBe("Make it the ultimate AI app");
    expect(read.drive).toEqual(["Continue working", "Lock in", "Work and lock in and not stop", "Do not stop", "Work till you can't"]);
    for (const job of read.jobs) expect(job).not.toMatch(/lock in|not stop|till you can't/i);
  });

  it("applies a definition the user gives and the scope they draw", () => {
    expect(read.definitions).toEqual([{ phrase: "/mission", means: "/goal" }]);
    expect(read.scope).toHaveLength(1);
    expect(read.scope[0]).toMatch(/^Not: rebuild Google MCP\. Instead: /);
  });

  it("gives a pronoun-led ask the sentence it points back to", () => {
    expect(read.context[JOBS.length - 1]).toBe("I'm sending you this crazy long prompt");
    expect(Object.keys(read.context)).toHaveLength(1);
  });

  it("leaves a complaint, a short request and a single ask to the other readers", () => {
    expect(readDictation(FED_UP)).toBeNull();
    expect(readDictation("add a waitlist page")).toBeNull();
    expect(readDictation("I need you to fix the checkout bug that double charges people when they click pay twice, because customers keep emailing about it and it is costing us refunds every single day")).toBeNull();
    expect(readDictation("My agents aren't staying on top of me and making sure I do what I need to do. That is one of the key features here. Because when I'm working with an agent and they need me to do something to succeed, they gotta stay on top of me and get me to do it.")).toBeNull();
  });

  it("reads asks said as needs, orders and limits in an ordinary voice note", () => {
    const note = readDictation(
      "Okay so for the shop, I need a pricing page. I also need the checkout to stop double charging people. Can you add a waitlist form to the homepage. We need better onboarding emails, and don't touch the database schema. You should also write tests for the cart. Keep going until it is all done.",
    )!;
    expect(note.jobs).toEqual([
      "A pricing page for the shop",
      "The checkout should stop double charging people",
      "Add a waitlist form to the homepage",
      "Better onboarding emails",
      "Write tests for the cart",
    ]);
    expect(note.limits).toEqual(["Do not touch the database schema"]);
    expect(note.drive).toEqual(["Keep going until it is all done"]);
  });

  it("writes the numbered prompt an agent works from", () => {
    const prompt = dictatedPrompt(read, "tact", ["Ask before any public post"]);
    const lines = prompt.split("\n");
    expect(lines[0]).toBe("Goal: Make tact the ultimate AI app.");
    expect(lines[1]).toBe("Jobs (11, do every one, in this order):");
    JOBS.forEach((job, index) => expect(lines[index + 2].startsWith(`${index + 1}. ${job}`)).toBe(true));
    expect(lines[12]).toContain('(said after: "I\'m sending you this crazy long prompt")');
    expect(prompt).toContain("Limits: Ask before any public post.");
    expect(prompt).toContain('Your words: "/mission" means /goal.');
    expect(prompt).toMatch(/Done when: each job has a check that was run and its result/);
    expect(prompt).not.toMatch(/fuck|okay\?|right\?/i);
    expect(prompt.length).toBeLessThan(DICTATED.length);
  });
});

describe("start turns the dictation into a contract, a prompt and a mission", () => {
  it("reads the contract from the asks, not from the swearing", () => {
    const memory = { id: "m1", kind: "fact", text: "Key number: Team preview configuration fields on setup = 1", scope: "tact", created_at: NOW.toISOString(), updated_at: NOW.toISOString() };
    const contract = intake(DICTATED, { project: "tact", memories: [memory as never], runs: [], now: NOW });
    expect(contract.jobs).toEqual(JOBS);
    expect(contract.real_goal).toMatch(/^Make tact the ultimate AI app: more prompt optimization; SEO, AEO, GEO features; /);
    expect(contract.real_goal).not.toMatch(/Fix what the user reports/);
    expect(contract.success_metric).toBe("jobs done with a passing check, out of 11 (0 now)");
    expect(contract.modes).toEqual(expect.arrayContaining(["loop", "lock_in"]));
    expect(contract.modes).not.toContain("optimize");
    expect(contract.names).toBeUndefined();
    expect(contract.new_to).toBeUndefined();
    expect(contract.constraints.join(" ")).not.toMatch(/don't know/i);
    expect(contract.sure).toBe("medium");
    expect(contract.assumptions[0]).toBe("Read as 11 asks (contract.jobs); the rest says how to work, not what to build.");
    expect(contract.assumptions[1]).toBe('"/mission" means /goal: the user\'s own definition, applied as said.');
    expect(contract.assumptions).toContain('Voice typing: read "task" as Tact.');
  });

  it("returns the numbered prompt, one mission step per ask and a done line for all of them", async () => {
    const store = await fresh();
    await remember(store, "u", "builder", { kind: "fact", text: "Key number: Team preview configuration fields on setup = 1", scope: "tact" }, { source: "user", now: NOW });
    const run = await startRun(store, "u", "builder", { request: DICTATED, project: "tact", client: "claude-code" }, options);

    expect(run.understood).toMatchObject({ kind: "feature", size: "job" });
    expect(run.optimized_prompt!.split("\n").slice(0, 3)).toEqual(["Goal: Make tact the ultimate AI app.", "Jobs (11, do every one, in this order):", "1. More prompt optimization"]);
    expect(run.contract.jobs).toEqual(JOBS);
    expect(run.brief).toMatch(/Goal mode: do not stop, summarise early or hand work back until every job is done with proof or blocked only on the user\./);
    expect(run.brief).toMatch(/[.!?"]$/);
    expect(run.done_when[0]).toBe("Every one of the 11 jobs under contract.jobs is done and its check was run.");
    // The work is the user's asks, not the project's old to-do list.
    expect((run as { loop?: unknown }).loop).toBeUndefined();

    const view = missionView(run.plan.mission!)!;
    expect(view.steps.map((step) => step.id)).toEqual(["scope", ...JOBS.map((_, index) => `job${index + 1}`), "sweep", "report"]);
    expect(view.jobs).toHaveLength(11);
    expect(run.plan.steps.map((step) => step.n)).toEqual([1, 2, 13, 14]);
    expect(run.plan.steps[1].do).toBe("Steps 2 to 12: one step per job under contract.jobs, in that order.");
    expect(run.plan.first).toMatchObject({ number: 1, of: 14, id: "scope" });

    // The saved mission keeps the asks in full, so a new session can pick them up.
    const [saved] = await activeMissions(store, "u");
    expect(saved.jobs).toEqual(JOBS);
    const resumed = await startRun(store, "u", "builder", { request: "/goal", project: "tact" }, options);
    expect(resumed.mission_status).toMatchObject({ state: "resumed" });
    expect(resumed.contract.jobs).toEqual(JOBS);
  });

  it("stays inside the size budget for a job", async () => {
    const store = await fresh();
    const run = await startRun(store, "u", "builder", { request: DICTATED, project: "tact" }, options);
    const { run: token, plan, ...rest } = run as unknown as Record<string, unknown> & { plan: { mission?: string } };
    void token;
    expect(JSON.stringify({ ...rest, plan: { ...plan, mission: "" } }).length).toBeLessThan(11_500);
  });

  it("gives the prompt optimiser the same numbered reading", () => {
    const result = optimizePrompt(DICTATED, "auto", "tact");
    expect(result.kind).toBe("Task");
    expect(result.prompt).toContain("Jobs (11, do every one, in this order):");
    expect(result.prompt).toContain("11. Tact should take it before it even gets to you");
    expect(result.vague).toBe(false);
    // A short request keeps the optimiser it always had.
    expect(optimizePrompt("Fix the login bug").prompt).not.toContain("Jobs (");
  });
});

describe("a mission with one step per job", () => {
  const start = () => startMission({ goal: "Do all 3 asks for shop", kind: "feature", project: "shop", jobs: ["A pricing page", "Add a waitlist form to the homepage", "Write tests for the cart"] });
  const proof = "npx vitest run tests/cart.test.ts printed 12 passed and 0 failed";
  const pass = (mission: string) => nextStep({ mission, outcome: "done", evidence: { proof } });

  it("needs proof for every job and for the final sweep", () => {
    let mission = pass(start().mission).mission;
    const noProof = nextStep({ mission, outcome: "done" });
    expect(noProof.status).toBe("retry");
    expect(noProof.step!.id).toBe("job1");
    for (const id of ["job2", "job3", "sweep"]) {
      const moved = pass(mission);
      expect(moved.step!.id).toBe(id);
      mission = moved.mission;
    }
    expect(pass(mission).step!.id).toBe("report");
  });

  it("never skips an ask", () => {
    const mission = pass(start().mission).mission;
    const skipped = nextStep({ mission, outcome: "skipped", note: "not needed" });
    expect(skipped.status).toBe("retry");
    expect(skipped.retry_hint).toMatch(/one of the user's asks, so it is not skipped/);
    expect(skipped.step!.id).toBe("job1");
  });

  it("moves past a job only the user can unblock and keeps the request", () => {
    const mission = pass(start().mission).mission;
    const vague = nextStep({ mission, outcome: "blocked", note: "stuck" });
    expect(vague.status).toBe("retry");
    expect(vague.retry_hint).toMatch(/exactly what the user must do/);

    const blocked = nextStep({ mission, outcome: "blocked", note: "Give me the Stripe price ids for the three plans" });
    expect(blocked.status).toBe("in_progress");
    expect(blocked.step!.id).toBe("job2");
    expect(blocked.waiting_on_user).toEqual({ job: "A pricing page", number: 1, what: "Give me the Stripe price ids for the three plans" });

    let token = blocked.mission;
    for (let step = 0; step < 2; step += 1) token = pass(token).mission;
    const sweep = missionView(token)!;
    expect(sweep.step!.id).toBe("sweep");
    expect(sweep.step!.do).toContain("Waiting on the user: job 1 (A pricing page).");
    token = pass(token).mission;
    const done = pass(token);
    expect(done.status).toBe("complete");
    expect(done.summary).toMatchObject({ waiting_on_user: ["job 1 (A pricing page)"] });
    expect(done.summary!.note).toMatch(/1 job waits on the user/);
  });

  it("always fits the token, whatever the script or the length", () => {
    const long = Array.from({ length: 12 }, (_, index) => `${index + 1} ${"検索エンジン最適化の機能を追加する".repeat(12)}`);
    let mission = startMission({ goal: "すべての依頼を実行する ".repeat(20).trim().slice(0, 290), kind: "feature", project: "shop", jobs: long }).mission;
    expect(mission.length).toBeLessThanOrEqual(2000);
    for (let step = 0; step < 14; step += 1) {
      const moved = pass(mission);
      expect(moved.mission.length).toBeLessThanOrEqual(2000);
      mission = moved.mission;
    }
    expect(missionView(mission)!.step!.id).toBe("report");
  });

  it("still runs a mission token made before jobs existed", () => {
    const old = startMission({ goal: "add a waitlist page", kind: "feature", project: "shop" });
    expect(missionView(old.mission)!.jobs).toBeUndefined();
    expect(pass(old.mission).status).not.toBe("needs_user");
  });
});

describe("/goal is /mission", () => {
  it("reads /goal exactly as /mission", () => {
    expect(missionCommand("/goal add a waitlist page")).toEqual({ action: "start", goal: "add a waitlist page" });
    expect(missionCommand("Tact, /goal: ship the importer")).toEqual({ action: "start", goal: "ship the importer" });
    expect(missionCommand("/goal")).toEqual({ action: "resume" });
    expect(missionCommand("/goal status")).toEqual({ action: "status" });
    expect(missionCommand("/goal stop")).toEqual({ action: "stop" });
    expect(missionCommand("the goal is /goal parity")).toBeNull();
    expect(missionCommand("/goals page is broken")).toBeNull();
  });

  it("opens a mission from /goal", async () => {
    const store = await fresh();
    const run = await startRun(store, "u", "builder", { request: "/goal add a waitlist page", project: "shop" }, options);
    expect(run.plan.mission).toMatch(/^m1\./);
    expect(run.mission_status).toMatchObject({ command: "/mission", state: "started", goal: "add a waitlist page" });
  });
});
