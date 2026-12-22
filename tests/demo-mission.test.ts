import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import saved from "@/data/demo-mission.generated.json";
import {
  MISSION_MOVE_LABEL,
  MissionDemo,
  missionDemo,
  playMission,
  type MissionDemoData,
  type MissionMove,
  type MissionReply,
} from "../src/components/mission-demo";
import { missionView, nextStep, startMission, type NextStepResult } from "../src/lib/agent/mission";
import { optimizePrompt } from "../src/lib/prompts/optimize";
import {
  buildDemoMission,
  callFor,
  DEMO_MISSION_COMMANDS,
  DEMO_MISSION_FILE,
  DEMO_MISSION_JOBS,
  DEMO_MISSION_MESSAGE,
  DEMO_MISSION_NOTE,
  DEMO_MISSION_SCOPE_NOTE,
  movesFor,
  positionId,
} from "../scripts/demo-mission";

/**
 * The mission demo lets a visitor play the agent and says its replies come
 * from the code an agent calls. These checks make that a contract: the saved
 * file must equal a fresh run of the builder, and every reply in it must be
 * what `nextStep` returns today when this test makes the same move itself,
 * from every position the demo can reach. Nothing here pins the wording of
 * mission.ts: when that changes, the file is rebuilt and these still hold.
 */

const REBUILD = "Run `npx tsx scripts/demo-mission.ts` to rebuild the file.";

// The builder throws when the sample message stops reading as four jobs or a move stops moving the mission.
const fresh = buildDemoMission();
const demo = saved as unknown as MissionDemoData;
const total = demo.steps.length;
const MOVES: MissionMove[] = ["claim", "proof", "blocked"];

/** What the page says a move sends. Written out here so the builder cannot quietly send something else. */
const sent = (move: MissionMove, step: string) =>
  move === "claim"
    ? { outcome: "done" as const }
    : move === "blocked"
      ? { outcome: "blocked" as const, note: demo.note }
      : { outcome: "done" as const, evidence: { proof: demo.proofs[step] } };

/** The fields of a reply the page prints, read off the reply itself. */
const printed = (reply: NextStepResult): MissionReply =>
  JSON.parse(
    JSON.stringify({
      status: reply.status,
      retry_hint: reply.retry_hint,
      ask_user: reply.ask_user,
      waiting_on_user: reply.waiting_on_user,
      next: reply.status === "complete" ? reply.next : undefined,
    }),
  );

/** The position a reply leaves the mission on, named the way the file names it. */
const landing = (reply: NextStepResult, waiting: readonly number[]) => {
  const now = reply.waiting_on_user ? [...waiting, reply.waiting_on_user.number] : [...waiting];
  return positionId(reply.status === "complete" ? "complete" : reply.step!.id, now);
};

/** The same mission started again, with the ungated steps before the opening done the way the demo does them. */
function openMission() {
  const message = optimizePrompt(DEMO_MISSION_MESSAGE);
  const jobs = "jobs" in message ? message.jobs : undefined;
  const start = startMission({ goal: message.goal, jobs });
  let token = start.mission;
  const opensOn = demo.states[demo.opening.at].step!.id;
  for (let guard = 0; missionView(token)?.step?.id !== opensOn; guard += 1) {
    if (guard > total) throw new Error(`The mission never reached "${opensOn}".`);
    const view = missionView(token)!;
    if (view.step?.gate) throw new Error(`Step "${view.step.id}" comes before the opening and has a gate.`);
    token = nextStep({ mission: token, outcome: "done", note: DEMO_MISSION_SCOPE_NOTE }).mission;
  }
  return { jobs, start, token };
}

/** What a visitor reads in a piece of markup: its text, without the tags. */
const read = (html: string) =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

const render = (played?: readonly MissionMove[]) => renderToStaticMarkup(React.createElement(MissionDemo, played ? { played } : {}));

describe("the saved mission demo", () => {
  it("is the file the builder writes today", () => {
    const onDisk = readFileSync(join(process.cwd(), DEMO_MISSION_FILE), "utf8");
    expect(onDisk === `${JSON.stringify(fresh, null, 2)}\n`, `${DEMO_MISSION_FILE} is out of date. ${REBUILD}`).toBe(true);
    expect(missionDemo).toEqual(JSON.parse(JSON.stringify(fresh)));
  });

  it("builds the same file twice", { timeout: 120_000 }, () => {
    expect(buildDemoMission()).toEqual(fresh);
  });

  it("starts from one spoken message that the reader turns into four jobs, none clipped", () => {
    const { jobs, start } = openMission();
    expect(demo.message).toBe(DEMO_MISSION_MESSAGE);
    expect(jobs).toHaveLength(DEMO_MISSION_JOBS);
    const view = missionView(start.mission)!;
    expect(view.jobs).toEqual(jobs);
    expect(demo.steps.map((step) => step.job).filter(Boolean)).toEqual(jobs);
    // The plan on the page is the plan the mission made: same steps, same checks, in the same order.
    expect(demo.steps.map(({ n, id, do: task, check }) => ({ n, id, do: task, check }))).toEqual(
      view.steps.map(({ n, id, do: task, check }) => ({ n, id, do: task, check })),
    );
    expect(demo.steps.filter((step) => step.job)).toHaveLength(DEMO_MISSION_JOBS);
  });

  it("sends what the page says it sends", () => {
    expect(demo.note).toBe(DEMO_MISSION_NOTE);
    for (const step of demo.steps) {
      for (const move of movesFor(step.id)) expect(callFor(move, step.id, demo.proofs), `${step.id} ${move}`).toEqual(sent(move, step.id));
    }
    // Every proof line names the command for its step and nothing is left of the example's placeholder.
    expect(Object.keys(demo.proofs).sort()).toEqual(Object.keys(DEMO_MISSION_COMMANDS).sort());
    for (const [step, command] of Object.entries(DEMO_MISSION_COMMANDS)) {
      expect(demo.proofs[step].startsWith(command), step).toBe(true);
      expect(demo.proofs[step], step).not.toMatch(/[<>]/);
    }
  });

  it("holds, for every position and every move, exactly what nextStep returns", { timeout: 120_000 }, () => {
    const tokens = new Map<string, string>([[demo.opening.at, openMission().token]]);
    const order = [demo.opening.at];
    let moves = 0;

    for (let index = 0; index < order.length; index += 1) {
      const id = order[index];
      const token = tokens.get(id)!;
      const state = demo.states[id];
      expect(state, `the file has no position "${id}". ${REBUILD}`).toBeDefined();
      const view = missionView(token)!;
      expect(view.progress, id).toBe(state.progress);
      expect(state.progress.split("/")[1], id).toBe(String(total));

      if (!state.step) {
        // An ending: the report is the mission's own summary.
        expect(view.complete, id).toBe(true);
        expect(state.progress, id).toBe(`${total}/${total}`);
        const end = nextStep({ mission: token, outcome: "done" });
        expect(end.status, id).toBe("complete");
        const { done, skipped, waiting_on_user, note } = end.summary as { done: string[]; skipped: string[]; waiting_on_user?: string[]; note: string };
        expect(JSON.parse(JSON.stringify({ done, skipped, waiting_on_user, note })), id).toEqual(state.summary);
        // Every step is either done or waiting on the owner, and the waiting ones are the jobs that were blocked.
        expect([...done, ...skipped].sort(), id).toEqual(demo.steps.map((step) => step.id).sort());
        expect(skipped, id).toEqual([...state.waiting].sort((a, b) => a - b).map((number) => `job${number}`));
        expect(waiting_on_user?.length ?? 0, id).toBe(state.waiting.length);
        continue;
      }

      const row = demo.steps[state.step.number - 1];
      expect(view.complete, id).toBe(false);
      expect({ number: view.step!.number, of: view.step!.of, id: view.step!.id, do: view.step!.do, check: view.step!.check, gate: view.step!.gate }, id).toEqual({
        number: state.step.number,
        of: total,
        id: row.id,
        do: state.step.do ?? row.do,
        check: row.check,
        gate: row.gate,
      });
      expect(state.step.of, id).toBe(total);
      // The bar: as many steps closed as there are steps before this one.
      expect(Number(state.progress.split("/")[0]), id).toBe(state.step.number - 1);

      /** Makes a move the demo offers and checks the reply, the landing and the step the page prints next. */
      const make = (from: string, move: MissionMove) => {
        const reply = nextStep({ mission: from, ...sent(move, row.id) });
        moves += 1;
        const to = landing(reply, state.waiting);
        if (reply.status !== "complete" && to !== id) {
          const next = demo.states[to];
          expect(next?.step, `${id} ${move} lands on "${to}"`).toBeDefined();
          const nextRow = demo.steps[next.step!.number - 1];
          expect(reply.progress, `${id} ${move}`).toBe(next.progress);
          expect(reply.step!.do, `${id} ${move}`).toBe(next.step!.do ?? nextRow.do);
          expect(reply.step!.gate, `${id} ${move}`).toBe(nextRow.gate);
        }
        if (!tokens.has(to)) {
          tokens.set(to, reply.mission);
          order.push(to);
        }
        return { reply, to };
      };

      for (const move of ["proof", "blocked"] as const) {
        if (!state.go?.[move]) continue;
        const { reply, to } = make(token, move);
        expect(printed(reply), `${id} ${move}`).toEqual(demo.replies[row.id][move]);
        expect(to, `${id} ${move}`).toBe(state.go[move]);
        expect(to, `${id} ${move} moves the mission on`).not.toBe(id);
      }

      const answers = demo.replies[row.id]?.claim ?? [];
      expect(answers.length, `${id}: saying done always has an answer`).toBeGreaterThan(0);
      if (state.go?.claim) {
        // Done is accepted here. The page says that is because the step has no proof gate.
        expect(row.gate, id).toBeUndefined();
        expect(answers, id).toHaveLength(1);
        const { reply, to } = make(token, "claim");
        expect(printed(reply), `${id} claim`).toEqual(answers[0]);
        expect(to, `${id} claim`).toBe(state.go.claim);
      } else {
        // Done is refused here, and the answers come in the saved order however often it is said.
        expect(row.gate, id).toBeTruthy();
        expect(state.go?.proof, `${id}: a gated step can be passed with proof`).toBeDefined();
        let at = token;
        for (const [nth, answer] of answers.entries()) {
          const reply = nextStep({ mission: at, ...sent("claim", row.id) });
          moves += 1;
          expect(printed(reply), `${id} claim ${nth + 1}`).toEqual(answer);
          expect(landing(reply, state.waiting), `${id} claim ${nth + 1} stays put`).toBe(id);
          expect(answer.retry_hint ?? answer.ask_user, `${id} claim ${nth + 1} says why`).toBeTruthy();
          at = reply.mission;
        }
        // The last answer is the one that repeats, which is what the page shows from then on.
        const again = nextStep({ mission: at, ...sent("claim", row.id) });
        expect(printed(again), `${id}: the answer settled`).toEqual(answers[answers.length - 1]);
        // Proof still completes the step after all of that.
        const after = nextStep({ mission: at, ...sent("proof", row.id) });
        expect(printed(after), `${id}: proof after refusals`).toEqual(demo.replies[row.id].proof);
        expect(landing(after, state.waiting), `${id}: proof after refusals`).toBe(state.go!.proof);
      }

      if (!state.go?.blocked) {
        // The page says only a job can go on the waiting list, and that a blocker elsewhere stops the mission to ask.
        expect(row.job, id).toBeUndefined();
        const blocked = nextStep({ mission: token, ...sent("blocked", row.id) });
        expect(blocked.waiting_on_user, id).toBeUndefined();
        expect(blocked.status, id).toBe("needs_user");
        expect(landing(blocked, state.waiting), id).toBe(id);
      } else {
        expect(row.job, id).toBeTruthy();
        expect(demo.replies[row.id].blocked?.waiting_on_user, id).toEqual({ job: row.job, number: Number(row.id.slice(3)), what: demo.note });
      }
    }

    // Every position in the file was reached by a real move, and no real move left the file.
    expect([...order].sort()).toEqual(Object.keys(demo.states).sort());
    expect(Object.keys(demo.replies).sort()).toEqual(demo.steps.filter((step) => step.n >= demo.states[demo.opening.at].step!.number).map((step) => step.id).sort());
    expect(moves).toBeGreaterThan(order.length);
    // No mission token is kept: the page never shows one.
    const text = JSON.stringify(demo);
    for (const token of tokens.values()) expect(text.includes(token)).toBe(false);
    expect(text).not.toMatch(/m1\.eyJ/);
  });

  it("carries no long dash, in the replies or in the words around them", () => {
    const dash = /[\u2013\u2014]/;
    expect(readFileSync(join(process.cwd(), DEMO_MISSION_FILE), "utf8")).not.toMatch(dash);
    for (const file of ["src/components/mission-demo.tsx", "scripts/demo-mission.ts", "src/app/go/page.tsx", "src/components/go-composer.tsx", "src/lib/go.ts"]) {
      expect(readFileSync(join(process.cwd(), file), "utf8"), file).not.toMatch(dash);
    }
  });
});

describe("playing the agent", () => {
  const jobs = demo.steps.filter((step) => step.job);
  const first = jobs[0];
  const second = jobs[1];

  it("opens on the first job with the refusal already there", () => {
    expect(demo.opening).toEqual({ at: first.id, after: "claim" });
    const { at, turns } = playMission(["claim"]);
    expect(at).toBe(first.id);
    expect(turns).toHaveLength(1);
    // The refusal is the gate's own, fetched here from the function.
    const real = nextStep({ mission: openMission().token, outcome: "done" });
    expect(real.status).toBe("retry");
    expect(turns[0].reply).toEqual({ status: "retry", retry_hint: real.retry_hint });
    expect(turns[0].reply.retry_hint!.length).toBeGreaterThan(40);
    expect(turns[0].said).toBe(1);
  });

  it("moves to the next job on a proof line", () => {
    const { at, turns } = playMission(["claim", "proof"]);
    expect(at).toBe(second.id);
    expect(turns[1]).toMatchObject({ from: first.id, step: first.id, move: "proof", to: second.id, said: 0 });
    expect(turns[1].reply.status).toBe("in_progress");
    expect(demo.states[at].progress).toBe(`${second.n - 1}/${total}`);
  });

  it("puts a blocked job on the waiting list and carries on", () => {
    const { at, turns } = playMission(["claim", "proof", "blocked"]);
    const third = jobs[2];
    expect(at).toBe(positionId(third.id, [2]));
    expect(demo.states[at].waiting).toEqual([2]);
    expect(demo.states[at].step!.id).toBe(third.id);
    expect(turns[2].reply).toEqual({ status: "in_progress", waiting_on_user: { job: second.job, number: 2, what: DEMO_MISSION_NOTE } });
  });

  it("ends on a report of what was proved and what waits on the owner", () => {
    const path: MissionMove[] = ["claim", "proof", "blocked", "proof", "proof", "proof", "claim"];
    const { at, turns } = playMission(path);
    expect(turns).toHaveLength(path.length);
    const end = demo.states[at];
    expect(end.step).toBeUndefined();
    expect(end.summary!.done).toEqual(demo.steps.filter((step) => step.id !== second.id).map((step) => step.id));
    expect(end.summary!.skipped).toEqual([second.id]);
    expect(end.summary!.waiting_on_user).toHaveLength(1);
    expect(end.summary!.waiting_on_user![0]).toContain(second.job!);
    expect(turns[turns.length - 1].reply.status).toBe("complete");
    // Once it is complete there is nothing left to send.
    expect(playMission([...path, "claim", "proof", "blocked"]).turns).toHaveLength(path.length);
  });

  it("counts how often done was said on a step, and starts the count again on the next one", () => {
    const answers = demo.replies[first.id].claim!;
    const said = Array.from({ length: answers.length + 2 }, () => "claim" as const);
    const { at, turns } = playMission(said);
    expect(at).toBe(first.id);
    turns.forEach((turn, index) => {
      expect(turn.said).toBe(index + 1);
      expect(turn.reply).toBe(answers[Math.min(index, answers.length - 1)]);
      expect(turn.to).toBe(turn.from);
    });
    const next = playMission([...said, "proof", "claim"]);
    expect(next.turns[next.turns.length - 1]).toMatchObject({ step: second.id, said: 1, reply: demo.replies[second.id].claim![0] });
  });

  it("leaves out a move the step does not offer", () => {
    const toSweep: MissionMove[] = ["claim", "proof", "proof", "proof", "proof"];
    expect(playMission(toSweep).at).toBe("sweep");
    expect(playMission([...toSweep, "blocked"]).turns).toHaveLength(toSweep.length);
    const toReport: MissionMove[] = [...toSweep, "proof"];
    expect(playMission(toReport).at).toBe("report");
    expect(playMission([...toReport, "proof", "blocked"]).turns).toHaveLength(toReport.length);
    expect(playMission([...toReport, "claim"]).at).toBe("complete");
  });
});

describe("the mission demo on the page", () => {
  it("keeps one name on each button", () => {
    expect(MISSION_MOVE_LABEL).toEqual({ claim: "Say it's done", proof: "Paste the test output", blocked: "Blocked: I need your brand colours" });
    for (const played of [undefined, ["claim", "proof", "blocked"], ["claim", "proof", "proof", "proof", "proof", "proof", "claim"]] as const) {
      const html = render(played);
      for (const label of Object.values(MISSION_MOVE_LABEL)) expect(read(html).split(label).length - 1, label).toBe(1);
      expect((html.match(/<button/g) ?? []).length).toBe(played ? 4 : 3);
    }
  });

  it("opens with the real refusal, the message, every job and the progress, before anything is pressed", () => {
    const html = render();
    const text = read(html);
    const refusal = demo.replies[demo.steps[1].id].claim![0];
    expect(text).toContain(refusal.retry_hint!);
    expect(text).toContain(`Tact answered ${refusal.status}`);
    expect(text).toContain(demo.message);
    for (const step of demo.steps) expect(text, step.id).toContain(step.job ?? step.check);
    expect(text).toContain(`Step 2 of ${total}`);
    expect(text).toContain(`Tact made it ${total} steps`);
    expect(html).toMatch(new RegExp(`role="progressbar"[^>]*aria-valuemax="${total}"[^>]*aria-valuenow="1"`));
    // Nothing is waiting yet, and no proof line has been sent.
    expect(text).not.toMatch(/waiting on you/i);
    expect(text).not.toContain(demo.proofs[demo.steps[1].id]);
    expect(text).toContain("not sent");
    // No button is off on a job, and the first press is not animated in.
    expect(html).not.toContain('aria-disabled="true"');
    expect(html).not.toContain("animate-rise");
  });

  it("shows the proof line that passed a job, and the next job's instruction as Tact wrote it", () => {
    const text = read(render(["claim", "proof"]));
    const second = demo.steps[2];
    expect(text).toContain(demo.proofs[demo.steps[1].id]);
    expect(text).toContain("Tact answered in_progress");
    expect(text).toContain(second.do);
    expect(text).toContain(second.gate!);
    expect(text).toContain(`Step 3 of ${total}`);
  });

  it("lists a blocked job under Waiting on you with what the owner must do", () => {
    const html = render(["claim", "proof", "blocked"]);
    const text = read(html);
    expect(text).toContain("1 waiting on you");
    expect(text).toContain("Waiting on you");
    expect(text).toContain(`Put on your waiting list: job 2, ${demo.note}`);
    expect(text).toContain(`Job 2${demo.note}`);
    expect(html).toContain(`aria-valuetext="3 of ${total} steps closed, 1 waiting on you"`);
  });

  it("says why a button is off on the steps that are not jobs", () => {
    const sweep = render(["claim", "proof", "proof", "proof", "proof"]);
    expect((sweep.match(/aria-disabled="true"/g) ?? []).length).toBe(1);
    expect(read(sweep)).toContain("Only a job can go on your waiting list.");
    const report = render(["claim", "proof", "proof", "proof", "proof", "proof"]);
    expect((report.match(/aria-disabled="true"/g) ?? []).length).toBe(2);
    expect(read(report)).toContain("This step has no proof gate.");
    // Each button that is off points at the line that says why.
    for (const html of [sweep, report]) {
      const hint = /<p id="([^"]+)"[^>]*>(?:Only a job|This step has no proof gate)/.exec(html)?.[1];
      expect(hint).toBeTruthy();
      expect(html).toContain(`aria-describedby="${hint}"`);
    }
  });

  it("ends with the report: each proved step with its line, each waiting job, and what Tact told the agent", () => {
    const path: MissionMove[] = ["claim", "proof", "blocked", "proof", "proof", "proof", "claim"];
    const end = demo.states[playMission(path).at];
    const text = read(render(path));
    expect(text).toContain("Mission complete");
    expect(text).toContain(demo.replies.report.claim![0].next!);
    expect(text).toContain(`${DEMO_MISSION_JOBS - 1} of ${DEMO_MISSION_JOBS} jobs proved, 1 waiting on you.`);
    for (const id of end.summary!.done) {
      const step = demo.steps.find((row) => row.id === id)!;
      // A step with a gate is in the report with the line that passed it. A step without one has no line to show.
      if (step.gate) expect(text.split(demo.proofs[id]).length - 1, id).toBe(2);
      else expect(demo.proofs[id], id).toBeUndefined();
    }
    for (const line of end.summary!.waiting_on_user!) expect(text).toContain(line);
    expect(text).toContain(end.summary!.note);
    expect(text).not.toContain(demo.proofs.job2);
    // All three buttons are off, with the reason, and Start again is there.
    const html = render(path);
    expect((html.match(/aria-disabled="true"/g) ?? []).length).toBe(3);
    expect(text).toContain("Start again");
  });

  it("prints nothing as markup: the replies are text", () => {
    // The gate's example proof line contains an angle-bracket placeholder. It must reach the page escaped.
    const refusal = demo.replies[demo.steps[1].id].claim![0].retry_hint!;
    const html = render();
    if (/[<>]/.test(refusal)) {
      expect(html).not.toContain(refusal);
      expect(html).toContain("&lt;");
    }
    expect(html).not.toMatch(/dangerouslySetInnerHTML|<script/);
  });
});
