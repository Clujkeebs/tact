"use client";

import { useId, useState } from "react";
import raw from "@/data/demo-mission.generated.json";

/**
 * The visitor plays the agent on a mission of four jobs.
 *
 * Nothing here is typed by hand that the mission code can say. Every reply is
 * what `nextStep` returned for that move, saved by `scripts/demo-mission.ts`
 * for every order of moves, and `tests/demo-mission.test.ts` fails when the
 * file and the code drift apart. The page sends nothing: a move is a lookup.
 */

export type MissionMove = "claim" | "proof" | "blocked";

export interface MissionWaiting {
  job: string;
  number: number;
  what: string;
}

/** The part of a `next_step` reply the demo shows. */
export interface MissionReply {
  status: string;
  retry_hint?: string;
  ask_user?: string;
  waiting_on_user?: MissionWaiting;
  /** Kept for the last reply only, which has no step to return. */
  next?: string;
}

/** One position of the mission: the step it is on and the jobs waiting on the user. */
export interface MissionDemoState {
  progress: string;
  /** Missing when the mission is complete. `do` is set where it differs from the plan's. */
  step?: { number: number; of: number; id: string; do?: string };
  /** Job numbers on the user's waiting list, in the order they were put there. */
  waiting: number[];
  /** Where a move leads. Saying done is listed only where it moves the mission. */
  go?: Partial<Record<MissionMove, string>>;
  summary?: { done: string[]; skipped: string[]; waiting_on_user?: string[]; note: string };
}

export interface MissionDemoData {
  message: string;
  /** What the agent says when a job is blocked. */
  note: string;
  /** The proof line sent on each gated step. */
  proofs: Record<string, string>;
  steps: { n: number; id: string; do: string; check: string; job?: string; gate?: string }[];
  /** The demo opens after one saved move, so the first refusal is already on the page. */
  opening: { at: string; after: MissionMove };
  /** Per step. Saying done is answered in order: first time, second time, and so on until the answer stops changing. */
  replies: Record<string, { claim?: MissionReply[]; proof?: MissionReply; blocked?: MissionReply }>;
  states: Record<string, MissionDemoState>;
}

export const missionDemo = raw as MissionDemoData;
const demo = missionDemo;

const MOVES: MissionMove[] = ["claim", "proof", "blocked"];
/** A button keeps its name on every step. */
export const MISSION_MOVE_LABEL: Record<MissionMove, string> = {
  claim: "Say it's done",
  proof: "Paste the test output",
  blocked: `Blocked: ${demo.note}`,
};
const OPENING: readonly MissionMove[] = [demo.opening.after];

export interface MissionTurn {
  /** The position the move was made on. */
  from: string;
  /** The step that position was on. */
  step: string;
  move: MissionMove;
  to: string;
  reply: MissionReply;
  /** How often done has now been said on this step without the mission moving. */
  said: number;
}

/** Replays moves from the opening position. A move the step does not offer is left out. */
export function playMission(moves: readonly MissionMove[]): { at: string; turns: MissionTurn[] } {
  let at = demo.opening.at;
  let said = 0;
  const turns: MissionTurn[] = [];
  for (const move of moves) {
    const state = demo.states[at];
    const table = state?.step ? demo.replies[state.step.id] : undefined;
    if (!state?.step || !table) continue;
    if (move === "claim") {
      const answers = table.claim;
      if (!answers?.length) continue;
      const to = state.go?.claim ?? at;
      said = to === at ? said + 1 : 0;
      turns.push({ from: at, step: state.step.id, move, to, reply: answers[Math.min(Math.max(said, 1), answers.length) - 1], said });
      at = to;
    } else {
      const to = state.go?.[move];
      const reply = table[move];
      if (!to || !reply) continue;
      said = 0;
      turns.push({ from: at, step: state.step.id, move, to, reply, said });
      at = to;
    }
  }
  return { at, turns };
}

type RowState = "done" | "proved" | "waiting" | "now" | "todo";

function rowLabel(id: string) {
  const job = /^job(\d+)$/.exec(id);
  return job ? `Job ${job[1]}` : id.charAt(0).toUpperCase() + id.slice(1);
}

const ROW_SAYS: Record<RowState, string> = {
  done: "done",
  proved: "proved",
  waiting: "waiting on you",
  now: "now",
  todo: "to do",
};

function Mark({ state }: { state: RowState }) {
  const box = "mt-[3px] grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border";
  if (state === "done" || state === "proved") {
    return (
      <span aria-hidden="true" className={`${box} border-accent bg-accent text-accent-ink`}>
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="m2 5.2 2.1 2.1L8 3" />
        </svg>
      </span>
    );
  }
  if (state === "waiting") {
    return (
      <span aria-hidden="true" className={`${box} border-accent text-accent`}>
        <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor">
          <rect x="2.4" y="2" width="1.8" height="6" rx="0.5" />
          <rect x="5.8" y="2" width="1.8" height="6" rx="0.5" />
        </svg>
      </span>
    );
  }
  if (state === "now") {
    return (
      <span aria-hidden="true" className={`${box} border-ink`}>
        <span className="h-1.5 w-1.5 rounded-full bg-ink" />
      </span>
    );
  }
  return <span aria-hidden="true" className={`${box} border-line`} />;
}

/** One bar per step. A step waiting on the owner is striped: passed, not proved. */
const SEGMENT: Record<RowState, string> = {
  done: "bg-accent",
  proved: "bg-accent",
  waiting: "bg-[repeating-linear-gradient(135deg,var(--color-accent)_0_3px,transparent_3px_6px)] ring-1 ring-inset ring-accent/70",
  now: "bg-ink",
  todo: "bg-line/45",
};

/**
 * `played` is the list of moves already made when the demo opens. It defaults
 * to the one saved move, so the first refusal is on the page before a click.
 */
export function MissionDemo({ played = OPENING, className = "" }: { played?: readonly MissionMove[]; className?: string }) {
  const [moves, setMoves] = useState<readonly MissionMove[]>(played);
  // Motion answers a press. The saved first reply is simply there when the page opens.
  const [pressed, setPressed] = useState(false);
  const send = (next: readonly MissionMove[]) => {
    setPressed(true);
    setMoves(next);
  };
  const ask = useId();
  const hint = useId();
  const { at, turns } = playMission(moves);
  const state = demo.states[at];
  const total = demo.steps.length;
  const step = state.step ? demo.steps[state.step.number - 1] : null;
  const last = turns[turns.length - 1];
  const reply = last?.reply;
  const refused = Boolean(last && last.to === last.from);
  const proofOf = (id: string) => (turns.some((turn) => turn.step === id && turn.move === "proof") ? demo.proofs[id] : undefined);
  const waitingOf = (number: number) => demo.replies[`job${number}`]?.blocked?.waiting_on_user;

  const rows = demo.steps.map((row) => {
    const number = state.step?.number ?? total + 1;
    const status: RowState =
      row.n === number ? "now"
      : row.n > number ? "todo"
      : turns.some((turn) => turn.step === row.id && turn.move === "blocked") ? "waiting"
      : proofOf(row.id) ? "proved"
      : "done";
    return { ...row, status, label: rowLabel(row.id), proof: proofOf(row.id) };
  });
  const closed = Number(state.progress.split("/")[0]);
  const jobs = rows.filter((row) => row.job);
  // The report lists what the mission's own summary says was done: its gated steps, each with the line that passed the gate.
  const reported = rows.filter((row) => row.gate && state.summary?.done.includes(row.id));
  const table = step ? demo.replies[step.id] : undefined;
  // The steps the demo did itself before the visitor takes over.
  const first = demo.states[demo.opening.at].step?.number ?? 1;
  const skipped = demo.steps.filter((row) => row.n < first && !row.gate);
  const offered = (move: MissionMove) => (move === "claim" ? Boolean(table?.claim?.length) : Boolean(state.go?.[move]));
  const whyNot = !step
    ? "The mission is complete. Start again to try another order."
    : !step.gate
      ? "This step has no proof gate. Every job already has its proof or its blocker, so done is accepted now."
      : !offered("blocked")
        ? "Only a job can go on your waiting list. A blocker on this step stops the mission to ask you."
        : "";
  const announce = !reply
    ? ""
    : !state.step
      ? `Tact answered ${reply.status}. The mission is complete and the report is below.`
      : `Tact answered ${reply.status}. ${refused ? "Still" : "Now"} on step ${state.step.number} of ${state.step.of}.`;

  return (
    <div role="group" aria-label="Mission demo. You play the agent." className={`[container-type:inline-size] ${className}`}>
      <div className="rounded-card border border-line/60">
        <div className="px-5 pt-5 sm:px-6">
          <div className="flex items-baseline justify-between gap-4 text-sm">
            <p className="font-medium text-ink">{state.step ? `Step ${state.step.number} of ${state.step.of}` : "Mission complete"}</p>
            {state.waiting.length > 0 && <p className="text-accent">{state.waiting.length} waiting on you</p>}
          </div>
          <div
            role="progressbar"
            aria-label="Mission progress"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={closed}
            aria-valuetext={`${closed} of ${total} steps closed${state.waiting.length ? `, ${state.waiting.length} waiting on you` : ""}`}
            className="mt-3 grid grid-flow-col auto-cols-fr gap-1"
          >
            {rows.map((row) => (
              <span key={row.id} className={`h-1.5 rounded-full motion-safe:transition-colors motion-safe:duration-300 ${SEGMENT[row.status]}`} />
            ))}
          </div>
        </div>

        <div className="grid [@container_(min-width:820px)]:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className="min-w-0 px-5 pb-5 pt-5 sm:px-6 sm:pb-6">
            <div className="min-h-[6.25rem] [@container_(min-width:440px)]:min-h-[4.75rem]">
              {step ? (
                <>
                  <p className="eyebrow">{rowLabel(step.id)}</p>
                  {step.job ? (
                    <p className="mt-1 font-heading text-[1.25rem] italic leading-[1.3] text-ink">{step.job}</p>
                  ) : (
                    <p className="mt-1 text-[15px] leading-relaxed text-ink">{step.check}</p>
                  )}
                </>
              ) : (
                <>
                  <p className="eyebrow">Report</p>
                  <p className="mt-1 text-[15px] leading-relaxed text-ink">
                    {jobs.filter((row) => row.status === "proved").length} of {jobs.length} jobs proved
                    {state.waiting.length ? `, ${state.waiting.length} waiting on you` : ""}.
                  </p>
                </>
              )}
            </div>

            <div className="mt-4 flex min-h-10 flex-wrap items-center justify-between gap-x-4">
              <p id={ask} className="text-sm text-muted">Play the agent. What do you send?</p>
              {turns.length > OPENING.length && (
                <button type="button" onClick={() => send(OPENING)} className="min-h-10 text-sm text-ink underline decoration-line underline-offset-4 hover:decoration-accent">
                  Start again
                </button>
              )}
            </div>
            <div role="group" aria-labelledby={ask} className="mt-1 flex flex-wrap gap-2">
              {MOVES.map((move) => {
                const on = offered(move);
                return (
                  <button
                    key={move}
                    type="button"
                    aria-disabled={!on}
                    aria-describedby={!on && whyNot ? hint : undefined}
                    onClick={() => on && send([...moves, move])}
                    className={`btn-ghost px-4 text-left ${on ? "" : "cursor-not-allowed opacity-45 hover:border-line/80 hover:bg-transparent"}`}
                  >
                    {MISSION_MOVE_LABEL[move]}
                  </button>
                );
              })}
            </div>
            {whyNot && <p id={hint} className="mt-2.5 text-[13px] leading-snug text-muted">{whyNot}</p>}
            <p role="status" className="sr-only">{announce}</p>

            {last && reply && (
              <div key={turns.length} className={`mt-4 ${pressed ? "motion-safe:animate-rise" : ""}`}>
                <div className="rounded-t-[3px] border border-b-0 border-line/50 bg-background/60 px-4 py-3 sm:px-5">
                  <p className="eyebrow">Sent to Tact</p>
                  <dl className="mt-1.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-0.5 font-mono text-[12.5px] leading-relaxed">
                    <dt className="text-muted">outcome</dt>
                    <dd className="text-ink">{last.move === "blocked" ? "blocked" : "done"}</dd>
                    {last.move === "blocked" ? (
                      <>
                        <dt className="text-muted">note</dt>
                        <dd className="text-ink">{demo.note}</dd>
                      </>
                    ) : (
                      <>
                        <dt className="text-muted">evidence.proof</dt>
                        <dd className={last.move === "proof" ? "text-ink [overflow-wrap:anywhere]" : "text-muted"}>{last.move === "proof" ? demo.proofs[last.step] : "not sent"}</dd>
                      </>
                    )}
                  </dl>
                </div>

                <div className="sheet rounded-t-none px-4 pb-5 pt-4 sm:px-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <p className="sheet-quiet text-[13px] font-medium">
                      Tact answered{" "}
                      <span className={`sheet-code ml-0.5 text-[color:var(--sheet-ink)] ${refused ? "sheet-mark" : ""}`}>{reply.status}</span>
                    </p>
                    {reply.retry_hint && last.said > 1 && <p className="sheet-quiet text-[12.5px]">Refused {last.said} times on this step</p>}
                  </div>

                  {reply.retry_hint && <p className="mt-3 max-w-[64ch] [overflow-wrap:anywhere]">{reply.retry_hint}</p>}
                  {reply.ask_user && <p className="mt-3 max-w-[64ch] [overflow-wrap:anywhere]">{reply.ask_user}</p>}

                  {reply.waiting_on_user && (
                    <p className="mt-3">
                      <span className="sheet-quiet">Put on your waiting list:</span>{" "}
                      <span className="sheet-mark">
                        job {reply.waiting_on_user.number}, {reply.waiting_on_user.what}
                      </span>
                    </p>
                  )}

                  {!refused && step && (
                    <>
                      <p className="mt-3 max-w-[64ch] [overflow-wrap:anywhere]">{state.step?.do ?? step.do}</p>
                      {step.gate && <p className="sheet-quiet mt-3 max-w-[64ch] text-[12.5px] leading-normal">{step.gate}</p>}
                    </>
                  )}

                  {state.summary && (
                    <>
                      {reply.next && <p className="mt-3">{reply.next}</p>}
                      <div className="mt-4 border-t border-[color:var(--sheet-rule)] pt-4">
                        <p className="sheet-quiet text-[13px] font-medium">Proved</p>
                        <ul className="mt-2 space-y-2.5">
                          {reported.map((row) => (
                            <li key={row.id}>
                              <span className="font-medium">{row.label}</span>
                              {row.job && <span className="sheet-said !text-[15.5px]"> {row.job}</span>}
                              <span className="sheet-note block [overflow-wrap:anywhere]">{demo.proofs[row.id]}</span>
                            </li>
                          ))}
                        </ul>
                        {state.summary.waiting_on_user && (
                          <>
                            <p className="sheet-quiet mt-4 text-[13px] font-medium">Waiting on you</p>
                            <ul className="mt-2 space-y-2.5">
                              {state.summary.waiting_on_user.map((line, index) => (
                                <li key={line}>
                                  <span className="block">{line}</span>
                                  <span className="sheet-mark">{waitingOf(state.waiting[index])?.what}</span>
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                        <p className="sheet-quiet mt-4 text-[13px] font-medium">Tact told the agent</p>
                        <p className="mt-2 max-w-[64ch]">{state.summary.note}</p>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="min-w-0 border-t border-line/50 px-5 pb-5 pt-5 sm:px-6 sm:pb-6 [@container_(min-width:820px)]:order-first [@container_(min-width:820px)]:border-r [@container_(min-width:820px)]:border-t-0">
            <p className="eyebrow">You told your agent</p>
            <p className="mt-2 font-heading text-[1.0625rem] italic leading-[1.45] text-ink">{demo.message}</p>

            <p className="eyebrow mt-6">Tact made it {total} steps</p>
            <ol className="mt-3 space-y-3">
              {rows.map((row) => (
                <li key={row.id} className="grid grid-cols-[1rem_3.25rem_minmax(0,1fr)] gap-x-3">
                  <Mark state={row.status} />
                  <span className={`text-sm leading-[1.45] ${row.status === "todo" ? "text-muted" : "font-medium text-ink"}`}>{row.label}</span>
                  <span className="min-w-0">
                    {row.job ? (
                      <span className={`block font-heading text-base italic leading-snug ${row.status === "todo" ? "text-muted" : "text-ink"}`}>{row.job}</span>
                    ) : (
                      <span className={`block text-sm leading-[1.45] ${row.status === "now" ? "text-ink" : "text-muted"}`}>{row.check}</span>
                    )}
                    {row.status === "proved" && <span className="mt-1 block font-mono text-xs leading-normal text-muted [overflow-wrap:anywhere] motion-safe:animate-rise">{row.proof}</span>}
                    <span className="sr-only"> ({ROW_SAYS[row.status]})</span>
                  </span>
                </li>
              ))}
            </ol>

            {state.waiting.length > 0 && (
              <div className="mt-6 rounded-control border border-accent/50 px-4 py-3.5">
                <p className="text-sm font-medium text-accent">Waiting on you</p>
                <ul className="mt-2 space-y-1.5">
                  {state.waiting.map((number) => {
                    const item = waitingOf(number);
                    return item ? (
                      <li key={number} className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 text-sm leading-snug">
                        <span className="font-medium text-ink">Job {item.number}</span>
                        <span className="text-ink">{item.what}</span>
                      </li>
                    ) : null;
                  })}
                </ul>
              </div>
            )}

            <p className="mt-6 max-w-[68ch] text-xs leading-relaxed text-muted">
              Every reply here was saved from the code your agent calls. The test output is a sample. Nothing you press is sent anywhere. Tact does not run the
              tests: it will not take done without a line that says which check ran and what came back.
              {skipped.length > 0 && ` ${skipped.length === 1 ? `Step ${skipped[0].n} has` : `Steps ${skipped[0].n} to ${skipped[skipped.length - 1].n} have`} no gate, so the demo starts on step ${first}.`}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
