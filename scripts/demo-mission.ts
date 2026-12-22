/**
 * The mission demo's replies are real output, not copy.
 *
 * The demo lets a visitor play the agent on a mission of four jobs with three
 * moves: say it is done, send a proof line, or report the job blocked. This
 * script plays every order of those moves through the same functions the MCP
 * server calls and saves what they returned:
 *
 *   1. `optimizePrompt` reads one spoken message into its jobs;
 *   2. `startMission` turns the jobs into a plan: scope, one proof-gated step
 *      per job, a sweep and a report;
 *   3. step 1 has no proof gate, so the demo does it and opens on job 1;
 *   4. from there every move a step offers is sent to `nextStep`, for every set
 *      of jobs that can be waiting on the user, until the mission is complete.
 *
 * A mission keeps its state in its token, so a position is a token and the
 * walk ends when no move leads to one not seen before. Saying done without
 * proof does not move the mission, but the answer changes with how often it
 * was said, so that move is followed until the answer stops changing. The
 * token is left out of the file: the page never shows it.
 *
 * What a move sends is fixed here. The proof line is built from the example in
 * the gate's own refusal, with a test command in place of its placeholder.
 *
 * The result is written to src/data/demo-mission.generated.json.
 * `tests/demo-mission.test.ts` runs the same builder and fails on any drift.
 *
 * Run `npx tsx scripts/demo-mission.ts` after changing mission.ts, proof.ts,
 * the reader in dictation.ts or the message below.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { missionView, nextStep, startMission, type NextStepInput, type NextStepResult } from "../src/lib/agent/mission";
import { optimizePrompt } from "../src/lib/prompts/optimize";
import type { MissionDemoData, MissionDemoState, MissionMove, MissionReply } from "../src/components/mission-demo";

/** One spoken message with four asks, a limit and an order to keep going. */
export const DEMO_MISSION_MESSAGE =
  "Okay so, um, fix the checkout, when you tap pay twice on a phone it charges you twice. And the pricing page looks dated, make the headline bigger and add a comparison table. Add a dark mode toggle in the settings page. Add tests for the cart. Do not touch the database schema. Keep going until all of it is done.";

/** The demo is written for a mission of this many jobs. */
export const DEMO_MISSION_JOBS = 4;

/** What the agent says when only the owner can unblock a job. */
export const DEMO_MISSION_NOTE = "I need your brand colours";

/** The note the demo sends with step 1, which has no proof gate. */
export const DEMO_MISSION_SCOPE_NOTE = "Read all four jobs and wrote a done line and a check for each.";

/** The command the agent names on each proof-gated step. */
export const DEMO_MISSION_COMMANDS: Record<string, string> = {
  job1: "npx vitest run checkout",
  job2: "npx playwright test pricing",
  job3: "npx playwright test settings",
  job4: "npx vitest run cart",
  sweep: "npm test",
};

/** Saying done without proof is followed this far. The answer has to settle before then. */
const CLAIMS_MAX = 20;

/** The moves the demo offers on a step: a job can be blocked, the sweep cannot, and the report has no gate left to fail. */
export function movesFor(stepId: string): MissionMove[] {
  if (/^job\d+$/.test(stepId)) return ["claim", "proof", "blocked"];
  return stepId === "report" ? ["claim"] : ["claim", "proof"];
}

/** A position is the step the mission is on and the jobs waiting on the user. */
export function positionId(step: string, waiting: readonly number[]): string {
  return waiting.length ? `${step}:${waiting.join(",")}` : step;
}

/** The call a move makes. */
export function callFor(move: MissionMove, stepId: string, proofs: Record<string, string>): Omit<NextStepInput, "mission"> {
  if (move === "claim") return { outcome: "done" };
  if (move === "blocked") return { outcome: "blocked", note: DEMO_MISSION_NOTE };
  return { outcome: "done", evidence: { proof: proofs[stepId] } };
}

/** The part of a reply the page shows. Where the mission lands is kept on the position. */
export function shown(reply: NextStepResult): MissionReply {
  return {
    status: reply.status,
    ...(reply.retry_hint ? { retry_hint: reply.retry_hint } : {}),
    ...(reply.ask_user ? { ask_user: reply.ask_user } : {}),
    ...(reply.waiting_on_user ? { waiting_on_user: reply.waiting_on_user } : {}),
    ...(reply.status === "complete" ? { next: reply.next } : {}),
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function buildDemoMission(): MissionDemoData {
  const read = optimizePrompt(DEMO_MISSION_MESSAGE);
  // Only a message with several asks comes back with its jobs.
  const jobs = "jobs" in read ? read.jobs : undefined;
  if (jobs?.length !== DEMO_MISSION_JOBS) {
    throw new Error(`The sample message was read as ${jobs?.length ?? 0} jobs, not ${DEMO_MISSION_JOBS}. Reword DEMO_MISSION_MESSAGE.`);
  }

  const start = startMission({ goal: read.goal, jobs });
  const plan = missionView(start.mission);
  if (!plan?.jobs || !same(plan.jobs, jobs)) throw new Error("The mission clipped a job. Keep every job of the sample message short enough to fit.");

  // Step 1 has no proof gate. The demo does it and opens on the first job.
  const opened = nextStep({ mission: start.mission, outcome: "done", note: DEMO_MISSION_SCOPE_NOTE });
  if (opened.status !== "in_progress" || opened.step?.id !== "job1") throw new Error("Step 1 did not lead to job 1.");

  // The proof line follows the example the gate gives when it refuses a bare "done".
  const refusal = nextStep({ mission: opened.mission, outcome: "done" });
  const example = /"proof": "([^"]+)"/.exec(refusal.retry_hint ?? "")?.[1];
  const placeholder = /<[^>]+>/.exec(example ?? "")?.[0];
  if (refusal.status !== "retry" || !example || !placeholder) throw new Error("The proof gate no longer gives an example proof line.");
  const proofs = Object.fromEntries(Object.entries(DEMO_MISSION_COMMANDS).map(([step, command]) => [step, example.replace(placeholder, command)]));

  const steps: MissionDemoData["steps"] = plan.steps.map((step) => {
    const job = /^job(\d+)$/.exec(step.id);
    return { n: step.n, id: step.id, do: step.do, check: step.check, ...(job ? { job: plan.jobs![Number(job[1]) - 1] } : {}) };
  });
  const replies: MissionDemoData["replies"] = {};
  const states: Record<string, MissionDemoState> = {};
  const tokens = new Map<string, string>([[positionId("job1", []), opened.mission]]);
  const queue: { id: string; token: string; waiting: number[] }[] = [{ id: positionId("job1", []), token: opened.mission, waiting: [] }];

  /** Where a reply leaves the mission. */
  const landing = (reply: NextStepResult, waiting: number[]) => {
    const now = reply.waiting_on_user ? [...waiting, reply.waiting_on_user.number] : waiting;
    return { id: positionId(reply.status === "complete" ? "complete" : reply.step!.id, now), waiting: now };
  };
  /** A reply is saved once for a step: it may not depend on which jobs are waiting. */
  const keep = <T,>(at: string, step: string, move: MissionMove, value: T): T => {
    const table = (replies[step] ??= {}) as Record<string, unknown>;
    if (move in table && !same(table[move], value)) throw new Error(`${at}: the reply to "${move}" depends on which jobs are waiting.`);
    table[move] = value;
    return value;
  };

  while (queue.length) {
    const at = queue.shift()!;
    const view = missionView(at.token);
    if (!view) throw new Error(`The token for ${at.id} cannot be read.`);

    if (view.complete || !view.step) {
      const end = nextStep({ mission: at.token, outcome: "done" });
      if (!end.summary) throw new Error(`${at.id}: a complete mission returned no summary.`);
      const { done, skipped, waiting_on_user, note } = end.summary as { done: string[]; skipped: string[]; waiting_on_user?: string[]; note: string };
      states[at.id] = { progress: view.progress, waiting: at.waiting, summary: { done, skipped, ...(waiting_on_user ? { waiting_on_user } : {}), note } };
      continue;
    }

    const step = view.step;
    const row = steps[step.number - 1];
    if (row.id !== step.id || row.check !== step.check) throw new Error(`${at.id}: the step does not match the plan.`);
    if ((row.gate ??= step.gate) !== step.gate) throw new Error(`${at.id}: the gate changed with which jobs are waiting.`);

    const go: NonNullable<MissionDemoState["go"]> = {};
    const reach = (reply: NextStepResult) => {
      const to = landing(reply, at.waiting);
      const known = tokens.get(to.id);
      if (known && known !== reply.mission) throw new Error(`${to.id}: two paths reached different missions.`);
      if (!known) {
        tokens.set(to.id, reply.mission);
        queue.push({ id: to.id, token: reply.mission, waiting: to.waiting });
      }
      return to.id;
    };

    for (const move of movesFor(step.id).filter((name) => name !== "claim")) {
      const reply = nextStep({ mission: at.token, ...callFor(move, step.id, proofs) });
      const to = reach(reply);
      if (to === at.id) throw new Error(`${at.id}: "${move}" did not move the mission (${reply.status}: ${reply.retry_hint ?? reply.ask_user ?? ""}).`);
      if (move === "blocked" && reply.waiting_on_user?.what !== DEMO_MISSION_NOTE) throw new Error(`${at.id}: the blocked job was not put on the waiting list.`);
      keep(at.id, step.id, move, shown(reply));
      go[move] = to;
    }

    // Saying done: follow it until the mission moves on or the answer stops changing.
    const said: MissionReply[] = [];
    let token = at.token;
    for (;;) {
      const reply = nextStep({ mission: token, ...callFor("claim", step.id, proofs) });
      const to = landing(reply, at.waiting).id;
      if (to !== at.id) {
        if (said.length) throw new Error(`${at.id}: "done" was refused and then accepted without proof.`);
        said.push(shown(reply));
        go.claim = reach(reply);
        break;
      }
      if (reply.mission === token) {
        if (!said.length || !same(said[said.length - 1], shown(reply))) said.push(shown(reply));
        break;
      }
      said.push(shown(reply));
      token = reply.mission;
      // However often done was said, proof still completes the step and a blocked job still moves on.
      for (const move of movesFor(step.id).filter((name) => name !== "claim")) {
        const after = nextStep({ mission: token, ...callFor(move, step.id, proofs) });
        if (after.mission !== tokens.get(go[move]!) || !same(shown(after), replies[step.id][move])) {
          throw new Error(`${at.id}: "${move}" answers differently after "done" was said ${said.length} times.`);
        }
      }
      if (said.length >= CLAIMS_MAX) throw new Error(`${at.id}: the answer to "done" had not settled after ${CLAIMS_MAX} tries.`);
    }
    keep(at.id, step.id, "claim", said);

    states[at.id] = {
      progress: view.progress,
      step: { number: step.number, of: step.of, id: step.id, ...(step.do !== row.do ? { do: step.do } : {}) },
      waiting: at.waiting,
      go,
    };
  }

  return {
    message: DEMO_MISSION_MESSAGE,
    note: DEMO_MISSION_NOTE,
    proofs,
    steps,
    opening: { at: positionId("job1", []), after: "claim" },
    replies,
    states,
  };
}

export const DEMO_MISSION_FILE = "src/data/demo-mission.generated.json";

function main() {
  const demo = buildDemoMission();
  const file = path.join(process.cwd(), DEMO_MISSION_FILE);
  mkdirSync(path.dirname(file), { recursive: true });
  const text = `${JSON.stringify(demo, null, 2)}\n`;
  writeFileSync(file, text, "utf8");
  const ids = Object.keys(demo.states);
  console.log(`Wrote ${DEMO_MISSION_FILE}: ${text.length} characters`);
  console.log(`  ${demo.steps.length} steps, ${demo.steps.filter((step) => step.job).length} of them jobs`);
  console.log(`  ${ids.length} positions, ${ids.filter((id) => demo.states[id].summary).length} of them endings`);
  for (const step of demo.steps) {
    const said = demo.replies[step.id]?.claim;
    if (said) console.log(`  ${step.id}: saying done is answered ${said.map((reply) => reply.status).join(", ")}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
