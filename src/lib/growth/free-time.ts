/**
 * Free time on the full plan, as a clock over a list of grants.
 *
 * Grants are used in the order they were given, one after the other. The clock runs only while the account has
 * nothing better: while it pays for a plan, or its plan is already free for another reason, the clock stands still
 * and the days wait. Nothing here charges, renews or touches a subscription. Pure: the store is in account.ts.
 */
export const DAY_MS = 86_400_000;

export type GrantReason = "welcome" | "friend";

export interface Grant {
  /** Names what it was given for, so the same thing can never be given twice. */
  id: string;
  reason: GrantReason;
  days: number;
  at: string;
}

export interface Clock {
  grants: Grant[];
  /** Time already used up to `since`. */
  used_ms: number;
  /** When the clock last started, or null while it stands still. */
  since: string | null;
}

export interface FreeTime {
  active: boolean;
  /** When all of it is used up. Null while the clock stands still. */
  ends_at: string | null;
  /** Whole days left, the last one counted. */
  days_left: number;
}

const total = (clock: Clock) => clock.grants.reduce((sum, grant) => sum + grant.days, 0) * DAY_MS;
const used = (clock: Clock, now: Date) =>
  Math.min(total(clock), clock.used_ms + (clock.since ? Math.max(0, now.getTime() - Date.parse(clock.since)) : 0));
export const timeLeft = (clock: Clock, now: Date): number => total(clock) - used(clock, now);

/** Whether the clock does not match what the account has now: it should stand still and runs, or the other way round. */
export const clockIsOff = (clock: Clock, covered: boolean, now: Date): boolean =>
  timeLeft(clock, now) > 0 && (covered ? clock.since !== null : clock.since === null);

/** Stop the clock while something better covers the account, and start it again after. `from` holds a later start. */
export function setClock<T extends Clock>(clock: T, covered: boolean, now: Date, from: Date = now): T {
  if (!clockIsOff(clock, covered, now)) return clock;
  if (covered) return { ...clock, used_ms: used(clock, now), since: null };
  return { ...clock, since: new Date(Math.max(now.getTime(), from.getTime())).toISOString() };
}

/** Add a grant after what is already there. A grant with an id that is on the list changes nothing. */
export function addGrant<T extends Clock>(clock: T, grant: Grant, covered: boolean, now: Date, from: Date = now): T {
  if (clock.grants.some((entry) => entry.id === grant.id)) return clock;
  // Used up: the days between then and now are nobody's, so the new grant starts from here.
  const base = timeLeft(clock, now) > 0 ? clock : { ...clock, used_ms: total(clock), since: null };
  return setClock({ ...base, grants: [...base.grants, grant] }, covered, now, from);
}

export function freeTime(clock: Clock, now: Date): FreeTime | null {
  const left = timeLeft(clock, now);
  if (left <= 0) return null;
  const start = clock.since ? Math.max(now.getTime(), Date.parse(clock.since)) : null;
  return {
    active: clock.since !== null && Date.parse(clock.since) <= now.getTime(),
    ends_at: start === null ? null : new Date(start + left).toISOString(),
    days_left: Math.ceil(left / DAY_MS),
  };
}

export interface GrantLine {
  reason: GrantReason;
  days: number;
  given_at: string;
  state: "used" | "running" | "waiting";
  /** When this grant ends or ended. Null while the clock stands still, and for a used one whose clock has been paused since. */
  ends_at: string | null;
}

/** The audit list, oldest first: each grant, why it was given, and when it ends. */
export function grantList(clock: Clock, now: Date): GrantLine[] {
  const gone = used(clock, now);
  let end = 0;
  return clock.grants.map((grant) => {
    const start = end;
    end += grant.days * DAY_MS;
    const known = clock.since !== null && end > clock.used_ms;
    return {
      reason: grant.reason,
      days: grant.days,
      given_at: grant.at,
      state: end <= gone ? "used" : start <= gone && clock.since !== null && Date.parse(clock.since) <= now.getTime() ? "running" : "waiting",
      ends_at: known ? new Date(Date.parse(clock.since!) + end - clock.used_ms).toISOString() : null,
    };
  });
}
