import { isAdmin } from "../leads";
import { pageSize } from "../operator";
import type { Store } from "../store/types";
import { withAccountLock } from "./lock";

/**
 * How far each account got: signed up, connected a client, finished a run, had a lesson reused, came back, paid.
 * Dates only. No request, reply, project name or client address is kept here. The owner's and staff accounts are
 * never counted, so the numbers are about strangers.
 */

const DAY = 86_400_000;
const TTL_SECONDS = 400 * 24 * 3600;
export const JOURNEY_LIMITS = { days: 400, accounts: 2000 } as const;
/** What the owner is aiming for: outside users, and how many still use it most days after two weeks. */
export const JOURNEY_TARGET = { users: 10, daily: 4, daysOfSeven: 4, firstRunMinutes: 3 } as const;

export interface Journey {
  connected_at?: string;
  first_finish_at?: string;
  lesson_reused_at?: string;
  /** UTC days with a start or a finish, oldest first. */
  days: string[];
}

export type JourneyMark = "connected" | "worked" | "finished" | "lesson_reused";

/** The part of a logged run the journey of an older account is read from. */
export interface JourneyRun {
  started_at: string;
  finished_at?: string;
  outcome?: string;
  lessons?: string[];
}

const keyOf = (userId: string) => `agent:journey:${userId}`;
const dayOf = (stamp: string | Date) => new Date(stamp).toISOString().slice(0, 10);

export async function readJourney(store: Store, userId: string): Promise<Journey> {
  const saved = (await store.cacheGet(keyOf(userId)))?.output as Partial<Journey> | undefined;
  return { ...(saved ?? {}), days: Array.isArray(saved?.days) ? saved.days.filter((day): day is string => typeof day === "string") : [] };
}

/** Marks already saved today by this process: a busy client does not cost a read per call. */
const seen = new Set<string>();

/** Note how far an account got. Never throws: counting must not break the work. */
export async function markJourney(store: Store, userId: string, marks: JourneyMark[], now = new Date()): Promise<void> {
  const today = dayOf(now);
  const memo = `${userId}:${today}:${[...marks].sort().join()}`;
  if (seen.has(memo)) return;
  try {
    // Its own queue: finish already holds the account's lock when it calls this.
    await withAccountLock(`journey:${userId}`, async () => {
      const before = await readJourney(store, userId);
      const next: Journey = { ...before, days: [...before.days] };
      const stamp = now.toISOString();
      if (!next.connected_at) next.connected_at = stamp;
      if (marks.includes("finished") && !next.first_finish_at) next.first_finish_at = stamp;
      if (marks.includes("lesson_reused") && !next.lesson_reused_at) next.lesson_reused_at = stamp;
      if (marks.some((mark) => mark !== "connected") && !next.days.includes(today)) next.days = [...next.days, today].sort().slice(-JOURNEY_LIMITS.days);
      if (JSON.stringify(next) !== JSON.stringify(before)) await store.cacheSet({ key: keyOf(userId), tool: "journey", output: next, ttlSeconds: TTL_SECONDS });
    });
    if (seen.size > 5000) seen.clear();
    seen.add(memo);
  } catch (error) {
    console.warn("[tact] journey not saved", error);
  }
}

export async function clearJourney(store: Store, userId: string): Promise<void> {
  for (const memo of seen) if (memo.startsWith(`${userId}:`)) seen.delete(memo);
  await store.cacheSet({ key: keyOf(userId), tool: "journey", output: { days: [] }, ttlSeconds: 1 });
}

const earliest = (...stamps: (string | undefined)[]) => stamps.filter((stamp): stamp is string => !!stamp).sort()[0];

/** The saved journey, completed from the run log for an account that worked before journeys were kept. */
export function fullJourney(saved: Journey, runs: JourneyRun[]): Journey {
  const finished = runs.filter((run) => run.finished_at && run.outcome !== "abandoned").map((run) => run.finished_at!);
  const reused = runs.filter((run) => run.finished_at && run.outcome === "done" && run.lessons?.length).map((run) => run.finished_at!);
  const days = new Set([...saved.days, ...runs.flatMap((run) => [run.started_at, ...(run.finished_at ? [run.finished_at] : [])]).map(dayOf)]);
  return {
    connected_at: earliest(saved.connected_at, ...runs.map((run) => run.started_at)),
    first_finish_at: earliest(saved.first_finish_at, ...finished),
    lesson_reused_at: earliest(saved.lesson_reused_at, ...reused),
    days: [...days].sort(),
  };
}

/** Whether an account used Tact in the week that starts `from` days after signup, and on how many of those days. */
function weekFrom(signedUp: string, days: string[], from: number): number {
  const start = Date.parse(`${dayOf(signedUp)}T00:00:00.000Z`) + from * DAY;
  return days.filter((day) => Date.parse(day) >= start && Date.parse(day) < start + 7 * DAY).length;
}

export interface Share { count: number; of: number }
export interface JourneyReport {
  as_of: string;
  signed_up: number;
  connected: number;
  first_finish: number;
  lesson_reused: number;
  /** Used Tact at least once in days 7 to 13, out of accounts old enough. */
  day_7: Share;
  /** Used Tact at least once in days 14 to 20, out of accounts old enough. */
  day_14: Share;
  /** Of those, on at least four of the seven days. */
  daily_after_two_weeks: number;
  paid: number;
  /** Median minutes from signup to the first finished run, and how many accounts it is over. */
  minutes_to_first_finish: { median: number; of: number } | null;
  /** Owner, staff and test accounts left out. */
  excluded: number;
  /** True when there were more accounts than one report reads. */
  partial: boolean;
}

export interface JourneyAccount { created_at: string; paid: boolean; journey: Journey }

export function summarize(accounts: JourneyAccount[], now: Date, excluded = 0, partial = false): JourneyReport {
  const age = (account: JourneyAccount) => (now.getTime() - Date.parse(account.created_at)) / DAY;
  const share = (from: number): Share => {
    const old = accounts.filter((account) => age(account) >= from + 1);
    return { count: old.filter((account) => weekFrom(account.created_at, account.journey.days, from) > 0).length, of: old.length };
  };
  const minutes = accounts
    .filter((account) => account.journey.first_finish_at)
    .map((account) => (Date.parse(account.journey.first_finish_at!) - Date.parse(account.created_at)) / 60_000)
    .filter((value) => value >= 0)
    .sort((a, b) => a - b);
  const middle = Math.floor(minutes.length / 2);
  return {
    as_of: now.toISOString(),
    signed_up: accounts.length,
    connected: accounts.filter((account) => account.journey.connected_at).length,
    first_finish: accounts.filter((account) => account.journey.first_finish_at).length,
    lesson_reused: accounts.filter((account) => account.journey.lesson_reused_at).length,
    day_7: share(7),
    day_14: share(14),
    daily_after_two_weeks: accounts.filter((account) => weekFrom(account.created_at, account.journey.days, 14) >= JOURNEY_TARGET.daysOfSeven).length,
    paid: accounts.filter((account) => account.paid).length,
    minutes_to_first_finish: minutes.length
      ? { median: Math.round((minutes.length % 2 ? minutes[middle] : (minutes[middle - 1] + minutes[middle]) / 2) * 10) / 10, of: minutes.length }
      : null,
    excluded,
    partial,
  };
}

/** Addresses that are not outside users: the owner, staff, anything listed in INTERNAL_EMAILS, and reserved test domains. */
export function isInternal(email: string): boolean {
  const address = email.trim().toLowerCase();
  const listed = (process.env.INTERNAL_EMAILS ?? "").split(",").map((entry) => entry.trim().toLowerCase()).filter(Boolean);
  return isAdmin(address) || address.endsWith("@tactmcp.com") || listed.includes(address) || /@(?:.+\.)?(?:example\.(?:com|org|net)|test|invalid|localhost)$/.test(address);
}

/** The funnel over every outside account. Operator only: authorize before calling. */
export async function journeyReport(store: Store, readRuns: (store: Store, userId: string) => Promise<JourneyRun[]>, now = new Date()): Promise<JourneyReport> {
  const accounts: JourneyAccount[] = [];
  let excluded = 0;
  let offset = 0;
  for (; offset < JOURNEY_LIMITS.accounts; offset += pageSize) {
    const rows = await store.accountPage({ offset });
    for (const row of rows.slice(0, pageSize)) {
      if (isInternal(row.email)) {
        excluded += 1;
        continue;
      }
      const user = await store.getUserByEmail(row.email);
      if (!user) continue;
      const [saved, runs] = await Promise.all([readJourney(store, user.id), readRuns(store, user.id).catch(() => [])]);
      accounts.push({ created_at: row.created_at, paid: row.subscription?.status === "active" && row.subscription.plan !== "free", journey: fullJourney(saved, runs) });
    }
    if (rows.length <= pageSize) return summarize(accounts, now, excluded);
  }
  return summarize(accounts, now, excluded, true);
}
