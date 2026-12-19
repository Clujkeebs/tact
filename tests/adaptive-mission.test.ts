import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { LocalStore } from "../src/lib/store/local";
import { startRun } from "../src/lib/agent/run";
import { missionPosition, nextStep, startMission } from "../src/lib/agent/mission";

const dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});
async function start(request: string) {
  const dir = await mkdtemp(join(tmpdir(), "tact-adaptive-"));
  dirs.push(dir);
  return startRun(new LocalStore(dir), "u", "pro", { request, project: "atlas" }, { appUrl: "https://tact.dev" });
}

const goal = "Build a large coding project with multiple agents. Implement the import API and job queue, then review and fix until the tests pass.";
const proof = "npm test: 24 passed, 0 failed";
function walkTo(id: string, token: string) {
  for (let i = 0; i < 20; i++) {
    const step = missionPosition(token)?.step;
    if (!step || step === id) break;
    token = nextStep({ mission: token, outcome: "done", note: step === "review_edges" ? "Empty imports create no jobs" : "Checked import requests against the fixture", evidence: { proof } }).mission;
  }
  return token;
}

describe("adaptive missions", () => {
  it("keeps the subjects of a rambling dictation even near the end of a clause", async () => {
    const run = await start("Um I feel like what we really want is better voice dictation and you know all this stuff about prompt optimization and the automatic re prompting and built-in mission features where it keeps reviewing the results and splits work between multiple agents. It should improve quick questions and also help on a large coding project.");
    for (const term of ["voice dictation", "prompt optimization", "re-prompting", "mission", "review", "multiple agents", "quick questions", "coding project"]) {
      expect(run.contract.real_goal.toLowerCase()).toContain(term);
    }
    expect(run.contract.names ?? []).not.toContainEqual(expect.objectContaining({ name: "mission" }));
  });

  it("keeps a spoken comparison in one pass and prompts for the deciding tradeoff", async () => {
    const run = await start("Um, quick question, should I use SQLite or Postgres for a small local app and why?");
    expect(run.contract.modes).toContain("answer");
    expect(run.plan.mission).toBeUndefined();
    expect(run.plan.steps).toHaveLength(1);
    expect(run.plan.steps[0].do).toMatch(/trade.?off/i);
    expect(run.contract.real_goal).not.toMatch(/um,|quick question/i);
  });

  it("does not turn a question about multiple agents into a delegation", async () => {
    const run = await start("How do multiple agents work together and what is a good reason to use them?");
    expect(run.plan.mission).toBeUndefined();
    expect(run.contract.modes).not.toContain("swarm");
  });

  it("turns a coding request into separate execution and review prompts", async () => {
    const run = await start(goal);
    expect(run.contract.modes).toContain("swarm");
    expect(run.plan.first?.prompt).toMatch(/import API/i);
    expect(run.plan.steps.slice(-3, -1).map(s => s.do).join(" ")).toMatch(/requirements.*regression/i);
  });

  it("builds a targeted retry from a real failure on the first attempt", () => {
    const initial = startMission({ goal, kind: "feature" });
    const retry = nextStep({ mission: initial.mission, outcome: "failed", note: "Empty CSV creates a blank record" });
    expect(retry.step?.prompt).toContain("Empty CSV creates a blank record");
    expect(retry.step?.prompt).toContain("import API");
  });

  it("sends a review finding to repair and requires fresh proof and both reviews", () => {
    const token = walkTo("review_edges", startMission({ goal, kind: "feature" }).mission);
    const rejected = nextStep({ mission: token, outcome: "failed", note: "Empty CSV creates a blank record" });
    expect(rejected.step?.id).toBe("repair");
    expect(rejected.step?.prompt).toContain("Empty CSV creates a blank record");
    const fixed = nextStep({ mission: rejected.mission, outcome: "done", note: "Reject empty rows before enqueueing" });
    expect(fixed.step?.id).toBe("prove");
    expect(nextStep({ mission: fixed.mission, outcome: "done" }).status).toBe("retry");
    const checked = nextStep({ mission: fixed.mission, outcome: "done", evidence: { proof } });
    expect(checked.step?.id).toBe("review_scope");
    const complete = nextStep({ mission: walkTo("report", checked.mission), outcome: "done" });
    expect(complete.status).toBe("complete");
    expect(complete.summary?.done.filter(id => id === "review_scope")).toHaveLength(1);
  });

  it("refuses a blank review and a skipped review", () => {
    const mission = walkTo("review_scope", startMission({ goal, kind: "feature" }).mission);
    for (const outcome of ["done", "skipped"] as const) {
      expect(nextStep({ mission, outcome }).status).toBe("retry");
    }
  });

  it("stops when the same review finding comes back after a repair", () => {
    const initial = startMission({ goal, kind: "feature" });
    const reject = (token: string) => nextStep({ mission: walkTo("review_edges", token), outcome: "failed", note: "Empty CSV creates a blank record" });
    const repeated = reject(reject(initial.mission).mission);
    expect(repeated.status).toBe("needs_user");
    expect(repeated.ask_user).toMatch(/Empty CSV/);
  });
});

describe("two independent review results", () => {
  const requirements = { verdict: "pass", note: "Import returns the queued job ID" } as const;
  const regressions = { verdict: "pass", note: "Replayed upload produced only one job" } as const;
  const initial = () => walkTo("review_scope", startMission({ goal, kind: "feature" }).mission);
  it("can accept both read-only checks on one revision", () => {
    const result = nextStep({ mission: initial(), outcome: "done", evidence: { reviews: { requirements, regressions } } });
    expect(result.step?.id).toBe("report");
    const final = nextStep({ mission: result.mission, outcome: "done" });
    expect(final.summary?.done.slice(-3)).toEqual(["review_scope", "review_edges", "report"]);
  });

  it("sends either reviewer's finding to the executor and rejects stale results", () => {
    const evidence = { reviews: { requirements, regressions: { verdict: "changes", note: "Duplicate rows are queued twice" } } } as const;
    const result = nextStep({ mission: initial(), outcome: "done", evidence });
    expect(result.step?.id).toBe("repair");
    expect(result.step?.prompt).toContain("Duplicate rows");
    expect(() => nextStep({ mission: result.mission, outcome: "done", evidence })).toThrow(/review_scope/);
  });

  it("does not count a duplicated observation as two reviews", () => {
    const result = nextStep({ mission: initial(), outcome: "done", evidence: { reviews: { requirements, regressions: requirements } } });
    expect(result.status).toBe("retry");
    expect(result.step?.reviewers?.regressions).toContain("Read only");
  });

  it("routes a failing command back to repair even when labelled done", () => {
    const mission = walkTo("prove", startMission({ goal, kind: "feature" }).mission);
    const result = nextStep({ mission, outcome: "done", evidence: { proof: "npm test: 2 failed, 4 passed" } });
    expect(result.step?.id).toBe("repair");
    expect(result.step?.prompt).toContain("2 failed");
  });

  it("allows explicit opt out and keeps the ordinary feature plan unchanged", () => {
    const simple = startMission({ goal, kind: "feature", review: false });
    expect(simple.plan.join(" ")).not.toContain("review_scope");
    expect(simple.step.prompt).toBeUndefined();
  });
});

describe("scaling up and down", () => {
  it("separates advice about a command from a request to execute it", async () => {
    const question = await start("Quick question: how do I deploy with APP_URL on my own account?");
    expect(question.plan.mission).toBeUndefined();
    expect(question.contract.real_goal).toContain("APP_URL");
    expect(question.contract.modes).toContain("answer");
    expect((await start("Could you deploy this app?")).contract.modes).not.toContain("answer");
  });

  it("recognizes a project spanning three layers even without the word review", async () => {
    const run = await start("Implement a database migration, a new API endpoint and a dashboard for import status");
    expect(run.plan.steps.at(-2)?.do).toMatch(/regression/i);
  });

  it("honors a request without multiple agents", async () => {
    const run = await start("Implement invoice rounding without multiple agents");
    expect(run.contract.modes).not.toContain("swarm");
    expect(run.brief).not.toContain("Swarm:");
  });

  it("limits repairs to two different rounds", () => {
    let token = startMission({ goal, kind: "feature" }).mission;
    for (const [index, note] of ["Empty files cause a crash", "Duplicates appear on retry", "Timezone offsets are ignored"].entries()) {
      const result = nextStep({ mission: walkTo("review_scope", token), outcome: "failed", note });
      expect(result.status).toBe(index < 2 ? "retry" : "needs_user");
      token = result.mission;
    }
  });

  it("keeps a multilingual repair token within the checkpoint limit", () => {
    const initial = startMission({ goal: "測".repeat(300), kind: "feature", review: true });
    const result = nextStep({ mission: walkTo("review_scope", initial.mission), outcome: "failed", note: "空の注文を送る".repeat(35) });
    expect(result.mission.length).toBeLessThanOrEqual(2000);
    expect(missionPosition(result.mission)?.step).toBe("repair");
  });
});
