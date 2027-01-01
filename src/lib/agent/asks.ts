/**
 * The asks ledger.
 *
 * What a user asks for lives in the conversation, and the conversation is
 * what gets lost: it is compacted, a new session starts, or a later message
 * takes over and the earlier one is never mentioned again. The ledger keeps
 * every ask on the server, per project, until it is done with proof, waiting
 * on the user, or dropped in the user's own words.
 *
 * Every start shows what is still open. finish accounts for each ask of the
 * run it closes, and "done" is not accepted while one of several asks is
 * unaccounted for. An ask said again after it was reported done is reopened,
 * and the reply says so.
 */
import { z } from "zod";
import type { Store } from "../store/types";
import { proofProblem, type ProofFlaw } from "./proof";

export type AskState = "open" | "done" | "waiting" | "dropped";

export interface Ask {
  id: string;
  project: string;
  /** The ask in the user's words, filler removed. */
  text: string;
  state: AskState;
  /** The run whose message said it last, and its place in that message, counted from 1. */
  run: string;
  n: number;
  said_at: string;
  last_said_at: string;
  /** How many messages have asked for it. */
  times: number;
  /** done: the check that was run and what it returned. waiting: what the user must do. dropped: why. */
  note?: string;
  closed_at?: string;
  /** Asked again after it was reported done, this many times. */
  reopened?: number;
  /** When its state was last changed by hand or by a finish. */
  changed_at?: string;
}

export const ASK_LIMITS = {
  /** Characters kept of an ask and of its note. */
  text: 240,
  note: 240,
  /** Asks recorded from one message: the job list and the asks said after it. */
  perMessage: 36,
  /** Open and waiting asks kept per project. */
  perProject: 60,
  /** Asks kept per account, open and closed. */
  total: 300,
  /** Lines of earlier asks one reply shows. */
  shown: 8,
  /** Days a closed ask is kept for the record, and an open one nobody has said or moved again. */
  closedDays: 30,
  openDays: 180,
  /** Days after "done" in which the same ask said again reopens it. */
  reopenDays: 21,
  /** Characters a proof must have to close an ask as done. */
  proof: 8,
} as const;

const TTL_SECONDS = 60 * 60 * 24 * ASK_LIMITS.openDays;
const DAY_MS = 24 * 60 * 60 * 1000;
const key = (userId: string) => `asks:v1:${userId}`;

const squeeze = (text: string) => text.replace(/\s+/g, " ").trim();

/** Why a proof line was not taken, in a few words. */
const FLAW_WORDS: Record<ProofFlaw, string> = {
  empty: "too short",
  claim: "it is a claim",
  hedged: "it is a guess",
  work_report: "it says what changed, not what was checked",
  did_not_run: "the check did not run",
};

function clip(text: string, max: number): string {
  const clean = squeeze(text);
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 30)).replace(/[,;:\s]+$/, "")}…`;
}

const STOP = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "your", "our", "their", "all", "any", "more", "some", "have", "has", "can", "will", "should", "must", "need", "needs", "want",
  "make", "get", "also", "then", "them", "they", "you", "are", "was", "its", "it's", "fix", "please", "just", "about", "what", "when", "how", "not", "but",
]);

/** The words of an ask that carry its meaning. A number always does: "fix issue 12" is not "fix issue 15". */
function content(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9 ]+/g, " ")
      .split(" ")
      .map((word) => word.replace(/(?:ing|ed|es|s)$/, ""))
      .filter((word) => (word.length > 2 || /\d/.test(word)) && !STOP.has(word)),
  );
}

const plain = (text: string) => squeeze(text).toLowerCase();

/** The words of two asks and how many they share. */
function overlap(a: string, b: string) {
  const left = content(a);
  const right = content(b);
  return { left: left.size, right: right.size, shared: [...left].filter((word) => right.has(word)).length };
}

/**
 * Two asks are the same when one says nothing the other does not, and covers at least half of it.
 * "Write a post about pricing" and "write a post about security" each name something the other
 * lacks, so they are two asks. A short ask inside a long one is not the same ask either: "add
 * tests" is not "add tests, a dark mode and a pricing page".
 */
export function sameAsk(a: string, b: string): boolean {
  const { left, right, shared } = overlap(a, b);
  if (left === 0 || right === 0) return plain(a) === plain(b);
  return shared === Math.min(left, right) && shared / Math.max(left, right) >= 0.5;
}

/** Looser: for a job carried on by name, which reaches the ledger cut short and may end mid-word. */
function closeTo(a: string, b: string): boolean {
  const { left, right, shared } = overlap(a, b);
  if (left === 0 || right === 0) return plain(a) === plain(b);
  return shared / Math.min(left, right) >= 0.75 && shared / Math.max(left, right) >= 0.5;
}

/** A short stable id: the same ask in the same project at the same moment always gets the same one. */
function askId(project: string, text: string, stamp: string, index: number): string {
  let hash = 2166136261;
  for (const char of `${project}|${text}|${stamp}|${index}`) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return `a${(hash >>> 0).toString(36).padStart(7, "0")}`;
}

const isOpen = (ask: Ask) => ask.state === "open" || ask.state === "waiting";

export async function readAsks(store: Store, userId: string): Promise<Ask[]> {
  const entry = await store.cacheGet(key(userId));
  return Array.isArray(entry?.output) ? (entry.output as Ask[]).map((ask) => (ask.state === "waiting" && agentsOwnWork(ask.note ?? "") ? { ...ask, state: "open" } : { ...ask })) : [];
}

async function writeAsks(store: Store, userId: string, list: Ask[]) {
  await store.cacheSet({ key: key(userId), tool: "asks", output: list, ttlSeconds: TTL_SECONDS });
}

/**
 * Keep the ledger inside its limits. Closed asks go first, oldest first. An open ask goes when nobody
 * has said it or moved it for months. It is never removed silently before that: past the per-project
 * cap the oldest is closed as dropped with a note saying why.
 */
function prune(list: Ask[], now: Date): { kept: Ask[]; capped: Ask[] } {
  const since = (days: number) => now.getTime() - days * DAY_MS;
  let kept = list.filter((ask) =>
    isOpen(ask)
      ? Math.max(Date.parse(ask.last_said_at), ask.changed_at ? Date.parse(ask.changed_at) : 0) >= since(ASK_LIMITS.openDays)
      : !ask.closed_at || Date.parse(ask.closed_at) >= since(ASK_LIMITS.closedDays),
  );
  const capped: Ask[] = [];
  const projects = new Set(kept.map((ask) => ask.project));
  for (const project of projects) {
    const open = kept.filter((ask) => ask.project === project && isOpen(ask)).sort((a, b) => (a.last_said_at < b.last_said_at ? -1 : 1));
    for (const ask of open.slice(0, Math.max(0, open.length - ASK_LIMITS.perProject))) {
      ask.state = "dropped";
      ask.closed_at = now.toISOString();
      ask.note = `Closed by the cap of ${ASK_LIMITS.perProject} open asks in one project. Say it again to bring it back.`;
      capped.push(ask);
    }
  }
  if (kept.length > ASK_LIMITS.total) {
    const closed = kept.filter((ask) => !isOpen(ask)).sort((a, b) => ((a.closed_at ?? "") < (b.closed_at ?? "") ? -1 : 1));
    const remove = new Set(closed.slice(0, kept.length - ASK_LIMITS.total).map((ask) => ask.id));
    kept = kept.filter((ask) => !remove.has(ask.id));
  }
  return { kept, capped };
}

export interface RecordedAsks {
  /** The asks of this message, in the order said. */
  mine: Ask[];
  /** Which of them were already on the ledger: said before and still open. */
  repeated: Ask[];
  /** Which of them had been reported done and are open again because the user asked again. */
  reopened: Ask[];
  /** Asks from earlier messages in this project that are still open or waiting. */
  earlier: Ask[];
}

/**
 * Put the asks of one message on the ledger. An ask already there is not
 * added twice: it is counted again, and it now belongs to this run.
 *
 * Work that is carried on rather than asked for again is adopted, not counted:
 * `carries` names jobs a "continue" picks back up (an open ask that matches moves
 * to this run, and nothing new is recorded), and `from` is the run a resumed
 * mission started in (its asks move to this run with their numbers).
 */
export async function recordAsks(
  store: Store,
  userId: string,
  input: { project: string; run: string; asks: string[]; carries?: string[]; from?: string },
  now = new Date(),
): Promise<RecordedAsks> {
  const stamp = now.toISOString();
  const { kept } = prune(await readAsks(store, userId), now);
  const mine: Ask[] = [];
  const repeated: Ask[] = [];
  const reopened: Ask[] = [];
  const reopenFrom = now.getTime() - ASK_LIMITS.reopenDays * DAY_MS;
  if (input.from && input.from !== input.run) {
    for (const ask of kept.filter((entry) => entry.run === input.from && entry.project === input.project).sort((a, b) => a.n - b.n)) {
      ask.run = input.run;
      mine.push(ask);
    }
  }
  for (const raw of input.carries ?? []) {
    const match = kept.find((ask) => ask.project === input.project && ask.state === "open" && !mine.includes(ask) && closeTo(ask.text, raw));
    if (!match) continue;
    match.run = input.run;
    match.n = mine.length + 1;
    mine.push(match);
  }
  // The number is the ask's place in the list, whatever is left out of it: a mission closes ask 5 with the proof of job 5.
  const first = mine.length + 1;
  const taken = new Set<string>();
  input.asks.slice(0, ASK_LIMITS.perMessage).forEach((raw, index) => {
    const text = clip(raw.replace(/^fix:\s*/i, "Fix: "), ASK_LIMITS.text);
    // Within one message only the same words are the same ask: the user listed the rest one by one.
    if (text.length < 3 || taken.has(plain(text))) return;
    taken.add(plain(text));
    const n = first + index;
    const known = kept.filter(
      (ask) => ask.project === input.project && !mine.includes(ask) && (isOpen(ask) || (ask.state === "done" && !!ask.closed_at && Date.parse(ask.closed_at) >= reopenFrom)),
    );
    const match = known.find((ask) => plain(ask.text) === plain(text)) ?? known.find((ask) => sameAsk(ask.text, text));
    if (!match) {
      const ask: Ask = { id: askId(input.project, text, stamp, n), project: input.project, text, state: "open", run: input.run, n, said_at: stamp, last_said_at: stamp, times: 1 };
      kept.push(ask);
      mine.push(ask);
      return;
    }
    // The same run starting twice (a retry) does not count as the user asking again.
    const again = match.run !== input.run;
    if (again) match.times += 1;
    // Said again with more in it: the fuller wording is the ask now.
    if (content(text).size > content(match.text).size) match.text = text;
    match.last_said_at = stamp;
    match.run = input.run;
    match.n = n;
    if (match.state === "done") {
      match.state = "open";
      match.reopened = (match.reopened ?? 0) + 1;
      match.note = clip(`Reported done, then asked for again${match.note ? `. It was closed with: ${match.note}` : ""}`, ASK_LIMITS.note);
      delete match.closed_at;
      reopened.push(match);
    } else if (match.state === "waiting") {
      // Asked again while it waited on the user: they may have done their part, so it is checked again.
      match.state = "open";
      match.note = clip(`Was waiting on the user${match.note ? `: ${match.note}` : ""}. Asked again, so check whether that is now in place`, ASK_LIMITS.note);
      if (again) repeated.push(match);
    } else if (again) repeated.push(match);
    mine.push(match);
  });
  const after = prune(kept, now);
  await writeAsks(store, userId, after.kept);
  const own = new Set(mine.map((ask) => ask.id));
  // Said most often first, then newest first: what the user keeps asking for is what they most want.
  const earlier = after.kept
    .filter((ask) => ask.project === input.project && isOpen(ask) && !own.has(ask.id))
    .sort((a, b) => b.times - a.times || (a.last_said_at < b.last_said_at ? 1 : -1));
  return { mine, repeated, reopened, earlier };
}

export interface AskUpdate {
  /** The id start gave, or the ask's number in this run's message. */
  id?: string;
  n?: number;
  state: AskState;
  /** done: the check that was run and what it returned. waiting: what the user must do. dropped: the user's words. */
  proof?: string;
  note?: string;
}

export interface SettledAsks {
  /** How an ask that is open again had been closed, by its id: several agents share one list, and one may have closed another's. */
  closed_before?: Record<string, string>;
  settled: Ask[];
  /** Updates that could not be applied, each with the reason. */
  refused: { id?: string; n?: number; why: string }[];
}

/** "No screenshots taken", "copy check not re-done": what the agent did not do. */
const NOT_DONE = /^(?:no|none|nothing)\b|\b(?:not|never|isn'?t|wasn'?t|hasn'?t|haven'?t|didn'?t)\s+(?:been\s+|yet\s+)?(?:re-?)?(?:done|changed|checked|tested|started|taken|made|built|fixed|reviewed|run|verified|finished|attempted|looked|updated)\b/i;
/** Anything that could be a thing for a person to do or give. */
const FOR_THE_USER = /\b(?:you|your|user|owner|person|they|approv\w*|choose|choice|pick|decide|decisions?|confirm|send|share|sign|log ?in|pay|payment|buy|create|open|click|paste|provide|give|grant|connect|upload|reply|answer|say|tell|verify|allow|enable|set|add|publish|submit|credentials?|passwords?|keys?|tokens?|access|accounts?|permissions?|needs?|wait\w*|until|blocked)\b/i;

/**
 * True when a waiting note names nothing for the user to do. The work is still the agent's, and a reminder about it
 * would nag the user with a job they cannot do.
 */
export function agentsOwnWork(note: string): boolean {
  return NOT_DONE.test(note) && !FOR_THE_USER.test(note);
}

/** Why an update cannot be applied, or null when it can. */
function updateProblem(update: AskUpdate): string | null {
  const text = squeeze(update.proof ?? update.note ?? "");
  if (update.state === "done" && !text) return "done needs proof: the check you ran and what it returned";
  if (update.state === "done") {
    // The same check the mission gate uses: a claim, a hope and a list of changes close nothing.
    const flaw = proofProblem(text, ASK_LIMITS.proof);
    if (flaw) return `that proof names no check (${FLAW_WORDS[flaw.flaw]}): say what you ran or looked at and what came back`;
  }
  if (update.state === "waiting" && text.length < ASK_LIMITS.proof) return "waiting needs a note: exactly what the user must do";
  if (update.state === "waiting" && agentsOwnWork(text)) return "that names nothing for the user to do, so the ask stays open and is yours: do it, or say exactly what the user must do";
  if (update.state === "dropped" && text.length < 4) return "dropped needs a note: the user's words that dropped it";
  return null;
}

/**
 * Close or reopen asks. An ask is found by its id, or by its number within a run.
 * Nothing is closed without a reason: done needs proof, waiting says what the user
 * must do, dropped quotes the user.
 */
export async function settleAsks(
  store: Store,
  userId: string,
  /** `trusted` is for a close the server itself decided (a run with one ask that finished done): the run's own evidence rules already applied. */
  input: { project?: string; run?: string; updates: AskUpdate[]; trusted?: boolean },
  now = new Date(),
): Promise<SettledAsks> {
  const list = await readAsks(store, userId);
  const settled: Ask[] = [];
  const refused: SettledAsks["refused"] = [];
  const closedBefore: Record<string, string> = {};
  for (const update of input.updates) {
    const where = { ...(update.id ? { id: update.id } : {}), ...(update.n ? { n: update.n } : {}) };
    const ask = update.id
      ? list.find((entry) => entry.id === update.id && (!input.project || entry.project === input.project))
      : update.n && input.run
        ? list.find((entry) => entry.run === input.run && entry.n === update.n)
        : undefined;
    if (!ask) {
      refused.push({ ...where, why: "no ask with that id or number: use the ids start returned under asks" });
      continue;
    }
    // The user dropped this one. A step that reports on it later does not bring it back.
    if (input.trusted && ask.state === "dropped") continue;
    const problem = input.trusted ? null : updateProblem(update);
    if (problem) {
      refused.push({ ...where, why: problem });
      continue;
    }
    const note = clip(update.proof ?? update.note ?? "", ASK_LIMITS.note);
    if (update.state === "open" && !isOpen(ask)) closedBefore[ask.id] = `${ask.state}${ask.closed_at ? ` on ${ask.closed_at.slice(0, 16).replace("T", " ")} UTC` : ""}${ask.note ? `: ${ask.note}` : ", with no reason given"}`;
    ask.state = update.state;
    ask.changed_at = now.toISOString();
    if (note) ask.note = note;
    if (update.state === "done" || update.state === "dropped") ask.closed_at = now.toISOString();
    else delete ask.closed_at;
    settled.push(ask);
  }
  if (settled.length > 0) await writeAsks(store, userId, prune(list, now).kept);
  return { settled, refused, ...(Object.keys(closedBefore).length > 0 ? { closed_before: closedBefore } : {}) };
}

/** The asks one run carries, in the order said. */
export function asksOfRun(list: Ask[], run: string): Ask[] {
  return list.filter((ask) => ask.run === run).sort((a, b) => a.n - b.n);
}

/** Which of a run's asks would still be open after these updates: the ones an honest "done" has not accounted for. */
export function unaccounted(mine: Ask[], updates: AskUpdate[]): Ask[] {
  return mine.filter((ask) => {
    if (ask.state !== "open") return false;
    const update = updates.find((entry) => (entry.id ? entry.id === ask.id : entry.n === ask.n));
    return !update || update.state === "open" || updateProblem(update) !== null;
  });
}

/** Open and waiting asks in a project: said most often first, then newest first. */
export async function openAsks(store: Store, userId: string, project?: string): Promise<Ask[]> {
  return (await readAsks(store, userId))
    .filter((ask) => isOpen(ask) && (!project || ask.project === project))
    .sort((a, b) => b.times - a.times || (a.last_said_at < b.last_said_at ? 1 : -1));
}

/** "today", "yesterday", "3 days ago", "2 weeks ago". */
export function since(stamp: string, now: Date): string {
  const days = Math.floor((now.getTime() - Date.parse(stamp)) / DAY_MS);
  if (!Number.isFinite(days) || days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  return `${Math.floor(days / 7)} weeks ago`;
}

export interface AskLine {
  id: string;
  ask: string;
  /** When it was first said. */
  since: string;
  /** Present when it was asked in more than one message. */
  asked?: number;
  /** Present when it waits on the user: what they must do. */
  needs?: string;
  /** Present when it was reported done and then asked for again. */
  reopened?: true;
  project?: string;
}

function line(ask: Ask, now: Date, withProject = false): AskLine {
  return {
    id: ask.id,
    ask: ask.text,
    since: since(ask.said_at, now),
    ...(ask.times > 1 ? { asked: ask.times } : {}),
    ...(ask.state === "waiting" && ask.note ? { needs: ask.note } : {}),
    ...(ask.reopened ? { reopened: true as const } : {}),
    ...(withProject ? { project: ask.project } : {}),
  };
}

export interface AsksView {
  /**
   * The asks of the message this run started from: their ids in the order said (the wording is under
   * contract.jobs, or is the goal when there is one). said_before and reopened hold the numbers, counted
   * from 1, of the ones the user has asked for in an earlier message.
   */
  this_message?: { ids: string[]; said_before?: number[]; reopened?: number[] };
  /** Asks from earlier messages that are not done. */
  still_open?: AskLine[];
  /** Asks that wait on something only the user can do. */
  waiting_on_user?: AskLine[];
  /** How many more are open than the lines shown. */
  more?: number;
  /** What to do with all of the above. */
  rule: string;
}

/** What start shows: this message's asks and what is still open from earlier ones. Null when there is nothing to show. */
export function startView(recorded: RecordedAsks, now: Date): AsksView | null {
  const { mine, earlier, repeated, reopened } = recorded;
  const open = earlier.filter((ask) => ask.state === "open");
  const waiting = earlier.filter((ask) => ask.state === "waiting");
  const listed = mine.length >= 2 || repeated.length > 0 || reopened.length > 0;
  if (!listed && earlier.length === 0) return null;
  const shownOpen = open.slice(0, ASK_LIMITS.shown);
  const shownWaiting = waiting.slice(0, Math.max(2, ASK_LIMITS.shown - shownOpen.length));
  const more = open.length - shownOpen.length + waiting.length - shownWaiting.length;
  const notes = [
    reopened.length > 0
      ? `${reopened.length === 1 ? "One ask was" : `${reopened.length} asks were`} reported done before and asked for again: treat the earlier work as not good enough, find what was missed, and prove it this time.`
      : "",
    repeated.length > 0 ? `${repeated.length === 1 ? "One ask has" : `${repeated.length} asks have`} been said before and never finished: do ${repeated.length === 1 ? "it" : "them"} first.` : "",
    earlier.length > 0
      ? "still_open is what the user asked for in earlier messages and has not got. It is owed, not optional: after this message's asks, do each one, or tell the user in one line each what stays open."
      : "",
    "At finish, account for every ask with asks: [{ n or id, state, proof }]: done (the check you ran and what it returned), waiting (exactly what the user must do) or dropped (only in the user's own words).",
  ];
  return {
    ...(listed
      ? {
          this_message: {
            ids: mine.map((ask) => ask.id),
            ...(repeated.length > 0 ? { said_before: repeated.map((ask) => ask.n) } : {}),
            ...(reopened.length > 0 ? { reopened: reopened.map((ask) => ask.n) } : {}),
          },
        }
      : {}),
    ...(shownOpen.length > 0 ? { still_open: shownOpen.map((ask) => line(ask, now)) } : {}),
    ...(shownWaiting.length > 0 ? { waiting_on_user: shownWaiting.map((ask) => line(ask, now)) } : {}),
    ...(more > 0 ? { more } : {}),
    rule: notes.filter(Boolean).join(" "),
  };
}

/** What finish and the asks tool show: everything still open in a project (or everywhere), oldest first. */
export function openView(asks: Ask[], now: Date, everywhere = false): { still_open: AskLine[]; waiting_on_user: AskLine[]; more?: number; counts: { open: number; waiting: number } } {
  const open = asks.filter((ask) => ask.state === "open");
  const waiting = asks.filter((ask) => ask.state === "waiting");
  const shownOpen = open.slice(0, ASK_LIMITS.shown);
  const shownWaiting = waiting.slice(0, ASK_LIMITS.shown);
  const more = open.length - shownOpen.length + waiting.length - shownWaiting.length;
  return {
    still_open: shownOpen.map((ask) => line(ask, now, everywhere)),
    waiting_on_user: shownWaiting.map((ask) => line(ask, now, everywhere)),
    ...(more > 0 ? { more } : {}),
    counts: { open: open.length, waiting: waiting.length },
  };
}

/** Account deletion: the ledger goes with the account. Returns how many asks were removed. */
export async function clearAsks(store: Store, userId: string): Promise<number> {
  const list = await readAsks(store, userId);
  await store.cacheSet({ key: key(userId), tool: "asks", output: [], ttlSeconds: 1 });
  return list.length;
}

/** The open_asks tool: read the ledger between runs, and close or reopen asks on it. Its name and description live in the workspace catalogue. */
export const AsksToolShape = {
  project: z.string().trim().max(80).optional().describe("The project to list. Leave out for every project."),
  updates: z
    .array(
      z.object({
        id: z.string().trim().max(20).describe("The ask's id from start or from this tool"),
        state: z.enum(["done", "waiting", "dropped", "open"]).describe("done, waiting on the user, dropped by the user, or open again"),
        proof: z.string().trim().max(300).optional().describe("done: the check you ran and what it returned. waiting: what the user must do. dropped: the user's words."),
      }),
    )
    .max(30)
    .optional()
    .describe("Asks to close or reopen, each with its reason"),
};
const AsksToolInput = z.object(AsksToolShape);
export type AsksToolInput = z.input<typeof AsksToolInput>;

export async function asksTool(store: Store, userId: string, rawInput: AsksToolInput, now = new Date()) {
  const input = AsksToolInput.parse(rawInput);
  const result: SettledAsks = input.updates?.length
    ? await settleAsks(store, userId, { ...(input.project ? { project: input.project } : {}), updates: input.updates }, now)
    : { settled: [], refused: [] };
  const open = await openAsks(store, userId, input.project);
  const view = openView(open, now, !input.project);
  const total = view.counts.open + view.counts.waiting;
  return {
    ...(result.settled.length > 0 ? { settled: result.settled.map((ask) => ({ id: ask.id, ask: ask.text, state: ask.state, ...(result.closed_before?.[ask.id] ? { was: result.closed_before[ask.id] } : {}) })) } : {}),
    ...(result.refused.length > 0 ? { refused: result.refused } : {}),
    ...view,
    next:
      total === 0
        ? "Nothing is open. Tell the user so in one line."
        : `${view.counts.open} open and ${view.counts.waiting} waiting on the user. Do the open ones now, most asked first: an ask said more than once comes before anything new. Tell the user, one line each, what waits on them.`,
  };
}
