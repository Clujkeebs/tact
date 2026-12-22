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
 * send ids and kinds, never the conversation: Tact decides from its own ledger.
 *
 * The gate is narrow on purpose, because a gate that misfires traps the user:
 *   - it acts only on a session whose own start opened the run, so another
 *     session of the same account is never held for work it did not open,
 *     and a subagent is never held at all;
 *   - it pushes once per turn. A second stop in the same turn with nothing
 *     moved goes through: the agent has said what stops it;
 *   - it lets a turn end when background work will wake the session, when
 *     start told the agent to ask first, when the run was reported failed or
 *     abandoned, and when the work has gone cold;
 *   - any failure answers {}: allow.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import type { Store } from "../store/types";
import { asksOfRun, readAsks, type Ask } from "./asks";
import { withAccountLock } from "./lock";
import { missionView } from "./mission";
import { listRuns, runTokenOf } from "./run";
import { activeMissions } from "./slash";

export const SESSION_LIMITS = {
  /** Sessions and recent starts remembered per account. */
  sessions: 24,
  starts: 16,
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

const TTL_SECONDS = 60 * 60 * 24 * 7;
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
  /** The run this session opened last. */
  run: string;
  seen_at: string;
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

async function write(store: Store, userId: string, doc: SessionDoc) {
  await store.cacheSet({
    key: key(userId),
    tool: "session",
    output: { sessions: doc.sessions.slice(0, SESSION_LIMITS.sessions), starts: doc.starts.slice(0, SESSION_LIMITS.starts) },
    ttlSeconds: TTL_SECONDS,
  });
}

/** Change one session's entry and move it to the front. */
async function update(store: Store, userId: string, id: string, change: (entry: SessionEntry) => SessionEntry): Promise<void> {
  await withAccountLock(lockKey(userId), async () => {
    const doc = await read(store, userId);
    const found = doc.sessions.find((entry) => entry.id === id);
    if (!found) return;
    await write(store, userId, { ...doc, sessions: [change(found), ...doc.sessions.filter((entry) => entry.id !== id)] });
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
      const note: StartNote = { run, fp: fingerprint(request), at: now.toISOString(), ...(asksFirst ? { asks_first: true as const } : {}) };
      await write(store, userId, { ...doc, starts: [note, ...doc.starts.filter((entry) => entry.run !== run)] });
    });
  } catch (error) {
    console.warn("[tact] start not noted for its session", error);
  }
}

/** Remove every saved session of an account (called on account deletion). */
export async function clearSessions(store: Store, userId: string): Promise<number> {
  return withAccountLock(lockKey(userId), async () => {
    const doc = await read(store, userId);
    if (doc.sessions.length + doc.starts.length > 0) await write(store, userId, { sessions: [], starts: [] });
    return doc.sessions.length;
  });
}

// ---------------------------------------------------------------- what a session still owes

interface Owed {
  project: string;
  /** The run value, for a session that lost it. */
  token: string | null;
  /** finish was called with outcome partial: part is done and part is not. */
  partial: boolean;
  /** Reported failed or abandoned: the agent said why, or the user dropped it. */
  ended: boolean;
  /** The last sign of work on the run. */
  active_at: number;
  open: Ask[];
  /** Everything in the project that waits on the user, this run's first. */
  waiting: Ask[];
  mission?: { token: string; step: { number: number; of: number; id: string; do: string } };
}

async function owedBy(store: Store, userId: string, session: SessionEntry): Promise<Owed | null> {
  const run = (await listRuns(store, userId, 200)).find((entry) => entry.id === session.run);
  if (!run) return null;
  const ledger = await readAsks(store, userId);
  const mine = asksOfRun(ledger, session.run);
  const saved = (await activeMissions(store, userId)).find((entry) => entry.run === session.run);
  const view = saved ? missionView(saved.token) : null;
  const stamps = [run.started_at, run.finished_at, saved?.updated_at, session.seen_at, ...mine.map((ask) => ask.closed_at)].filter((stamp): stamp is string => !!stamp);
  const byNumber = (a: Ask, b: Ask) => a.n - b.n;
  const waitingHere = mine.filter((ask) => ask.state === "waiting").sort(byNumber);
  const waitingElsewhere = ledger.filter((ask) => ask.state === "waiting" && ask.project === run.scope && ask.run !== session.run);
  return {
    project: run.scope,
    token: run.finished_at ? null : runTokenOf(run),
    partial: run.outcome === "partial",
    ended: run.outcome === "failed" || run.outcome === "abandoned",
    active_at: Math.max(...stamps.map((stamp) => Date.parse(stamp)).filter((time) => Number.isFinite(time))),
    open: mine.filter((ask) => ask.state === "open").sort(byNumber),
    waiting: [...waitingHere, ...waitingElsewhere],
    // A run finish accepted as done is not held on the steps of its mission: the proof went through finish.
    ...(saved && view?.step && run.outcome !== "done" ? { mission: { token: saved.token, step: { number: view.step.number, of: view.step.of, id: view.step.id, do: view.step.do } } } : {}),
  };
}

const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`);

// ---------------------------------------------------------------- the reload packet

/**
 * What a session must not lose, as text: the run value, the open asks in the user's words,
 * what waits on the user, and where the mission stands. Capped, and it says what it left out.
 */
function reloadPacket(owed: Owed): string {
  const lines: string[] = ["Tact reload after a compaction: what this session was asked and has not finished. Keep it word for word."];
  if (owed.project !== "global") lines.push(`Project: ${owed.project}.`);
  if (owed.token) lines.push(`Run value for finish: ${owed.token}`);
  if (owed.open.length > 0) {
    lines.push(`Open asks, in the user's words (${owed.open.length}):`);
    for (const ask of owed.open.slice(0, SESSION_LIMITS.listed)) lines.push(`${ask.n}. ${ask.text} [${ask.id}]`);
    if (owed.open.length > SESSION_LIMITS.listed) lines.push(`${owed.open.length - SESSION_LIMITS.listed} more: call open_asks for the rest.`);
  }
  if (owed.waiting.length > 0) {
    lines.push(`Waiting on the user (${owed.waiting.length}). End each reply with these requests until they are done or the user says stop:`);
    for (const ask of owed.waiting.slice(0, SESSION_LIMITS.listed)) lines.push(`- ${ask.text}: ${ask.note ?? "say exactly what you need from them"} [${ask.id}]`);
  }
  if (owed.mission) {
    lines.push(`Mission: step ${owed.mission.step.number} of ${owed.mission.step.of} ("${owed.mission.step.id}") is up. ${clip(owed.mission.step.do, 500)}`);
    lines.push(`Mission token for next_step: ${owed.mission.token}`);
    lines.push("Do that step now, then call next_step with the token and the step's evidence.");
  } else if (owed.open.length > 0) {
    lines.push("Do the first open ask now. Close each one through finish or open_asks with the check you ran and what it returned.");
  }
  return clip(lines.join("\n"), SESSION_LIMITS.packet);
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

/** Tie the session to the run its start just opened: the one with this request's fingerprint, or failing that the one opened seconds ago. */
async function link(store: Store, userId: string, id: string, request: string, now: Date): Promise<void> {
  await withAccountLock(lockKey(userId), async () => {
    const doc = await read(store, userId);
    const age = (note: StartNote) => now.getTime() - Date.parse(note.at);
    const fresh = doc.starts.filter((note) => age(note) >= 0 && age(note) <= SESSION_LIMITS.linkMinutes * 60_000);
    const fp = request ? fingerprint(request) : "";
    const match = fresh.find((note) => note.fp === fp) ?? fresh.find((note) => age(note) <= 30_000);
    if (!match) return;
    const entry: SessionEntry = { id, run: match.run, seen_at: now.toISOString(), ...(match.asks_first ? { asks_first: true as const } : {}) };
    await write(store, userId, { ...doc, sessions: [entry, ...doc.sessions.filter((other) => other.id !== id)] });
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
  await update(store, userId, session.id, (entry) => ({
    ...entry,
    seen_at: now.toISOString(),
    pushed: { state, count: (before?.count ?? 0) + 1, at: now.toISOString() },
    total: (entry.total ?? 0) + 1,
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

/** The turn ends: show the user what only they can do, a few turns running and then now and again, until it is done or dropped. */
async function remind(store: Store, userId: string, session: SessionEntry, owed: Owed, now: Date): Promise<HookAnswer> {
  const waiting = owed.waiting.filter((ask) => ask.note);
  if (waiting.length === 0) return ALLOW;
  const state = `waiting:${waiting.map((ask) => ask.id).join(",")}`;
  const before = session.reminded?.state === state ? session.reminded : undefined;
  if (saidEnough(before, now)) return ALLOW;
  await update(store, userId, session.id, (entry) => ({ ...entry, reminded: { state, count: (before?.count ?? 0) + 1, at: now.toISOString() } }));
  const list = waiting.slice(0, SESSION_LIMITS.shown).map((ask, index) => `${index + 1}) ${clip(ask.note ?? "", 160)}`);
  const more = waiting.length > list.length ? ` And ${waiting.length - list.length} more.` : "";
  return { systemMessage: clip(`Tact: waiting on you. ${list.join(" ")}${more} Tell your agent when one is done, or to stop asking about it.`, SESSION_LIMITS.note) };
}

/** May this session end its turn? */
async function stop(store: Store, userId: string, session: SessionEntry, input: z.output<typeof SessionCheckInput>, now: Date): Promise<HookAnswer> {
  const owed = await owedBy(store, userId, session);
  if (!owed || owed.ended) return ALLOW;
  if (now.getTime() - owed.active_at > SESSION_LIMITS.activeHours * 3_600_000) return ALLOW;
  // The session will be woken by work it started: it is paused, not stopping.
  if (WAKES_THE_SESSION.test(filled(input.background))) return ALLOW;
  const continuing = input.already_continuing === true || input.already_continuing === "true";

  // start told the agent to ask the user first: this stop is that question.
  if (session.asks_first) {
    await update(store, userId, session.id, ({ asks_first: _asked, ...entry }) => entry);
    return remind(store, userId, session, owed, now);
  }
  if (owed.open.length > 0 || owed.mission) {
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
    const owed = await owedBy(store, userId, session);
    if (!owed || owed.ended || (owed.open.length === 0 && owed.waiting.length === 0 && !owed.mission)) return ALLOW;
    return { hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: reloadPacket(owed) } };
  }
  return ALLOW;
}
