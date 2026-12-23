import { createHmac, randomUUID } from "node:crypto";
import { isInternal } from "../agent/journey";
import { withAccountLock } from "../agent/lock";
import { keyPepper } from "../env";
import { PLANS } from "../plans";
import { checkRateLimit } from "../ratelimit";
import type { Store } from "../store/types";
import type { Plan, UserRecord } from "../types";
import { addGrant, clockIsOff, DAY_MS, freeTime, grantList, setClock, type Clock, type FreeTime, type GrantLine } from "./free-time";
import { FOUNDING, growthOpen, growthState, INVITE, MILESTONES } from "./offer";

/**
 * What the growth offer keeps for an account, in one document: its free time, who invited it, the people it
 * invited, its founding place and when its agent last mentioned the link. Nothing here is read or written while the
 * offer is off, and the caller of every function checks nothing: they all return at once.
 *
 * Writes go through a lock that also holds between servers, so two finishes, two sign-ups or two page loads at the
 * same moment cannot give the same days twice or lose one another's change.
 */
const KEEP = 60 * 60 * 24 * 365 * 10;
const PERSON_KEEP = 60 * 60 * 24 * 400;
const recordKey = (userId: string) => `grow:v1:${userId}`;
const COUNTS = "grow:counts";
const SEATS = "grow:founding";

interface Friend {
  id: string;
  joined_at: string;
  /** When this friend had really used Tact. */
  reached_at?: string;
  rewarded?: true;
  paying?: boolean;
}

export interface GrowthRecord extends Clock {
  /** Set only when this account counts for whoever invited it. */
  invited_by?: string;
  joined_at?: string;
  /** One-way codes of the different tasks finished, and the days, until the invite counts. */
  tasks: string[];
  days: string[];
  reached_at?: string;
  /** The inviter's list has been told. */
  told?: true;
  paying?: boolean;
  paid_at?: string;
  friends: Friend[];
  /** The founding place, or 0 when none was left. */
  seat?: number;
  mention_at?: string;
  mention_off?: true;
}

const EMPTY: GrowthRecord = { grants: [], used_ms: 0, since: null, tasks: [], days: [], friends: [] };
const code = (value: string) => createHmac("sha256", keyPepper()).update(`growth:${value}`).digest("hex").slice(0, 24);
const off = (now: Date) => growthState(now) === "off";

async function find(store: Store, userId: string): Promise<GrowthRecord | null> {
  const saved = (await store.cacheGet(recordKey(userId)))?.output as Partial<GrowthRecord> | null | undefined;
  return saved ? { ...EMPTY, ...saved } : null;
}

async function locked<T>(store: Store, name: string, work: () => Promise<T>): Promise<T> {
  return withAccountLock(`growth:${name}`, async () => {
    const key = `grow:lock:${name}`;
    for (let turn = 0; !(await store.cacheAdd({ key, tool: "growth", output: {}, ttlSeconds: 15 })); turn += 1) {
      if (turn >= 60) throw new Error("growth record is busy");
      await new Promise((resolve) => setTimeout(resolve, 40 + Math.random() * 40));
    }
    try {
      return await work();
    } finally {
      await store.cacheDelete(key).catch(() => undefined);
    }
  });
}

/** Read, change and write one account's record as one step. `change` returns null to leave it as it is. */
async function update(store: Store, userId: string, change: (record: GrowthRecord) => GrowthRecord | null | Promise<GrowthRecord | null>): Promise<GrowthRecord> {
  return locked(store, userId, async () => {
    const before = (await find(store, userId)) ?? EMPTY;
    const next = await change(before);
    if (!next) return before;
    await store.cacheSet({ key: recordKey(userId), tool: "growth", output: next, ttlSeconds: KEEP });
    return next;
  });
}

// ---------------------------------------------------------------- counts

export interface GrowthCounts { opened: number; signups: number; activated: number; rewarded: number; paid: number }
const NO_COUNTS: GrowthCounts = { opened: 0, signups: 0, activated: 0, rewarded: 0, paid: 0 };

export async function growthCounts(store: Store): Promise<GrowthCounts> {
  return { ...NO_COUNTS, ...((await store.cacheGet(COUNTS))?.output as Partial<GrowthCounts> | undefined) };
}

/** Totals only: no account, address or code. A lost count never stops the work it counts. */
async function bump(store: Store, name: keyof GrowthCounts, by = 1): Promise<void> {
  try {
    await locked(store, "counts", async () => {
      const counts = await growthCounts(store);
      await store.cacheSet({ key: COUNTS, tool: "growth", output: { ...counts, [name]: counts[name] + by }, ttlSeconds: KEEP });
    });
  } catch (error) {
    console.warn("[tact] growth count skipped", error);
  }
}

const BOT = /bot|crawl|spider|slurp|preview|unfurl|embed|facebookexternalhit|whatsapp|telegram|slack|discord|curl|wget|python|node|axios|headless/i;

/** Count a person opening an invite link: once a day for one address and link, and never a link preview or a crawler. */
export async function countOpened(store: Store, inviteCode: string, ip: string, agent: string | null, now = new Date()): Promise<void> {
  if (!growthOpen(now) || !agent || BOT.test(agent)) return;
  if (!checkRateLimit(`invite-open:${inviteCode}:${ip}`, 1, DAY_MS).allowed) return;
  await bump(store, "opened");
}

// ---------------------------------------------------------------- joining

/** Mail services made for throwaway addresses. A sign-up from one never counts for the inviter. */
const THROWAWAY = new Set(["mailinator.com", "guerrillamail.com", "10minutemail.com", "tempmail.com", "temp-mail.org", "yopmail.com", "trashmail.com", "sharklasers.com", "getnada.com", "maildrop.cc", "dispostable.com", "throwawaymail.com", "mohmal.com", "moakt.com", "emailondeck.com"]);

/** Also behind a subdomain: many of these services give out as many as you like. */
const isThrowaway = (domain: string): boolean => domain.split(".").some((_, index, parts) => THROWAWAY.has(parts.slice(index).join(".")));

/** One person, however they wrote the address: no +tag, and no dots at Gmail, which ignores them. */
export function personOf(email: string): string {
  const address = email.trim().toLowerCase();
  const at = address.lastIndexOf("@");
  const domain = address.slice(at + 1).replace(/^googlemail\.com$/, "gmail.com");
  const name = address.slice(0, at).split("+")[0];
  return `${domain === "gmail.com" ? name.replaceAll(".", "") : name}@${domain}`;
}

/**
 * A new account. With a referrer, and if it is a new person, it gets its days at once and joins the referrer's list.
 * Returns whether the gift was given.
 */
export async function noteSignup(store: Store, input: { user: UserRecord; referrer: string | null; ip: string }, now = new Date()): Promise<boolean> {
  if (!growthOpen(now)) return false;
  const { user, referrer, ip } = input;
  const person = personOf(user.email);
  // Every new address is noted, invited or not, and the note outlives the account: one gift for one person.
  const isNew = await store.cacheAdd({ key: `grow:person:${code(person)}`, tool: "growth", output: {}, ttlSeconds: PERSON_KEEP });
  if (!referrer || !isNew || isInternal(user.email)) return false;
  const owner = await store.getUserById(referrer);
  if (!owner || owner.deleted_at || owner.id === user.id || personOf(owner.email) === person) return false;
  // Someone who was here before the notes began, back with a tag on the same address.
  const earlier = person === user.email.toLowerCase() ? null : await store.getUserByEmail(person);
  if (earlier && earlier.id !== user.id) return false;

  const counts =
    !isThrowaway(person.split("@")[1]) &&
    (ip === "unknown" || checkRateLimit(`invite-join:${referrer}:${ip}`, INVITE.perAddressPerDay, DAY_MS).allowed);
  const at = now.toISOString();
  let given = false;
  await update(store, user.id, (record) => {
    if (record.joined_at) return null;
    given = true;
    const gift = { id: "welcome", reason: "welcome", days: INVITE.friendDays, at } as const;
    return { ...addGrant(record, gift, false, now), joined_at: at, ...(counts ? { invited_by: referrer } : {}) };
  });
  if (!given) return false;
  if (counts) await tellInviter(store, referrer, { id: user.id, joined_at: at }, now);
  await bump(store, "signups");
  return true;
}

/** Add or update one friend on the inviter's list. */
async function tellInviter(store: Store, inviter: string, friend: Friend, now: Date): Promise<void> {
  const owner = await store.getUserById(inviter);
  if (!owner || owner.deleted_at) return;
  await update(store, inviter, (record) => {
    const known = record.friends.find((entry) => entry.id === friend.id);
    const next = { ...record, friends: known ? record.friends.map((entry) => (entry === known ? { ...known, ...friend } : entry)) : [...record.friends, friend] };
    // Pro is free from here on, so the days stop now and not at the inviter's next visit. The visit starts them again.
    return payingFriends(next) >= INVITE.payingFriends ? setClock(next, true, now) : next;
  });
}

// ---------------------------------------------------------------- really using it

/** A task finished as done. The same task again counts once, and only a different one adds its day. */
export async function noteTask(store: Store, userId: string, task: { goal: string; project: string }, now = new Date()): Promise<void> {
  if (off(now)) return;
  try {
    const saved = await find(store, userId);
    if (!saved?.invited_by || saved.told) return;
    if (!saved.reached_at && now.getTime() > Date.parse(saved.joined_at!) + INVITE.withinDays * DAY_MS) return;
    const mark = code(`${userId}:${task.project}:${task.goal.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()}`);
    let first = false;
    const record = await update(store, userId, (before) => {
      if (!before.invited_by || before.reached_at || before.tasks.includes(mark)) return null;
      // The newest are enough to know a repeat, and a busy first day must not stop the days after it from counting.
      const tasks = [...before.tasks, mark].slice(-60);
      const days = [...new Set([...before.days, now.toISOString().slice(0, 10)])];
      first = tasks.length >= INVITE.tasks && days.length >= INVITE.days;
      // Once it counts, the codes have done their work and go.
      return first ? { ...before, tasks: [], days: [], reached_at: now.toISOString() } : { ...before, tasks, days };
    });
    if (first) await bump(store, "activated");
    if (record.reached_at && record.invited_by && !record.told) {
      await tellInviter(store, record.invited_by, { id: userId, joined_at: record.joined_at!, reached_at: record.reached_at }, now);
      await update(store, userId, (before) => (before.invited_by ? { ...before, told: true } : null));
    }
  } catch (error) {
    console.warn("[tact] invite progress not saved", error);
  }
}

/** Friends whose reward can be added now: past the hold, oldest first, inside the monthly and yearly caps. */
export function rewardsDue(record: GrowthRecord, now: Date): Friend[] {
  const recent = (days: number) => record.grants.filter((grant) => grant.reason === "friend" && Date.parse(grant.at) > now.getTime() - days * DAY_MS).length;
  const room = Math.max(0, Math.min(INVITE.perMonth - recent(30), INVITE.perYear - recent(365)));
  return record.friends
    .filter((friend) => friend.reached_at && !friend.rewarded && Date.parse(friend.reached_at) + INVITE.holdDays * DAY_MS <= now.getTime())
    .sort((a, b) => a.reached_at!.localeCompare(b.reached_at!))
    .slice(0, room);
}

const payingFriends = (record: GrowthRecord) => record.friends.filter((friend) => friend.paying).length;

export interface Standing {
  time: FreeTime | null;
  /** Enough invited friends pay that Pro is free for as long as they stay. */
  by_friends: boolean;
}

export interface Facts {
  /** On a plan it pays for, whichever way the payment stands. */
  covered: boolean;
  /** A live Stripe subscription in good standing, and what it is for. */
  paying: Plan | null;
  /** Its last subscription was cancelled and is over. */
  ended?: boolean;
  /** When the public trial of this account ends, while it runs. */
  trialEnds?: string;
}

/**
 * Bring an account's free time in line with what it has now, and say what that comes to. Called wherever the plan
 * is decided. Costs one read; it writes only when something changed.
 */
export async function growthStanding(store: Store, user: UserRecord, facts: Facts, now = new Date()): Promise<Standing | null> {
  if (off(now)) return null;
  let record = await find(store, user.id);
  const paying = facts.paying !== null;
  const wantsSeat = (entry: GrowthRecord | null) => paying && entry?.seat === undefined && growthOpen(now) && !isInternal(user.email);
  if (!record && !wantsSeat(record)) return null;
  const covers = (entry: GrowthRecord) => facts.covered || payingFriends(entry) >= INVITE.payingFriends;
  const moved = (entry: GrowthRecord) => clockIsOff(entry, covers(entry), now) || rewardsDue(entry, now).length > 0 ;
  const payingChanged = (entry: GrowthRecord) => !!entry.invited_by && !!entry.paying !== paying;
  // The locked price ends with the plan. The place stays taken.
  const seatEnded = (entry: GrowthRecord) => !!facts.ended && !!entry.seat;
  const from = facts.trialEnds ? new Date(facts.trialEnds) : now;

  if (!record || moved(record) || payingChanged(record) || seatEnded(record) || wantsSeat(record)) {
    const known = record;
    let rewarded = 0;
    let firstPaid = false;
    try {
      // The inviter first: if that is lost, this record still says it is to be told, and the next visit does it.
      let told = false;
      if (known && payingChanged(known)) {
        told = await tellInviter(store, known.invited_by!, { id: user.id, joined_at: known.joined_at!, paying }, now).then(() => true, (error) => {
          console.warn("[tact] inviter not told yet", error);
          return false;
        });
      }
      record = await update(store, user.id, async (before) => {
        // Deleted since it was read: nothing brings it back.
        if (known && before === EMPTY) return null;
        let next = setClock(before, covers(before), now, from);
        for (const friend of rewardsDue(before, now)) {
          rewarded += 1;
          next = addGrant(next, { id: `friend:${code(friend.id)}`, reason: "friend", days: INVITE.rewardDays, at: now.toISOString() }, covers(before), now, from);
          next = { ...next, friends: next.friends.map((entry) => (entry.id === friend.id ? { ...entry, rewarded: true as const } : entry)) };
        }
        if (told && payingChanged(next)) {
          firstPaid = paying && !next.paid_at;
          next = { ...next, paying, ...(firstPaid ? { paid_at: now.toISOString() } : {}) };
        }
        if (seatEnded(next)) next = { ...next, seat: 0 };
        if (wantsSeat(next)) next = { ...next, seat: await claimSeat(store, user.id, facts.paying!, now) };
        return next;
      });
    } catch (error) {
      // The days it had are still its days. What changed is written at the next visit.
      if (!known) throw error;
      console.warn("[tact] free time not saved", error);
      return { time: freeTime(setClock(known, covers(known), now, from), now), by_friends: !facts.covered && payingFriends(known) >= INVITE.payingFriends };
    }
    if (firstPaid) await bump(store, "paid");
    if (rewarded > 0) await bump(store, "rewarded", rewarded);
  }
  return { time: freeTime(record, now), by_friends: !facts.covered && payingFriends(record) >= INVITE.payingFriends };
}

// ---------------------------------------------------------------- founding places

interface Seat { who: string | null; at: string; plan: Plan; price: number }
const readSeats = async (store: Store): Promise<Seat[]> => ((await store.cacheGet(SEATS))?.output as { seats?: Seat[] } | undefined)?.seats ?? [];

async function claimSeat(store: Store, userId: string, plan: Plan, now: Date): Promise<number> {
  return locked(store, "founding", async () => {
    const seats = await readSeats(store);
    const mine = seats.findIndex((seat) => seat.who === code(userId));
    if (mine !== -1) return mine + 1;
    if (seats.length >= FOUNDING.seats) return 0;
    const seat = { who: code(userId), at: now.toISOString(), plan, price: PLANS[plan].priceMonthly };
    await store.cacheSet({ key: SEATS, tool: "growth", output: { seats: [...seats, seat] }, ttlSeconds: KEEP });
    return seats.length + 1;
  });
}

/** Places left, counted from accounts that paid. Null while the offer is not open. */
export async function foundingLeft(store: Store, now = new Date()): Promise<number | null> {
  return growthOpen(now) ? Math.max(0, FOUNDING.seats - (await readSeats(store)).length) : null;
}

// ---------------------------------------------------------------- what the dashboard shows

export interface InviteView {
  joined: number;
  /** Friends who really use it. */
  active: number;
  /** Of those, how many still wait for the hold or a cap. */
  waiting: number;
  paying: number;
  next: { friends: number; days: number } | null;
  earned_days: number;
  time: FreeTime | null;
  grants: GrantLine[];
  mentions: boolean;
  seat: number | null;
}

/** Counts and dates only: nothing here says who a friend is. */
export function viewOf(record: GrowthRecord, now: Date): InviteView {
  const active = record.friends.filter((friend) => friend.reached_at).length;
  return {
    joined: record.friends.length,
    active,
    waiting: record.friends.filter((friend) => friend.reached_at && !friend.rewarded).length,
    paying: payingFriends(record),
    next: MILESTONES.find((milestone) => milestone.friends > active) ?? null,
    earned_days: record.grants.filter((grant) => grant.reason === "friend").reduce((sum, grant) => sum + grant.days, 0),
    time: freeTime(record, now),
    grants: grantList(record, now),
    mentions: !record.mention_off,
    seat: record.seat || null,
  };
}

export async function inviteView(store: Store, userId: string, now = new Date()): Promise<InviteView | null> {
  return off(now) ? null : viewOf((await find(store, userId)) ?? EMPTY, now);
}

// ---------------------------------------------------------------- the agent's line

export async function setMentions(store: Store, userId: string, on: boolean, now = new Date()): Promise<boolean> {
  if (off(now)) return false;
  await update(store, userId, ({ mention_off: _, ...record }) => (on ? record : { ...record, mention_off: true }));
  return true;
}

/** Take the right to say the line now: at most one caller gets it, once in INVITE.mentionEveryDays days, and never after a stop. */
export async function takeMention(store: Store, userId: string, now: Date): Promise<boolean> {
  if (!growthOpen(now)) return false;
  const free = (record: GrowthRecord) => !record.mention_off && !(record.mention_at && Date.parse(record.mention_at) + INVITE.mentionEveryDays * DAY_MS > now.getTime());
  if (!free((await find(store, userId)) ?? EMPTY)) return false;
  let taken = false;
  await update(store, userId, (record) => {
    taken = free(record);
    return taken ? { ...record, mention_at: now.toISOString() } : null;
  });
  return taken;
}

// ---------------------------------------------------------------- deletion

/**
 * Account deletion. Runs whatever the switch says, because the record may be from while it was on. The account goes
 * from its inviter's list and from the records of the friends it invited, who keep their days. The founding place
 * stays taken, with nothing that points to an account.
 */
export async function clearGrowth(store: Store, userId: string): Promise<void> {
  const record = await find(store, userId);
  if (!record) return;
  if (record.invited_by && (await find(store, record.invited_by))) {
    await update(store, record.invited_by, (inviter) => ({
      ...inviter,
      friends: inviter.friends.filter((friend) => friend.id !== userId),
      // The days stay, and the code that named the friend goes.
      grants: inviter.grants.map((grant) => (grant.id === `friend:${code(userId)}` ? { ...grant, id: `friend:${randomUUID()}` } : grant)),
    }));
  }
  for (const friend of record.friends) {
    if (!(await find(store, friend.id))) continue;
    await update(store, friend.id, ({ invited_by: _, ...rest }) => ({ ...rest, tasks: [], days: [] }));
  }
  if (record.seat !== undefined) {
    await locked(store, "founding", async () => {
      const seats = (await readSeats(store)).map((seat) => (seat.who === code(userId) ? { ...seat, who: null } : seat));
      await store.cacheSet({ key: SEATS, tool: "growth", output: { seats }, ttlSeconds: KEEP });
    });
  }
  await locked(store, userId, () => store.cacheDelete(recordKey(userId)));
}
