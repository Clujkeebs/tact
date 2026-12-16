import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sameJob, tidyBoard } from "../src/lib/agent/checkin";
import { guardsFor } from "../src/lib/agent/drive";
import { contractWords, intake } from "../src/lib/agent/intake";
import { learnLesson, readMemories, remember } from "../src/lib/agent/memory";
import { nextStep } from "../src/lib/agent/mission";
import { finishRun, listRuns, startRun } from "../src/lib/agent/run";
import { LocalStore } from "../src/lib/store/local";

/**
 * The intake evals: real prompts, and the contract each must produce. Start
 * sizes are compared with the release before intake (BEFORE, in characters of
 * JSON, measured on the same account and prompts).
 */
const NOW = new Date("2026-12-10T00:00:00.000Z");
const options = { appUrl: "https://tact.dev", now: NOW };
const dirs: string[] = [];

const RANT =
  "ok so um basically i've been thinking about this a lot and honestly like the thing is my site for the coffee subscription thing it just doesn't convert you know people come in and they look around and then they just leave and i don't really know why like maybe it's the pricing or maybe it's the photos or whatever and also i want to maybe add a referral thing at some point but not right now i guess and um the checkout is kind of slow too like it takes forever to load on my phone and my friend said the font looks cheap which i kind of agree with honestly and i really want more people to actually subscribe because right now it's like two percent or something and i want it way higher like five percent at least and also don't change the logo i like the logo and don't touch the stripe setup because it took me forever to get working and i don't want to break it and um yeah also the about page is kind of long and nobody reads it probably and maybe the hero should have a video or something i don't know you figure it out but like make it actually good and not generic looking because i hate when stuff looks like a template and yeah that's basically it i think just make more people subscribe without breaking anything and keep it looking like us not like some AI thing you know what i mean so yeah go";

const PROMPTS = {
  cook: "lock in and make tcg speed shipper 100x better. cook",
  master: "make me a master prompt to put into tact so every agent i use follows my rules and finishes the job",
  continue: "continue",
  work: "work",
  rant: RANT,
};
/** Start response sizes before intake, in characters, for the five prompts in order. */
const BEFORE = { cook: 7107, master: 7659, continue: 3583, work: 3565, rant: 7530 };

let store: LocalStore;
const after: Record<string, number> = {};
const saved: Record<string, number> = {};

async function seeded() {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-evals-"));
  dirs.push(dir);
  const s = new LocalStore(dir);
  await remember(s, "u", "pro", { kind: "rule", text: "Never use em dashes in copy" }, { source: "user", now: NOW, appUrl: options.appUrl });
  await learnLesson(s, "u", "pro", { what: "mini poker deck shuffle repeats", cause: "seeded rng", fix: "use crypto rng", scope: "mini-poker", now: NOW });
  await startRun(s, "u", "pro", { request: "launch my memecoin $BEAN on solana", project: "bean-coin" }, { ...options, now: new Date("2026-12-08T00:00:00Z") });
  await startRun(s, "u", "pro", { request: "fix the shipping label bug", project: "tcg-speed-shipper" }, { ...options, now: new Date("2026-12-07T00:00:00Z") });
  return s;
}

beforeAll(async () => {
  process.env.AUTH_SECRET = "evals-test-secret-0123456789";
  process.env.API_KEY_PEPPER = "evals-test-pepper-0123456789";
  store = await seeded();
});

afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
  const before = Object.values(BEFORE).reduce((a, b) => a + b, 0);
  const now = Object.values(after).reduce((a, b) => a + b, 0);
  if (now > 0) {
    console.log(
      `start size, 5 eval prompts: before ${Math.ceil(before / 4)} tokens, after ${Math.ceil(now / 4)} tokens (${Math.round(((now - before) / before) * 100)}%); ` +
        `saved per start against sending everything: ${Object.values(saved).join(", ")} tokens`,
    );
  }
});

async function start(name: keyof typeof PROMPTS, project?: string) {
  const s = await seeded();
  const run = await startRun(s, "u", "pro", { request: PROMPTS[name], ...(project ? { project } : {}) }, options);
  after[name] = JSON.stringify(run).length;
  saved[name] = run.tokens?.saved ?? 0;
  return run;
}

describe("intake evals", () => {
  it("lock in and cook on a named project: improve, a metric, the loop, a measured plan", async () => {
    const run = await start("cook");
    expect(run.understood.kind).toBe("improve");
    expect(run.understood.kind).not.toBe("feature");
    expect(run.contract.project).toBe("tcg-speed-shipper");
    expect(run.contract.modes).toEqual(expect.arrayContaining(["loop", "lock_in", "optimize"]));
    expect(run.contract.success_metric).toMatch(/time|seconds/);
    expect(run.contract.constraints[0]).toContain("Only tcg-speed-shipper");
    expect(run.plan.first?.id).toBe("baseline");
    expect(run.ask_first).toEqual([]);
    expect(run.brief).toContain("Optimize: measure");
    expect(run.done_when[0]).toContain("measured before and after");
  });

  it("a master prompt is a spec job, not marketing copy", async () => {
    const run = await start("master");
    expect(run.understood.kind).toBe("docs");
    expect(["copy", "marketing", "brand", "build"]).not.toContain(run.understood.kind);
    expect(run.contract.real_goal).toMatch(/^Write it as a spec/);
  });

  it("continue on a coin launch: the opportunity list, the user's to-dos, no trading guards", async () => {
    const run = await start("continue", "bean-coin");
    const moves = run.loop!.opportunities.map((move) => move.move).join(" | ");
    expect(moves).toMatch(/site/i);
    expect(moves).toMatch(/link/i);
    expect(moves).toMatch(/venue/i);
    expect(moves).toMatch(/Pump\.fun/);
    expect(moves).toMatch(/communities/i);
    expect(moves).toMatch(/KOLs/);
    expect(run.loop!.opportunities.some((move) => move.who === "user")).toBe(true);
    expect(run.contract.only_user_can.length).toBeGreaterThan(0);
    const ranks = run.loop!.opportunities.map((move) => move.value / move.effort);
    expect(ranks).toEqual([...ranks].sort((a, b) => b - a));
    const guard = (run.guard ?? []).join(" ");
    expect(guard).not.toMatch(/paper-trade|per-trade|order/i);
    expect(guard).toMatch(/seed phrase/);
    expect(run.ask_first).toEqual([]);
  });

  it("work with no project picks the top project from memory and says so", async () => {
    const run = await start("work");
    expect(run.contract.project).toBe("bean-coin");
    expect(run.contract.assumptions.join(" ")).toContain("No project named: working on bean-coin");
    expect(run.loop?.project).toBe("bean-coin");
    expect(run.done_when[0]).toContain("loop.opportunities");
    expect(run.ask_first).toEqual([]);
  });

  it("a 250-word voice rant becomes a clean contract under 80 words", async () => {
    const run = await start("rant");
    const contract = intake(RANT, { memories: [], runs: [], now: NOW });
    expect(contractWords(contract)).toBeLessThan(80);
    expect(contract.original).toBe(RANT);
    expect(run.understood.kind).toBe("improve");
    expect(run.contract.success_metric).toContain("conversion");
    expect(run.contract.constraints.join(" ")).toMatch(/logo/);
    expect(run.contract.constraints.join(" ")).toMatch(/stripe/);
    expect(run.contract.real_goal).not.toMatch(/\b(um|basically|you know)\b/);
    expect(run.contract.shortened_from).toBe("258 words");
  });

  it("start is smaller than before on the same five prompts", () => {
    const before = Object.values(BEFORE).reduce((a, b) => a + b, 0);
    const now = Object.values(after).reduce((a, b) => a + b, 0);
    expect(Object.keys(after)).toHaveLength(5);
    expect(now).toBeLessThan(before);
    for (const value of Object.values(saved)) expect(value).toBeGreaterThan(0);
  });
});

describe("the right playbook", () => {
  it("a trading terminal that mentions memecoins is a product, not a coin launch", async () => {
    const s = await seeded();
    await startRun(s, "u", "pro", { request: "build a self-improving solana memecoin trading terminal", project: "terminal" }, { ...options, now: new Date("2026-12-09T00:00:00Z") });
    const run = await startRun(s, "u", "pro", { request: "continue", project: "terminal" }, options);
    const moves = run.loop!.opportunities.map((move) => move.move).join(" | ");
    expect(moves).not.toMatch(/Pump\.fun|KOLs|launch wallet/);
    expect(moves).toMatch(/test suite/);
  });
});

describe("lessons stay in their project", () => {
  it("a poker lesson never shows in a shipping run, and stays in poker runs", async () => {
    const shipping = await startRun(store, "u", "pro", { request: "fix the deck shuffle in the label printer", project: "tcg-speed-shipper" }, options);
    expect(JSON.stringify(shipping.know)).not.toContain("poker");
    const poker = await startRun(store, "u", "pro", { request: "fix the deck shuffle repeats", project: "mini-poker" }, options);
    expect(JSON.stringify(poker.know)).toContain("shuffle");
  });

  it("a global lesson does not leak into a named project, but a global rule does apply", async () => {
    await learnLesson(store, "u", "pro", { what: "global stray lesson about the poker deck", now: NOW });
    const shipping = await startRun(store, "u", "pro", { request: "fix the poker deck label", project: "tcg-speed-shipper" }, options);
    expect(JSON.stringify(shipping.know)).not.toContain("stray lesson");
    expect(shipping.know.rules).toContain("Never use em dashes in copy");
  });
});

describe("guards follow actions, not words", () => {
  it("talking about a coin is not trading; buying one is", () => {
    expect(guardsFor("launch my memecoin and find KOLs", "launch").join(" ")).not.toMatch(/paper-trade/i);
    expect(guardsFor("buy 2 SOL of $BEAN when it dips", "goal").join(" ")).toMatch(/Paper-trade/);
    expect(guardsFor("trade memecoins for me", "goal").join(" ")).toMatch(/Paper-trade/);
    expect(guardsFor("post the launch thread on X", "marketing").join(" ")).toMatch(/nothing goes out until the user says yes/);
  });
});

describe("optimize means a number moved", () => {
  it("finish refuses done without before and after, reports unchanged, and keeps the key number", async () => {
    const s = await seeded();
    const run = await startRun(s, "u", "pro", { request: "make tcg speed shipper 10x faster", project: "tcg-speed-shipper" }, options);
    const refused = await finishRun(s, "u", "pro", { run: run.run, outcome: "done", summary: "Made it faster" }, options);
    expect(refused).toMatchObject({ recorded: false, needs: "metrics" });
    const same = await finishRun(s, "u", "pro", { run: run.run, outcome: "done", summary: "Cached the label call", metrics: [{ name: "label time (s)", before: 4.2, after: 4.2 }] }, options);
    expect(same).toMatchObject({ recorded: true, verified: false, metrics: ["label time (s): 4.2, unchanged"] });
    const again = await startRun(s, "u", "pro", { request: "optimize it more", project: "tcg-speed-shipper" }, options);
    expect(again.contract.success_metric).toBe("label time (s) (now 4.2)");
    const moved = await finishRun(s, "u", "pro", { run: again.run, outcome: "done", summary: "Batched the API calls", metrics: [{ name: "label time (s)", before: 4.2, after: 1.1 }] }, options);
    expect(moved).toMatchObject({ recorded: true, verified: true, metrics: ["label time (s): 4.2 → 1.1 (-74%)"] });
    const facts = (await readMemories(s, "u")).filter((memory) => memory.text.startsWith("Key number: label time"));
    expect(facts.map((memory) => memory.text)).toEqual(["Key number: label time (s) = 1.1"]);
  });

  it("the measured plan's gate needs evidence.metric", async () => {
    const s = await seeded();
    const run = await startRun(s, "u", "pro", { request: "make tcg speed shipper 10x faster", project: "tcg-speed-shipper" }, options);
    let token = run.plan.mission!;
    for (const id of ["baseline", "rank", "change"]) {
      const step = nextStep({ mission: token, outcome: "done", note: id });
      token = step.mission;
    }
    const blocked = nextStep({ mission: token, outcome: "done" });
    expect(blocked.status).toBe("retry");
    expect(blocked.retry_hint).toContain("evidence.metric");
    const passed = nextStep({ mission: token, outcome: "done", evidence: { metric: { name: "label time (s)", before: 4.2, after: 1.1 } } });
    expect(passed.step?.id).toBe("report");
  });

  it("finish takes the same evidence.metric the mission gate asks for", async () => {
    const s = await seeded();
    const run = await startRun(s, "u", "pro", { request: "make tcg speed shipper 10x faster", project: "tcg-speed-shipper" }, options);
    const done = await finishRun(s, "u", "pro", { run: run.run, outcome: "done", summary: "Batched the API calls", evidence: { proof: "timed 5 runs", metric: { name: "label time (s)", before: 4.2, after: 1.1 } } }, options);
    expect(done).toMatchObject({ recorded: true, metrics: ["label time (s): 4.2 → 1.1 (-74%)"] });
  });
});

describe("one clean board", () => {
  it("closes stale runs and merges a duplicate into the newer one", () => {
    const runs: { id: string; goal: string; kind: string; scope: string; started_at: string; finished_at?: string }[] = [
      { id: "b", goal: "launch my memecoin BEAN on solana", kind: "launch", scope: "bean-coin", started_at: "2026-12-09T00:00:00Z" },
      { id: "a", goal: "launch the memecoin BEAN on solana", kind: "launch", scope: "bean-coin", started_at: "2026-12-08T00:00:00Z" },
      { id: "c", goal: "old thing", kind: "feature", scope: "x", started_at: "2026-11-20T00:00:00Z" },
    ];
    expect(sameJob(runs[0].goal, runs[1].goal)).toBe(true);
    const board = tidyBoard(runs, NOW);
    expect(board[0].finished_at).toBeUndefined();
    expect(board[1]).toMatchObject({ outcome: "abandoned", summary: "Merged into the newer run of the same job (b)" });
    expect(board[2]).toMatchObject({ outcome: "abandoned", summary: "Closed: stale, untouched for a week" });
  });

  it("a check-in closes them for good", async () => {
    const s = await seeded();
    await startRun(s, "u", "pro", { request: "launch the memecoin $BEAN on solana", project: "bean-coin" }, { ...options, now: new Date("2026-12-09T00:00:00Z") });
    await startRun(s, "u", "pro", { request: "Tact, check in" }, options);
    const runs = await listRuns(s, "u", 50);
    expect(runs.filter((run) => run.scope === "bean-coin" && !run.finished_at)).toHaveLength(1);
  });
});

describe("the user's own words", () => {
  it("reads a saved word as what it means, and says so", async () => {
    const s = await seeded();
    await remember(s, "u", "pro", { kind: "preference", text: '"ship it" means deploy to production' }, { source: "user", now: NOW, appUrl: options.appUrl });
    const run = await startRun(s, "u", "pro", { request: "ship it" }, options);
    expect(run.understood.kind).toBe("ops");
    expect(run.contract.assumptions[0]).toBe('"ship it" read as: deploy to production.');
  });
});
