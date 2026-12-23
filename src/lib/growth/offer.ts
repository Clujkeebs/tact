import type { Plan } from "../types";

/**
 * The growth offer: a month of Pro for a friend, a month for whoever invited them, and the founding places.
 *
 * Everything here is off unless GROWTH_OFFER_STARTS_AT holds a date. Then it starts on that date. A second date
 * after a slash ("2027-01-05/2027-06-01") ends it: nobody new is let in, and what was already earned still runs,
 * which is what the terms promise. Unset, in the future or unreadable means off, and nothing is read or written.
 */
export type GrowthState = "off" | "open" | "closed";

function dates(): { from: number; to: number | null } {
  const [from, to] = (process.env.GROWTH_OFFER_STARTS_AT?.trim() ?? "").split("/");
  return { from: Date.parse(from), to: to === undefined ? null : Date.parse(to) };
}

export function growthState(now: Date = new Date()): GrowthState {
  const { from, to } = dates();
  if (!Number.isFinite(from) || from > now.getTime() || (to !== null && !Number.isFinite(to))) return "off";
  return to !== null && to <= now.getTime() ? "closed" : "open";
}

export const growthOpen = (now?: Date): boolean => growthState(now) === "open";

/** The date a legal page took effect: its own, or the day the offer started when that is later, because the offer adds to the page. */
export function effectiveDate(own: string, now?: Date): string {
  const date = growthState(now) === "off" ? Date.parse(own) : Math.max(Date.parse(own), dates().from);
  return new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** The plan whose limits free time runs at. */
export const FREE_TIME_PLAN: Plan = "pro";

export const INVITE = {
  /** Days the friend gets, from sign-up. */
  friendDays: 30,
  /** Days the inviter gets for each friend who really uses Tact. */
  rewardDays: 30,
  /** Really using it: this many different finished tasks, on this many days, within this many days of joining. */
  tasks: 5,
  days: 3,
  withinDays: 30,
  /** The reward is added this long after the friend gets there. */
  holdDays: 7,
  /** Rewards added in any 30 days and in any 365. The rest wait their turn, none is lost. */
  perMonth: 3,
  perYear: 12,
  /** With this many invited friends paying at once, the inviter's Pro is free while they stay. */
  payingFriends: 3,
  /** Sign-ups through one link from one network address in a day, after which they no longer count for the inviter. */
  perAddressPerDay: 5,
  /** The agent may mention the link at most once in this many days. */
  mentionEveryDays: 14,
} as const;

/** Friends who really use it, and the free time that comes to. The last one is a year's cap. */
export const MILESTONES = [1, 3, 6, INVITE.perYear].map((friends) => ({ friends, days: friends * INVITE.rewardDays }));

/** The first paying customers. The places left are counted from accounts that paid, never typed. */
export const FOUNDING = {
  seats: 20,
  refundDays: 30,
} as const;
