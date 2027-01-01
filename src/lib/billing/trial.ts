import { isGuest } from "../auth/guest";
import { optionalEnv } from "../env";
import { TRIAL_DAYS, trialIsLive } from "../plans";
import type { SubscriptionRecord, UserRecord } from "../types";

/**
 * The 14-day trial: every tool, no card, at the limits of TRIAL_PLAN, whose monthly calls are the fair-use cap.
 *
 * Off unless TRIAL_STARTS_AT holds a date. Then every account without a live subscription has fourteen days from
 * the day it signed up, or from that date when it is older, so nobody who came early misses it. Nothing is stored:
 * the dates decide. After it the account is on Free again and keeps everything it learned.
 */
export { TRIAL_DAYS, TRIAL_PLAN } from "../plans";
const DAY_MS = 86_400_000;
const LIVE = new Set(["active", "trialing", "past_due"]);

export interface Trial {
  active: boolean;
  ends_at: string;
  /** Whole days left, the last one counted. 0 once it is over. */
  days_left: number;
}

export function trialFor(user: Pick<UserRecord, "created_at" | "email">, subscription: Pick<SubscriptionRecord, "status"> | null, now: Date = new Date()): Trial | null {
  // A guest costs nothing to make, so free days wait for an email.
  if (isGuest(user.email)) return null;
  if (!trialIsLive(now) || (subscription && LIVE.has(subscription.status))) return null;
  const joined = Date.parse(user.created_at);
  if (!Number.isFinite(joined)) return null;
  const ends = Math.max(joined, Date.parse(optionalEnv("TRIAL_STARTS_AT")!)) + TRIAL_DAYS * DAY_MS;
  const left = ends - now.getTime();
  return { active: left > 0, ends_at: new Date(ends).toISOString(), days_left: Math.max(0, Math.ceil(left / DAY_MS)) };
}
