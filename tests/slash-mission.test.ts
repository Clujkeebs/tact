import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { intake } from "../src/lib/agent/intake";
import { missionView, nextStep } from "../src/lib/agent/mission";
import { finishRun, listRuns, startRun } from "../src/lib/agent/run";
import { activeMissions, advanceMission, clearMissions, missionCommand } from "../src/lib/agent/slash";
import { MISSION_COMMAND_MD, MISSION_SKILL_MD } from "../src/lib/mission-skill";
import { PROMPTS, renderPrompt } from "../src/lib/prompts";
import { LocalStore } from "../src/lib/store/local";

const NOW = new Date("2026-12-22T15:00:00.000Z");
const options = { appUrl: "https://tact.dev", now: NOW };
const dirs: string[] = [];
async function fresh() {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-slash-"));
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

describe("/mission is read as a command only at the start of a request", () => {
  it("reads the goal, a bare command and the sub-commands", () => {
    expect(missionCommand("/mission add a waitlist page")).toEqual({ action: "start", goal: "add a waitlist page" });
    expect(missionCommand("  Tact, /mission: ship the importer ")).toEqual({ action: "start", goal: "ship the importer" });
    expect(missionCommand("/tact:mission fix the flaky login test")).toEqual({ action: "start", goal: "fix the flaky login test" });
    expect(missionCommand("/mission")).toEqual({ action: "resume" });
    expect(missionCommand("/MISSION continue")).toEqual({ action: "resume" });
    expect(missionCommand("/mission status")).toEqual({ action: "status" });
    expect(missionCommand("/mission stop.")).toEqual({ action: "stop" });
    // A goal that only begins with a sub-command word is still a goal.
    expect(missionCommand("/mission stop the nightly job from double sending")).toEqual({ action: "start", goal: "stop the nightly job from double sending" });
  });

  it("leaves a /mission named later in a sentence alone", () => {
    expect(missionCommand("use tact mcp to build /mission")).toBeNull();
    expect(missionCommand("build /mission")).toBeNull();
    expect(missionCommand("/missions page is broken")).toBeNull();
    expect(missionCommand("mission accomplished")).toBeNull();
  });
});

describe("/mission <goal> opens a mission and saves it", () => {
  it("opens a mission even for a short goal, and says so", async () => {
    const store = await fresh();
    const plain = await startRun(store, "u", "builder", { request: "add a waitlist page", project: "shop" }, options);
    expect(plain.plan.mission).toBeUndefined();
    expect(plain.mission_status).toBeUndefined();

    const run = await startRun(store, "u", "builder", { request: "/mission add a waitlist page", project: "shop" }, options);
    expect(run.understood).toMatchObject({ size: "job", goal: "add a waitlist page" });
    expect(run.plan.mission).toMatch(/^m1\./);
    expect(run.mission_status).toMatchObject({ command: "/mission", state: "started", goal: "add a waitlist page", project: "shop" });
    expect(run.mission_status!.steps!.filter((step) => step.state === "now")).toHaveLength(1);
    expect(run.mission_status!.say).toContain("/mission");
    expect(run.brief).not.toContain("/mission");
    expect(await activeMissions(store, "u")).toMatchObject([{ project: "shop", goal: "add a waitlist page", token: run.plan.mission, run: run.run_id }]);
  });

  it("saves any job start opens, one per project, newest first", async () => {
    const store = await fresh();
    const long = "Migrate the billing service from the old queue to the new one and then update the dashboard and the docs to match";
    const first = await startRun(store, "u", "builder", { request: long, project: "billing" }, options);
    expect(first.plan.mission).toBeDefined();
    await startRun(store, "u", "builder", { request: "/mission add export to csv", project: "shop" }, options);
    const again = await startRun(store, "u", "builder", { request: "/mission rebuild the importer", project: "shop" }, options);
    const saved = await activeMissions(store, "u");
    expect(saved.map((entry) => entry.project)).toEqual(["shop", "billing"]);
    expect(saved[0].token).toBe(again.plan.mission);
  });
});

describe("a bare /mission resumes at the step the mission reached", () => {
  it("carries on from the saved step in a new session and does not open a second mission", async () => {
    const store = await fresh();
    const opened = await startRun(store, "u", "builder", { request: "/mission add a waitlist page", project: "shop" }, options);
    const moved = nextStep({ mission: opened.plan.mission!, outcome: "done", note: "read the routes and the form code" });
    expect(await advanceMission(store, "u", opened.plan.mission!, moved.mission, false, NOW)).toBe(true);

    const resumed = await startRun(store, "u", "builder", { request: "/mission", project: "shop" }, options);
    expect(resumed.plan.mission).toBe(moved.mission);
    expect(resumed.plan.first?.id).toBe(moved.step?.id);
    expect(resumed.mission_status).toMatchObject({ state: "resumed", goal: "add a waitlist page", progress: moved.progress });
    expect(resumed.plan.steps[0].check).toBe("Done.");
    expect(resumed.brief).toContain(`Resuming the mission at step ${moved.step?.number}`);
    expect(await activeMissions(store, "u")).toHaveLength(1);
    // The board keeps one open line for the job.
    expect((await listRuns(store, "u", 50)).filter((run) => !run.finished_at)).toHaveLength(1);
    // The resumed run finishes like any other.
    const done = await finishRun(store, "u", "builder", { run: resumed.run, outcome: "partial", summary: "Stopped after the acceptance checks." }, options);
    expect(done.recorded).toBe(true);
  });

  it("with no project named, picks the newest mission anywhere and works in its project", async () => {
    const store = await fresh();
    await startRun(store, "u", "builder", { request: "/mission add export to csv", project: "shop" }, options);
    const resumed = await startRun(store, "u", "builder", { request: "/mission" }, options);
    expect(resumed.mission_status).toMatchObject({ state: "resumed", project: "shop" });
    expect(resumed.contract.project).toBe("shop");
  });

  it("a finished mission is no longer saved", async () => {
    const store = await fresh();
    const opened = await startRun(store, "u", "builder", { request: "/mission add export to csv", project: "shop" }, options);
    expect(await advanceMission(store, "u", opened.plan.mission!, "m1.anything", true, NOW)).toBe(true);
    expect(await activeMissions(store, "u")).toEqual([]);
    expect(await advanceMission(store, "u", "m1.unknown", "m1.other", false, NOW)).toBe(false);
  });
});

describe("/mission status and /mission stop start no work", () => {
  it("reports where the mission stands without logging a run or touching the mission", async () => {
    const store = await fresh();
    const opened = await startRun(store, "u", "builder", { request: "/mission add export to csv", project: "shop" }, options);
    const before = (await listRuns(store, "u", 50)).length;
    const status = await startRun(store, "u", "builder", { request: "/mission status", project: "shop" }, options);
    expect(status.mission_status).toMatchObject({ state: "status", progress: missionView(opened.plan.mission!)!.progress });
    expect(status.mission_status!.say).toContain("add export to csv");
    expect(status.plan.mission).toBeUndefined();
    expect(status.know).toEqual({});
    expect((await listRuns(store, "u", 50)).length).toBe(before);
    expect(await activeMissions(store, "u")).toHaveLength(1);
  });

  it("stop drops it, and after that /mission says there is nothing to resume", async () => {
    const store = await fresh();
    await startRun(store, "u", "builder", { request: "/mission add export to csv", project: "shop" }, options);
    const stopped = await startRun(store, "u", "builder", { request: "/mission stop", project: "shop" }, options);
    expect(stopped.mission_status).toMatchObject({ state: "stopped", goal: "add export to csv" });
    expect(await activeMissions(store, "u")).toEqual([]);
    const none = await startRun(store, "u", "builder", { request: "/mission", project: "shop" }, options);
    expect(none.mission_status).toMatchObject({ state: "none" });
    expect(none.mission_status!.say).toContain("/mission and the goal");
    expect(none.plan.mission).toBeUndefined();
  });

  it("another account's mission is never resumed, and deleting an account clears its missions", async () => {
    const store = await fresh();
    await startRun(store, "u", "builder", { request: "/mission add export to csv", project: "shop" }, options);
    expect((await startRun(store, "other", "builder", { request: "/mission", project: "shop" }, options)).mission_status?.state).toBe("none");
    expect(await clearMissions(store, "u")).toBe(1);
    expect(await activeMissions(store, "u")).toEqual([]);
  });
});

describe("dogfood 7: 'use Tact MCP to build X' is the job X", () => {
  const said = "Tact is mid, please improve USE TACT MCP TO BUILD /mission";
  const memories = [{ id: "m1", kind: "fact" as const, text: "Key number: Synthetic MCP tests in scoped instructions suite = 3", scope: "tact", source: "agent" as const, created_at: NOW.toISOString() }];

  it("reads a feature to build, not a measured improvement with an unrelated number", async () => {
    const run = await startRun(await fresh(), "u", "builder", { request: said, project: "tact" }, options);
    expect(run.understood).toMatchObject({ kind: "feature", goal: "Build /mission" });
    expect(run.contract.real_goal).toBe("Build /mission");
    expect(run.contract.modes).not.toContain("optimize");
    expect(run.contract.assumptions.join(" ")).toContain("is the reason, not a second job");
    expect(run.brief).toContain("The job: Build /mission.");
    expect(run.optimized_prompt).toMatch(/^Build \/mission /);
    expect(run.optimized_prompt).not.toContain("is mid");
    expect(run.done_when.join(" ")).not.toContain("measured before and after");
    expect(run.mission_status).toBeUndefined();

    const read = intake(said, { memories, runs: [], now: NOW });
    expect(read.project).toBe("tact");
    expect(read.success_metric).not.toContain("Synthetic MCP tests");
  });

  it("keeps 'use tact to improve tact' measured, and does not make Tact the project when it is only the tool", () => {
    const improve = intake("use tact to improve tact", { memories, runs: [], now: NOW });
    expect(improve).toMatchObject({ kind: "improve", project: "tact" });
    expect(improve.modes).toContain("optimize");
    const other = intake("Use Tact to build a waitlist page for my coffee app", { memories, runs: [], now: NOW });
    expect(other.project).toBe("global");
    expect(other.real_goal).toBe("Build a waitlist page for my coffee app");
  });
});

describe("the slash command ships in Claude Code and as an MCP prompt", () => {
  it("the plugin skill and this repository's command are the shared text", async () => {
    expect(await readFile(path.join(__dirname, "../claude-plugin/skills/mission/SKILL.md"), "utf8")).toBe(MISSION_SKILL_MD);
    expect(await readFile(path.join(__dirname, "../.claude/commands/mission.md"), "utf8")).toBe(MISSION_COMMAND_MD);
    expect(MISSION_SKILL_MD.startsWith("---\nname: mission\ndescription: ")).toBe(true);
    // A plain YAML value: a colon followed by a space would end the description early.
    const description = MISSION_SKILL_MD.split("\n")[2].replace(/^description: /, "");
    expect(description).not.toMatch(/: /);
    expect(MISSION_SKILL_MD).toContain("`/mission $ARGUMENTS`");
  });

  it("the mission prompt sends the command to start as typed", () => {
    const prompt = PROMPTS.find((entry) => entry.name === "mission")!;
    expect(prompt.arguments[0].required).toBe(false);
    expect(renderPrompt("mission", { goal: "add a waitlist page" })!.text).toContain("set to exactly: /mission add a waitlist page");
    expect(renderPrompt("mission", {})!.text).toMatch(/set to exactly: \/mission\n/);
  });
});
