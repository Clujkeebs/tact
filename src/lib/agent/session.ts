/**
 * Holding a session to what it was asked.
 *
 * An agent's instructions are advice: it can read "do every ask" and still end
 * its turn with half of them open, and after a compaction it has lost the list
 * anyway. A client that runs hooks can call Tact at the three moments that
 * matter, with no model in between:
 *
 *   - right after start (a PostToolUse hook): "this session opened that run".
 *     Tact ties the client's session id to the run, matched on the request.
 *   - before a turn ends (a Stop hook): "may this session stop?" While that run
 *     has open asks or an open mission step Tact answers no, once per turn, and
 *     names them in the user's words. When the turn does end, what waits on the
 *     user is shown to the user.
 *   - after a compaction (a SessionStart hook): "what must this session not
 *     lose?" Tact answers with the reload packet: the run value, the open asks,
 *     what waits on the user and where the mission stands.
 *
 * Every answer is the JSON a Claude Code hook reads, and nothing else. The hooks
 * send ids, kinds and the request start was just given, never the conversation:
 * the request is turned into a fingerprint to match on, and Tact decides from its
 * own ledger.
 *
 * The gate is narrow on purpose, because a gate that misfires traps the user:
 *   - it acts only on a session whose own start opened the run, so another
 *     session of the same account is never held for work it did not open,
 *     and a subagent is never held at all;
 *   - it pushes once per turn. A second stop in the same turn with nothing
 *     moved goes through: the agent has said what stops it;
 *   - it lets a turn end when background work will wake the session, when
 *     start told the agent to ask first, when the turn only answered a side
 *     question, when the step was reported blocked on the user, when the run was
 *     reported failed or abandoned, and when the work has gone cold;
 *   - any failure answers {}: allow.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import type { Store } from "../store/types";
import { asksOfRun, readAsks, type Ask } from "./asks";
import { missionNeed, quietAsks } from "./owner-sync";
import { withAccountLock } from "./lock";
import { missionView } from "./mission";
import { listRuns, runTokenOf, type RunEntry } from "./run";
import { activeMissions, missionCommand, type ActiveMission } from "./slash";

export const SESSION_LIMITS = {
  /** Sessions and recent starts remembered per account. */
  sessions: 24,
  starts: 16,
  /** Days a session is remembered after its last sign of work. */
  days: 7,
  /** Earlier jobs one session still answers for, beside the one it opened last. */
  earlier: 3,
  /** Minutes after start during which a session can still be tied to the run it opened. */
  linkMinutes: 10,
  /** Hours after the last sign of work on a run during which the gate still holds its session. */
  activeHours: 12,
  /** Turns in a row one unchanged state is pushed, or one waiting list is shown, before it slows to once every `againMinutes`. */
  repeats: 3,
  againMinutes: 20,
  /** Pushes one run can get in all, whatever moves. */
  budget: 60,
  /** Characters of a block reason, of a note to the user, and of a reload packet. */
  reason: 1600,
  note: 700,
  packet: 6000,
  /** Asks listed in a reload packet, and in a block reason or a note. */
  listed: 20,
  shown: 5,
} as const;

const TTL_SECONDS = 60 * 60 * 24 * SESSION_LIMITS.days;
const key = (userId: string) => `session:v1:${userId}`;
/** Its own queue: the run log, the ledger and the missions each lock for themselves. */
const lockKey = (userId: string) => `session:${userId}`;

/** How often something was said about one unchanged state, and when last. */
interface Said {
  state: string;
  count: number;
  at: string;
}

interface SessionEntry {
  id: string;
  /** The run this session answers for: the last one it opened that asks for work. */
  run: string;
  /** Runs it opened before that one and had not finished, newest first: a later message does not cancel an earlier one. */
  earlier?: string[];
  seen_at: string;
  /** The last message was a side question that asks for no work: the turn that answers it goes through. */
  aside?: true;
  /** start told the agent to put questions to the user before working: the stop that follows is that, and goes through. */
  asks_first?: true;
  /** Pushes back to open work. */
  pushed?: Said;
  /** Every push this run has had. */
  total?: number;
  /** Notes to the user about what waits on them. */
  reminded?: Said;
}

/** A run start just opened, kept briefly so the hook that follows can tie a session to it. */
interface StartNote {
  run: string;
  /** A fingerprint of the request, never the request. */
  fp: string;
  at: string;
  asks_first?: true;
  /** The request was "/mission stop": the session lets go of everything it had open. */
  stops?: true;
}

interface SessionDoc {
  sessions: SessionEntry[];
  starts: StartNote[];
}

async function read(store: Store, userId: string): Promise<SessionDoc> {
  const entry = await store.cacheGet(key(userId));
  const doc = entry?.output as Partial<SessionDoc> | undefined;
  return { sessions: Array.isArray(doc?.sessions) ? [...doc.sessions] : [], starts: Array.isArray(doc?.starts) ? [...doc.starts] : [] };
}

/** Save what is still of use: a start can be linked for minutes, a session is remembered for days. */
async function write(store: Store, userId: string, doc: SessionDoc, now: Date) {
  const since = (stamp: string, ms: number) => now.getTime() - Date.parse(stamp) <= ms;
  await store.cacheSet({
    key: key(userId),
    tool: "session",
    output: {
      sessions: doc.sessions.filter((entry) => since(entry.seen_at, TTL_SECONDS * 1000)).slice(0, SESSION_LIMITS.sessions),
      starts: doc.starts.filter((note) => since(note.at, SESSION_LIMITS.linkMinutes * 60_000)).slice(0, SESSION_LIMITS.starts),
    },
    ttlSeconds: TTL_SECONDS,
  });
}

/** Change one session's entry and move it to the front. */
async function update(store: Store, userId: string, id: string, now: Date, change: (entry: SessionEntry) => SessionEntry): Promise<void> {
  await withAccountLock(lockKey(userId), async () => {
    const doc = await read(store, userId);
    const found = doc.sessions.find((entry) => entry.id === id);
    if (!found) return;
    await write(store, userId, { ...doc, sessions: [change(found), ...doc.sessions.filter((entry) => entry.id !== id)] }, now);
  });
}

/** The same request gives the same fingerprint whatever its spacing or case. */
function fingerprint(request: string): string {
  return createHash("sha256").update(request.toLowerCase().replace(/\s+/g, " ").trim()).digest("hex").slice(0, 16);
}

/** A hook that could not fill in a value sends nothing, or the placeholder itself. */
const filled = (value: string | undefined): string => {
  const text = (value ?? "").trim();
  return /^\$\{[^}]*\}$/.test(text) ? "" : text;
};

/**
 * start opened a run: keep its fingerprint so the hook that follows can tie the session to it.
 * `asksFirst` is true when start told the agent to put questions to the user before working. Never fails a start.
 */
export async function noteStart(store: Store, userId: string, request: string, run: string, asksFirst = false, now = new Date()): Promise<void> {
  try {
    await withAccountLock(lockKey(userId), async () => {
      const doc = await read(store, userId);
      const note: StartNote = {
        run,
        fp: fingerprint(request),
        at: now.toISOString(),
        ...(asksFirst ? { asks_first: true as const } : {}),
        ...(missionCommand(request)?.action === "stop" ? { stops: true as const } : {}),
      };
      await write(store, userId, { ...doc, starts: [note, ...doc.starts.filter((entry) => entry.run !== run)] }, now);
    });
  } catch (error) {
    console.warn("[tact] start not noted for its session", error);
  }
}

/** Remove every saved session of an account (called on account deletion). */
export async function clearSessions(store: Store, userId: string): Promise<number> {
  return withAccountLock(lockKey(userId), async () => {
    const doc = await read(store, userId);
    if (doc.sessions.length + doc.starts.length > 0) await write(store, userId, { sessions: [], starts: [] }, new Date());
    return doc.sessions.length;
  });
}

// ---------------------------------------------------------------- what a session still owes

interface Owed {
  run: string;
  project: string;
  /** The run value, for a session that lost it. */
  token: string | null;
  /** finish was called with outcome partial: part is done and part is not. */
  partial: boolean;
  /** Reported failed or abandoned: the agent said why, or the user dropped it. */
  ended: boolean;
  /** The last sign of work on the run itself. */
  active_at: number;
  open: Ask[];
  /** Everything in the project that waits on the user, this run's first. */
  waiting: Ask[];
  mission?: { token: string; goal: string; step: { number: number; of: number; id: string; do: string }; needs_user?: ActiveMission["needs_user"] };
}

/** What Tact has on record for the account, read once per check. */
interface Books {
  runs: RunEntry[];
  ledger: Ask[];
  missions: ActiveMission[];
}

async function openBooks(store: Store, userId: string, now: Date): Promise<Books> {
  const [runs, ledger, missions, quiet] = await Promise.all([listRuns(store, userId, 200), readAsks(store, userId), activeMissions(store, userId), quietAsks(store, userId, now)]);
  // What the user put off or stopped is not shown to them again here.
  return { runs, ledger: ledger.filter((ask) => !quiet(ask)), missions: missions.map((mission) => (mission.needs_user && quiet({ id: missionNeed(mission), state: "waiting" }) ? { ...mission, needs_user: { ...mission.needs_user, unsaid: true as const } } : mission)) };
}

function owedBy(books: Books, id: string): Owed | null {
  const run = books.runs.find((entry) => entry.id === id);
  if (!run) return null;
  const mine = asksOfRun(books.ledger, id);
  const saved = books.missions.find((entry) => entry.run === id);
  const view = saved ? missionView(saved.token) : null;
  const stamps = [run.started_at, run.finished_at, saved?.updated_at, ...mine.map((ask) => ask.closed_at)].filter((stamp): stamp is string => !!stamp);
  const byNumber = (a: Ask, b: Ask) => a.n - b.n;
  const open = mine.filter((ask) => ask.state === "open").sort(byNumber);
  const waitingHere = mine.filter((ask) => ask.state === "waiting").sort(byNumber);
  const waitingElsewhere = books.ledger.filter((ask) => ask.state === "waiting" && ask.project === run.scope && ask.run !== id);
  // A run finish accepted as done is not held on the steps of its mission: the proof went through finish.
  // A partial one is held on its open asks, and once each is accounted for its mission holds nothing either.
  const over = run.outcome === "done" || (run.outcome === "partial" && mine.length > 0 && open.length === 0);
  return {
    run: id,
    project: run.scope,
    token: run.finished_at && run.outcome !== "partial" ? null : runTokenOf(run),
    partial: run.outcome === "partial",
    ended: run.outcome === "failed" || run.outcome === "abandoned",
    active_at: Math.max(...stamps.map((stamp) => Date.parse(stamp)).filter((time) => Number.isFinite(time))),
    open,
    waiting: [...waitingHere, ...waitingElsewhere],
    ...(saved && view?.step && !over
      ? { mission: { token: saved.token, goal: view.goal, step: { number: view.step.number, of: view.step.of, id: view.step.id, do: view.step.do }, ...(saved.needs_user ? { needs_user: saved.needs_user } : {}) } }
      : {}),
  };
}

/** Work the agent can still do on a run: open asks, or a mission with steps left. */
const hasWork = (owed: Owed | null): boolean => !!owed && !owed.ended && (owed.open.length > 0 || !!owed.mission);
/** Anything a session must not forget about a run: that work, or something only the user can do. */
const matters = (owed: Owed | null): boolean => hasWork(owed) || (!!owed && !owed.ended && owed.waiting.some((ask) => ask.run === owed.run));

interface Standing {
  /** The entry with its run moved to the job that is owed now. */
  session: SessionEntry;
  owed: Owed;
  /** Open asks of the other jobs this session opened. */
  before: Ask[];
}

/**
 * What the session answers for now: the job it opened last, and when that one is finished the newest
 * earlier one that is not. Null when nothing is on record, or when the last job was reported failed or
 * dropped: the user said stop, so nothing older is pushed in its place.
 */
function standingOf(books: Books, session: SessionEntry, now: Date): Standing | null {
  const last = owedBy(books, session.run);
  if (!last || last.ended) return null;
  // The session's own activity counts: an earlier job is not cold because a later one took all day.
  const cold = (owed: Owed) => now.getTime() - Math.max(owed.active_at, Date.parse(session.seen_at) || 0) > SESSION_LIMITS.activeHours * 3_600_000;
  if (cold(last)) return null;
  const others = (session.earlier ?? []).map((run) => owedBy(books, run)).filter((owed): owed is Owed => !!owed && !owed.ended && !cold(owed));
  const owed = hasWork(last) ? last : others.find(hasWork) ?? last;
  const rest = [last, ...others].filter((entry) => entry !== owed);
  const seen = new Set(owed.waiting.map((ask) => ask.id));
  const waiting = [...owed.waiting, ...rest.flatMap((entry) => entry.waiting).filter((ask) => !seen.has(ask.id) && !!seen.add(ask.id))];
  const { pushed, total, earlier: _earlier, ...entry } = session;
  void _earlier;
  const kept = rest.filter((other) => matters(other)).map((other) => other.run);
  return {
    session: {
      ...entry,
      run: owed.run,
      ...(kept.length > 0 ? { earlier: kept } : {}),
      // The count of pushes belongs to one job.
      ...(owed.run === session.run && pushed ? { pushed } : {}),
      ...(owed.run === session.run && total ? { total } : {}),
    },
    owed: { ...owed, waiting },
    before: rest.flatMap((other) => other.open),
  };
}

const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`);

// ---------------------------------------------------------------- the reload packet

/**
 * What a session must not lose, as text: the run value, the open asks in the user's words, what waits
 * on the user, and where the mission stands. The run value and the mission token are always whole: the
 * lists take the room that is left, and say how much they leave out.
 */
function reloadPacket(owed: Owed, before: Ask[]): string {
  const head = ["Tact reload after a compaction: what this session was asked and has not finished. Keep it word for word."];
  if (owed.project !== "global") head.push(`Project: ${owed.project}.`);
  if (owed.token) head.push(`Run value for finish: ${owed.token}`);
  const tail: string[] = [];
  if (owed.mission) {
    tail.push(`Mission: step ${owed.mission.step.number} of ${owed.mission.step.of} ("${owed.mission.step.id}") is up. ${clip(owed.mission.step.do, 500)}`);
    tail.push(`Mission token for next_step: ${owed.mission.token}`);
    tail.push(
      owed.mission.needs_user
        ? `This step waits on the user, who was asked: ${owed.mission.needs_user.what} If they have answered, do the step now, then call next_step with the token and its evidence.`
        : "Do that step now, then call next_step with the token and the step's evidence.",
    );
  } else if (owed.open.length > 0) {
    tail.push("Do the first open ask now. Close each one through finish or open_asks with the check you ran and what it returned.");
  }
  let room = SESSION_LIMITS.packet - [...head, ...tail].join("\n").length;
  const list = (title: string, asks: Ask[], say: (ask: Ask) => string): string[] => {
    if (asks.length === 0) return [];
    const more = (count: number) => `${count} more: call open_asks for the rest.`;
    room -= title.length + more(asks.length).length + 2;
    const lines: string[] = [];
    for (const ask of asks.slice(0, SESSION_LIMITS.listed)) {
      const next = say(ask);
      if (next.length + 1 > room) break;
      room -= next.length + 1;
      lines.push(next);
    }
    if (lines.length < asks.length) lines.push(more(asks.length - lines.length));
    return [title, ...lines];
  };
  const open = list(`Open asks, in the user's words (${owed.open.length}):`, owed.open, (ask) => `${ask.n}. ${ask.text} [${ask.id}]`);
  const waiting = list(`Waiting on the user (${owed.waiting.length}). End each reply with these requests until they are done or the user says stop:`, owed.waiting, (ask) => `- ${ask.text}: ${ask.note ?? "say exactly what you need from them"} [${ask.id}]`);
  const older = list(`Asked earlier in this session and still open (${before.length}): do these once that is done.`, before, (ask) => `- ${ask.text} [${ask.id}]`);
  return [...head, ...open, ...waiting, ...older, ...tail].join("\n");
}

// ---------------------------------------------------------------- the tool

export const SessionCheckShape = {
  event: z.string().optional().describe("start, stop or compact: which hook is calling."),
  session: z.string().optional().describe("The client's session id."),
  agent: z.string().optional().describe("The subagent's id when the hook fired inside one. Empty in the main agent."),
  request: z.string().optional().describe("start: the request that was sent to start."),
  already_continuing: z.union([z.boolean(), z.string()]).optional().describe("stop: true when the turn is already continuing because a stop hook said so."),
  background: z.string().optional().describe("stop: the kinds of background task still running, separated by commas. Kinds only, never their commands."),
};
const SessionCheckInput = z.object(SessionCheckShape);
export type SessionCheckInput = z.input<typeof SessionCheckInput>;

/** What a hook reads: nothing (carry on), a block with its reason, a note shown to the user, or context to add. */
export type HookAnswer =
  | Record<string, never>
  | { decision: "block"; reason: string }
  | { systemMessage: string }
  | { hookSpecificOutput: { hookEventName: "SessionStart"; additionalContext: string } };

const ALLOW: Record<string, never> = {};

/** The session's entry once a start has opened `note.run`. `matters` says whether a run is still owed anything. */
function follow(id: string, old: SessionEntry | undefined, note: StartNote, owes: { work: (run: string) => boolean; anything: (run: string) => boolean }, now: Date): SessionEntry {
  const seen_at = now.toISOString();
  const asks = note.asks_first ? { asks_first: true as const } : {};
  if (old?.run === note.run) return { ...old, seen_at, ...asks };
  const told = old?.reminded ? { reminded: old.reminded } : {};
  // "/mission stop" lets go of everything this session had open.
  const before = old && !note.stops ? [old.run, ...(old.earlier ?? [])].filter((run) => run !== note.run && owes.anything(run)).slice(0, SESSION_LIMITS.earlier) : [];
  // A side question in the middle of a job: the job stays the session's work, and the turn that answers the question goes through.
  if (old && before.length > 0 && !owes.anything(note.run)) {
    const [run, ...rest] = before;
    return {
      id,
      run,
      seen_at,
      ...(owes.work(run) ? { aside: true as const } : {}),
      ...asks,
      ...(rest.length > 0 ? { earlier: rest } : {}),
      ...(run === old.run && old.pushed ? { pushed: old.pushed } : {}),
      ...(run === old.run && old.total ? { total: old.total } : {}),
      ...told,
    };
  }
  return { id, run: note.run, seen_at, ...asks, ...(before.length > 0 ? { earlier: before } : {}), ...told };
}

/**
 * Tie the session to the run its start just opened: the one with this request's fingerprint. Only when the
 * hook could not send the request is it the one opened seconds ago: with a request that matches nothing, the
 * start opened no run, and the newest one belongs to another session.
 */
async function link(store: Store, userId: string, id: string, request: string, now: Date): Promise<void> {
  const books = await openBooks(store, userId, now);
  await withAccountLock(lockKey(userId), async () => {
    const doc = await read(store, userId);
    const age = (note: StartNote) => now.getTime() - Date.parse(note.at);
    const fresh = doc.starts.filter((note) => age(note) >= 0 && age(note) <= SESSION_LIMITS.linkMinutes * 60_000);
    const fp = request ? fingerprint(request) : "";
    const match = fp ? fresh.find((note) => note.fp === fp) : fresh.find((note) => age(note) <= 30_000);
    if (!match) return;
    const owes = { work: (run: string) => hasWork(owedBy(books, run)), anything: (run: string) => matters(owedBy(books, run)) };
    const entry = follow(id, doc.sessions.find((other) => other.id === id), match, owes, now);
    await write(store, userId, { ...doc, sessions: [entry, ...doc.sessions.filter((other) => other.id !== id)] }, now);
  });
}

/**
 * Background work that reports back when it ends: the session is paused and will be woken, so it is not stopping.
 * A background shell is left out on purpose: a dev server runs for the whole session and would switch the gate off.
 */
const WAKES_THE_SESSION = /\b(?:subagent|workflow|monitor|teammate|cloud session|mcp task)\b/i;

/** The same thing was already said three turns running, and the last time was minutes ago. */
function saidEnough(before: Said | undefined, now: Date): boolean {
  return !!before && before.count >= SESSION_LIMITS.repeats && now.getTime() - Date.parse(before.at) < SESSION_LIMITS.againMinutes * 60_000;
}

/** Push the agent back to work that is still open. Null when this stop goes through. */
async function push(store: Store, userId: string, session: SessionEntry, owed: Owed, continuing: boolean, now: Date): Promise<HookAnswer | null> {
  // The state the gate pushes on: which asks are open and where the mission stands. It changes when work lands.
  const state = `${owed.open.map((ask) => ask.id).join(",")}|${owed.mission ? `${owed.mission.step.id}:${owed.mission.step.number}` : ""}`;
  const before = session.pushed?.state === state ? session.pushed : undefined;
  // Pushed in this turn already and nothing moved: the agent has said what stops it.
  if (before && continuing) return null;
  if (saidEnough(before, now) || (session.total ?? 0) >= SESSION_LIMITS.budget) return null;
  await update(store, userId, session.id, now, () => ({
    ...session,
    seen_at: now.toISOString(),
    pushed: { state, count: (before?.count ?? 0) + 1, at: now.toISOString() },
    total: (session.total ?? 0) + 1,
  }));

  const opening = owed.partial
    ? "This run was reported partial and work is still open."
    : owed.open.length === 0
      ? "This run has not been finished."
      : before
        ? "This turn is ending with the same work open as last time."
        : "This turn is ending with work still open.";
  const how = owed.mission
    ? `\nThe mission is at step ${owed.mission.step.number} of ${owed.mission.step.of} ("${owed.mission.step.id}"): ${clip(owed.mission.step.do, 260)}\nDo that step now, then call next_step with its evidence. If the whole job is already done, call finish with the check you ran and what it returned.\nIf only the user can unblock it, report it blocked through next_step, then end your reply with one line that starts "Waiting on you:" and says exactly what you need.`
    : `\nDo the first one now. Close each through finish or open_asks with the check you ran and what it returned.\nIf only the user can unblock one, mark it waiting with open_asks and what you need from them, carry on with the rest, then end your reply with one line that starts "Waiting on you:".`;
  const out = "\nIf the user told you to stop, call finish with outcome abandoned.";
  // The asks take what room is left: the way out is never the part that is cut.
  const room = SESSION_LIMITS.reason - opening.length - how.length - out.length;
  const shown = owed.open.slice(0, owed.mission ? 3 : SESSION_LIMITS.shown);
  const more = owed.open.length > shown.length ? `\nand ${owed.open.length - shown.length} more: open_asks lists them.` : "";
  const asked = shown.length > 0 && room >= 80 ? clip(`\nThe user asked for, in their words:\n${shown.map((ask) => `${ask.n}) ${clip(ask.text, 160)} [${ask.id}]`).join("\n")}${more}`, room) : "";
  return { decision: "block", reason: `${opening}${asked}${how}${out}` };
}

/** The user was asked something on this step minutes ago: the turn that waits for the answer is not pushed. */
function askedJustNow(owed: Owed, now: Date): string | undefined {
  const asked = owed.mission?.needs_user;
  return asked && now.getTime() - Date.parse(asked.at) < SESSION_LIMITS.againMinutes * 60_000 ? asked.what : undefined;
}

/**
 * The turn ends: show the user what only they can do, a few turns running and then now and again, until it
 * is done or dropped. After a side question it also says that the job is still open, so it is not lost.
 */
async function remind(store: Store, userId: string, session: SessionEntry, owed: Owed, now: Date, aside = false): Promise<HookAnswer> {
  const asked = owed.mission?.needs_user?.unsaid ? undefined : askedJustNow(owed, now);
  const waiting = owed.waiting.filter((ask) => ask.note);
  const needs = [...(asked ? [asked] : []), ...waiting.map((ask) => ask.note ?? "")];
  const job = aside && hasWork(owed) ? owed.open[0]?.text ?? owed.mission?.goal ?? "" : "";
  if (needs.length === 0 && !job) return ALLOW;
  const state = `waiting:${[...(asked ? [asked] : []), ...waiting.map((ask) => ask.id)].join(",")}${job ? `|open:${owed.run}` : ""}`;
  const before = session.reminded?.state === state ? session.reminded : undefined;
  if (saidEnough(before, now)) return ALLOW;
  await update(store, userId, session.id, now, (entry) => ({ ...entry, reminded: { state, count: (before?.count ?? 0) + 1, at: now.toISOString() } }));
  const list = needs.slice(0, SESSION_LIMITS.shown).map((need, index) => `${index + 1}) ${clip(need, 160)}`);
  const more = needs.length > list.length ? ` And ${needs.length - list.length} more.` : "";
  const others = owed.open.length > 1 ? ` and ${owed.open.length - 1} more` : "";
  // The open job is one short line and comes first: a long list of needs never cuts it off.
  const lines = [
    job ? `your earlier job is still open: "${clip(job, 90)}"${others}. Say continue and your agent carries on, or stop to drop it.` : "",
    list.length > 0 ? `waiting on you. ${list.join(" ")}${more} Tell your agent when one is done, or to stop asking about it.` : "",
  ].filter(Boolean);
  return { systemMessage: clip(`Tact: ${lines.join(" Also ")}`, SESSION_LIMITS.note) };
}

/** May this session end its turn? */
async function stop(store: Store, userId: string, entry: SessionEntry, input: z.output<typeof SessionCheckInput>, now: Date): Promise<HookAnswer> {
  const standing = standingOf(await openBooks(store, userId, now), entry, now);
  if (!standing) return ALLOW;
  const { session, owed } = standing;
  // The session will be woken by work it started: it is paused, not stopping.
  if (WAKES_THE_SESSION.test(filled(input.background))) return ALLOW;
  const continuing = input.already_continuing === true || input.already_continuing === "true";

  // start told the agent to ask the user first, or the message was a side question: this stop is that, once.
  if (session.asks_first || session.aside) {
    await update(store, userId, session.id, now, ({ asks_first: _asked, aside: _aside, ...rest }) => rest);
    return remind(store, userId, session, owed, now, session.aside === true);
  }
  if (hasWork(owed) && !askedJustNow(owed, now)) {
    const pushed = await push(store, userId, session, owed, continuing, now);
    if (pushed) return pushed;
  }
  // The turn may end. What waits on the user is put in front of them as it does.
  return remind(store, userId, session, owed, now);
}

/**
 * The session_check tool, called by a client's hooks and never by the agent.
 * It answers with the JSON the hook reads. An unknown event, an unknown session and a subagent all get {}.
 */
export async function sessionCheck(store: Store, userId: string, rawInput: SessionCheckInput, now = new Date()): Promise<HookAnswer> {
  const input = SessionCheckInput.parse(rawInput);
  const id = filled(input.session).slice(0, 120);
  // A subagent answers to the agent that sent it, not to the user's asks.
  if (id.length < 6 || filled(input.agent)) return ALLOW;

  if (input.event === "start") {
    await link(store, userId, id, filled(input.request), now);
    return ALLOW;
  }
  const session = (await read(store, userId)).sessions.find((entry) => entry.id === id);
  if (!session) return ALLOW;
  if (input.event === "stop") return stop(store, userId, session, input, now);
  if (input.event === "compact") {
    const standing = standingOf(await openBooks(store, userId, now), session, now);
    if (!standing || (!hasWork(standing.owed) && standing.owed.waiting.length === 0)) return ALLOW;
    return { hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: reloadPacket(standing.owed, standing.before) } };
  }
  return ALLOW;
}
