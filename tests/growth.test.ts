import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jar = vi.hoisted(() => ({ set: vi.fn(), get: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => jar }));

import { loadAccount } from "../src/lib/account";
import { finishRun, startRun } from "../src/lib/agent/run";
import { remember } from "../src/lib/agent/memory";
import { handleStripeEvent } from "../src/lib/billing/webhook";
import { clearGrowth, countOpened, foundingLeft, growthCounts, inviteView, noteSignup, noteTask, personOf, setMentions, takeMention } from "../src/lib/growth/account";
import { addGrant, DAY_MS, freeTime, grantList, setClock, type Clock } from "../src/lib/growth/free-time";
import { stoppedInvites } from "../src/lib/growth/finish";
import { FOUNDING, growthState, INVITE } from "../src/lib/growth/offer";
import { inviteLine, OFFER_LINE, shareMessages, stopsInvites } from "../src/lib/growth/words";
import { ensureReferralCode, recordReferral, referralCodeFor } from "../src/lib/referrals";
import { LocalStore } from "../src/lib/store/local";
import type { UserRecord } from "../src/lib/types";
import { GET as referralLink } from "../src/app/r/[code]/route";

const T0 = Date.parse("2027-02-01T12:00:00.000Z");
const day = (n: number) => new Date(T0 + n * DAY_MS);
let store: LocalStore;
let ip = 0;

beforeEach(() => {
  store = new LocalStore(mkdtempSync(join(tmpdir(), "growth-")));
  vi.useFakeTimers({ now: T0, toFake: ["Date"] });
  jar.set.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const open = (value = "2027-01-01") => vi.stubEnv("GROWTH_OFFER_STARTS_AT", value);
const goTo = (n: number) => vi.setSystemTime(day(n));
const person = (name: string) => store.upsertUser({ email: `${name}@mail.dev` });
const join_ = (user: UserRecord, referrer: string | null, from = `10.0.0.${(ip += 1)}`) => noteSignup(store, { user, referrer, ip: from });
const plan = async (user: UserRecord) => (await loadAccount(store, user)).plan;
const pay = (user: UserRecord, on = true, id = `sub_${user.id}`) =>
  store.upsertSubscription({ user_id: user.id, plan: on ? "pro" : "free", status: on ? "active" : "canceled", stripe_customer_id: null, stripe_subscription_id: id, current_period_end: null, updated_at: new Date().toISOString() });

/** A friend who joins now and really uses it over the next days. The clock is left on the day it counts. */
async function realFriend(name: string, inviter: UserRecord, startDay: number) {
  goTo(startDay);
  const friend = await person(name);
  expect(await join_(friend, inviter.id)).toBe(true);
  for (let n = 0; n < INVITE.tasks; n += 1) {
    goTo(startDay + Math.min(n, INVITE.days - 1));
    await noteTask(store, friend.id, { goal: `task ${n}`, project: "app" });
  }
  return friend;
}

describe("the switch", () => {
  it.each([undefined, "", "soon", "2099-01-01", "2027-01-01/never", "0", "1", "off", "false", "1/5", "2026-02-30", "2027-01-01T00:00", "2027-01-20/2027-01-10", "2027-01-01/2027-03-01/x"])("is off for %s", (value) => {
    if (value !== undefined) open(value);
    expect(growthState()).toBe("off");
  });
  it("opens on its date, and an end date closes it without taking anything back", async () => {
    open("2027-01-01/2027-02-05");
    expect(growthState()).toBe("open");
    const alice = await person("alice");
    const bob = await person("bob");
    await join_(bob, alice.id);
    goTo(5);
    expect(growthState()).toBe("closed");
    expect(await plan(bob)).toBe("pro");
    expect(await join_(await person("late"), alice.id)).toBe(false);
    expect(await foundingLeft(store)).toBeNull();
  });

  it("runs through the whole last day, whatever the length of the month", () => {
    open("2027-01-01/2027-02-28");
    vi.setSystemTime("2027-02-28T23:59:59.999Z");
    expect(growthState()).toBe("open");
    vi.setSystemTime("2027-03-01T00:00:00.000Z");
    expect(growthState()).toBe("closed");
    open("2027-01-01/2027-02-28T10:00:00+02:00");
    vi.setSystemTime("2027-02-28T08:00:00.000Z");
    expect(growthState()).toBe("closed");
  });

  it("touches nothing in the store while it is off", async () => {
    const alice = await person("alice");
    const bob = await person("bob");
    const reads = vi.spyOn(store, "cacheGet");
    const writes = [vi.spyOn(store, "cacheSet"), vi.spyOn(store, "cacheAdd")];
    expect(await join_(bob, alice.id)).toBe(false);
    await noteTask(store, bob.id, { goal: "x", project: "y" });
    await countOpened(store, "aaaaaaaaaa", "1.1.1.1", "Mozilla/5.0");
    expect(await takeMention(store, bob.id, new Date())).toBe(false);
    expect(await setMentions(store, bob.id, false)).toBe(false);
    expect(await stoppedInvites(store, bob.id, "no invite notes")).toBe(false);
    expect(await inviteView(store, bob.id)).toBeNull();
    expect(await foundingLeft(store)).toBeNull();
    const account = await loadAccount(store, bob);
    expect(account).toMatchObject({ plan: "free", paid_plan: "free" });
    expect(account).not.toHaveProperty("growth");
    await pay(bob);
    expect(await plan(bob)).toBe("pro");
    expect(reads).not.toHaveBeenCalled();
    for (const write of writes) expect(write).not.toHaveBeenCalled();
  });

  it("puts free time away when it is switched off, and brings it back", async () => {
    open();
    const bob = await person("bob");
    await join_(bob, (await person("alice")).id);
    expect(await plan(bob)).toBe("pro");
    open("");
    expect(await plan(bob)).toBe("free");
  });
});

describe("the clock", () => {
  const none: Clock = { grants: [], used_ms: 0, since: null };
  const grant = (id: string, days = 30) => ({ id, reason: "friend" as const, days, at: day(0).toISOString() });

  it("stacks grants one after the other and gives none twice", () => {
    let clock = addGrant(none, grant("a"), false, day(0));
    clock = addGrant(clock, grant("b"), false, day(10));
    expect(addGrant(clock, grant("b"), false, day(11))).toBe(clock);
    expect(freeTime(clock, day(10))).toEqual({ active: true, ends_at: day(60).toISOString(), days_left: 50 });
    expect(grantList(clock, day(35)).map((line) => [line.state, line.ends_at])).toEqual([["used", day(30).toISOString()], ["running", day(60).toISOString()]]);
    expect(freeTime(clock, day(60))).toBeNull();
  });

  it("stands still while something better covers the account, however long", () => {
    let clock = addGrant(none, grant("a"), false, day(0));
    clock = setClock(clock, true, day(10));
    expect(freeTime(clock, day(200))).toEqual({ active: false, ends_at: null, days_left: 20 });
    clock = setClock(clock, false, day(200));
    expect(freeTime(clock, day(200))?.ends_at).toBe(day(220).toISOString());
  });

  it("starts a grant that comes after a gap from that day", () => {
    let clock = addGrant(none, grant("a", 10), false, day(0));
    clock = addGrant(clock, grant("b", 10), false, day(100));
    expect(freeTime(clock, day(100))).toEqual({ active: true, ends_at: day(110).toISOString(), days_left: 10 });
  });
});

describe("the plan of an account", () => {
  it("gives a friend 30 days of Pro and then Free, with nothing charged or renewed", async () => {
    open();
    const bob = await person("bob");
    await join_(bob, (await person("alice")).id);
    expect(await loadAccount(store, bob)).toMatchObject({ plan: "pro", paid_plan: "free", subscription: null, growth: { time: { active: true, days_left: 30 } } });
    goTo(29.9);
    expect(await plan(bob)).toBe("pro");
    goTo(30);
    expect(await plan(bob)).toBe("free");
    expect(await store.getSubscription(bob.id)).toBeNull();
  });

  it("waits while a gift from the owner runs, and goes on when the gift ends", async () => {
    open();
    const bob = await person("bob");
    await join_(bob, (await person("alice")).id);
    goTo(10);
    const gifted = { ...bob, proGiftUntil: day(60).toISOString() };
    expect(await loadAccount(store, gifted)).toMatchObject({ plan: "pro", paid_plan: "free", giftUntil: gifted.proGiftUntil, growth: { time: { active: false, days_left: 20 } } });
    goTo(61);
    const after = await loadAccount(store, gifted);
    expect(after).toMatchObject({ plan: "pro", growth: { time: { active: true, days_left: 20 } } });
    expect(after.giftUntil).toBeUndefined();
  });

  it("never replaces or shortens a paid plan: the days wait and run again after it", async () => {
    open();
    const bob = await person("bob");
    await join_(bob, (await person("alice")).id);
    goTo(10);
    await store.upsertSubscription({ user_id: bob.id, plan: "builder", status: "active", stripe_customer_id: null, stripe_subscription_id: "sub_b", current_period_end: null, updated_at: day(10).toISOString() });
    expect(await loadAccount(store, bob)).toMatchObject({ plan: "builder", growth: { time: { active: false, ends_at: null, days_left: 20 } } });
    goTo(100);
    expect(await plan(bob)).toBe("builder");
    await pay(bob, false, "sub_b");
    expect(await loadAccount(store, bob)).toMatchObject({ plan: "pro", growth: { time: { active: true, days_left: 20 } } });
    goTo(120);
    expect(await plan(bob)).toBe("free");
  });

  it("stops the clock when the payment arrives, not at the next visit", async () => {
    open();
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_not_real");
    vi.stubEnv("STRIPE_PRICE_PRO", "price_pro");
    const bob = await person("bob");
    await join_(bob, (await person("alice")).id);
    goTo(10);
    const event = (type: string, status: string, n: number) => ({ id: `evt_${n}`, type, created: Math.floor(Date.now() / 1000), data: { object: { id: "sub_1", customer: "cus_1", status, metadata: { userId: bob.id }, items: { data: [{ price: { id: "price_pro" } }] } } } }) as never;
    await handleStripeEvent(event("customer.subscription.created", "active", 1), store);
    goTo(200);
    await handleStripeEvent(event("customer.subscription.deleted", "canceled", 2), store);
    goTo(219);
    expect(await plan(bob)).toBe("pro");
    goTo(221);
    expect(await plan(bob)).toBe("free");
  });

  it("starts an earned reward after the public trial, not inside it", async () => {
    open();
    const alice = await person("alice");
    await realFriend("bob", alice, 0);
    vi.stubEnv("TRIAL_STARTS_AT", day(5).toISOString());
    goTo(9.5);
    expect(await loadAccount(store, alice)).toMatchObject({ plan: "pro", trial: { active: true }, growth: { time: { active: false, ends_at: day(49).toISOString() } } });
  });
});

describe("earning a reward", () => {
  it("pays nothing for a sign-up, and 30 days a week after the friend really used it", async () => {
    open();
    const alice = await person("alice");
    const friend = await person("bob");
    await join_(friend, alice.id);
    expect(await plan(alice)).toBe("free");
    // The same task again, or five in one day, is not real use.
    for (let n = 0; n < 9; n += 1) await noteTask(store, friend.id, { goal: "Same task!", project: "app" });
    for (let n = 0; n < 6; n += 1) await noteTask(store, friend.id, { goal: `task ${n}`, project: "app" });
    goTo(1);
    await noteTask(store, friend.id, { goal: "same  TASK", project: "app" });
    await noteTask(store, friend.id, { goal: "another", project: "app" });
    expect((await inviteView(store, alice.id))?.active).toBe(0);
    goTo(2);
    await noteTask(store, friend.id, { goal: "a third day", project: "app" });
    expect(await inviteView(store, alice.id)).toMatchObject({ joined: 1, active: 1, waiting: 1, earned_days: 0, next: { friends: 3 } });
    goTo(8.9);
    expect(await plan(alice)).toBe("free");
    goTo(9);
    expect(await plan(alice)).toBe("pro");
    expect(await inviteView(store, alice.id)).toMatchObject({ waiting: 0, earned_days: 30, time: { days_left: 30 } });
    expect(await growthCounts(store)).toEqual({ opened: 0, signups: 1, activated: 1, rewarded: 1, paid: 0 });
  });

  it("counts a friend who does more in the first days than most do in a month", async () => {
    open();
    const alice = await person("alice");
    const friend = await person("bob");
    await join_(friend, alice.id);
    for (let n = 0; n < 65; n += 1) await noteTask(store, friend.id, { goal: `busy ${n}`, project: "app" });
    for (const n of [1, 2]) {
      goTo(n);
      await noteTask(store, friend.id, { goal: `day ${n}`, project: "app" });
    }
    expect((await inviteView(store, alice.id))?.active).toBe(1);
  });

  it("does not count use that comes too late", async () => {
    open();
    const alice = await person("alice");
    const friend = await person("bob");
    await join_(friend, alice.id);
    for (let n = 0; n < 6; n += 1) {
      goTo(31 + n);
      await noteTask(store, friend.id, { goal: `task ${n}`, project: "app" });
    }
    expect((await inviteView(store, alice.id))?.active).toBe(0);
  });

  it("counts one reward when the last task and the reward each arrive many times at once", async () => {
    open();
    const alice = await person("alice");
    const friend = await person("bob");
    await join_(friend, alice.id);
    for (let n = 0; n < 4; n += 1) {
      goTo(n);
      await noteTask(store, friend.id, { goal: `task ${n}`, project: "app" });
    }
    await Promise.all(Array.from({ length: 6 }, (_, n) => noteTask(store, friend.id, { goal: `last ${n}`, project: "app" })));
    goTo(20);
    await Promise.all(Array.from({ length: 6 }, () => loadAccount(store, alice)));
    expect(await inviteView(store, alice.id)).toMatchObject({ joined: 1, active: 1, earned_days: 30 });
    expect(await growthCounts(store)).toMatchObject({ activated: 1, rewarded: 1 });
  });

  it("keeps both friends who sign up at the same moment", async () => {
    open();
    const alice = await person("alice");
    const friends = await Promise.all(["a", "b", "c", "d"].map(person));
    await Promise.all(friends.map((friend) => join_(friend, alice.id)));
    expect((await inviteView(store, alice.id))?.joined).toBe(4);
  });

  it("adds at most 3 rewards in 30 days and 12 in a year, and the rest wait", async () => {
    open();
    const alice = await person("alice");
    for (let n = 0; n < 14; n += 1) await realFriend(`f${n}`, alice, 0);
    goTo(10);
    await loadAccount(store, alice);
    expect(await inviteView(store, alice.id)).toMatchObject({ active: 14, waiting: 11, earned_days: 90, next: null });
    for (let month = 1; month < 12; month += 1) {
      goTo(10 + month * 30);
      await loadAccount(store, alice);
    }
    expect(await inviteView(store, alice.id)).toMatchObject({ waiting: 2, earned_days: 360 });
    goTo(10 + 366);
    await loadAccount(store, alice);
    expect(await inviteView(store, alice.id)).toMatchObject({ waiting: 0, earned_days: 420 });
  });

  it("is free while 3 invited friends pay, and the earned days wait meanwhile", async () => {
    open();
    const alice = await person("alice");
    const friends = [];
    for (const name of ["a", "b", "c"]) friends.push(await realFriend(name, alice, 0));
    goTo(10);
    expect(await plan(alice)).toBe("pro");
    for (const friend of friends) {
      await pay(friend);
      await loadAccount(store, friend);
    }
    expect(await loadAccount(store, alice)).toMatchObject({ plan: "pro", growth: { by_friends: true, time: { active: false, days_left: 90 } } });
    goTo(300);
    await pay(friends[0], false);
    await loadAccount(store, friends[0]);
    expect(await loadAccount(store, alice)).toMatchObject({ plan: "pro", growth: { by_friends: false, time: { active: true, days_left: 90 } } });
    expect((await growthCounts(store)).paid).toBe(3);
  });
});

describe("when the store has a bad moment", () => {
  it("keeps the free plan running when a change cannot be written", async () => {
    open();
    const alice = await person("alice");
    await realFriend("bob", alice, 0);
    goTo(9);
    await loadAccount(store, alice);
    await realFriend("carl", alice, 9);
    goTo(19);
    vi.spyOn(store, "cacheSet").mockRejectedValue(new Error("down"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await plan(alice)).toBe("pro");
  });

  it("tells the inviter again when the first try to say that a friend pays was lost", async () => {
    open();
    const alice = await person("alice");
    const friend = await person("bob");
    await join_(friend, alice.id);
    await pay(friend);
    const real = store.cacheSet.bind(store);
    const broken = vi.spyOn(store, "cacheSet").mockImplementation(async (input) => {
      if (input.key.endsWith(alice.id)) throw new Error("down");
      return real(input);
    });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await plan(friend)).toBe("pro");
    broken.mockRestore();
    await loadAccount(store, friend);
    expect((await inviteView(store, alice.id))?.paying).toBe(1);
  });

  it("stops the inviter's days when the third friend starts to pay, not at the inviter's next visit", async () => {
    open();
    const alice = await person("alice");
    const friends = [];
    for (const name of ["a", "b", "c"]) friends.push(await realFriend(name, alice, 0));
    goTo(10);
    await loadAccount(store, alice);
    for (const friend of friends) {
      await pay(friend);
      await loadAccount(store, friend);
    }
    goTo(60);
    expect(await loadAccount(store, alice)).toMatchObject({ growth: { by_friends: true, time: { days_left: 90 } } });
  });
});

describe("limits on abuse", () => {
  it("sees throwaway mail behind a subdomain", async () => {
    open();
    const alice = await person("alice");
    await join_(await store.upsertUser({ email: "x@a1.mailinator.com" }), alice.id);
    expect((await inviteView(store, alice.id))?.joined).toBe(0);
  });

  it("reads one person behind a tag or Gmail dots", () => {
    expect(personOf("A.B.C+x@googlemail.com")).toBe("abc@gmail.com");
    expect(personOf("a.b+x@mail.dev")).toBe("a.b@mail.dev");
  });

  it("gives nothing for inviting yourself", async () => {
    open();
    const alice = await store.upsertUser({ email: "al.ice@gmail.com" });
    expect(await join_(alice, alice.id)).toBe(false);
    expect(await join_(await store.upsertUser({ email: "alice+2@gmail.com" }), alice.id)).toBe(false);
  });

  it("gives one gift to one person, also after they delete the account", async () => {
    open();
    const alice = await person("alice");
    const bob = await person("bob");
    expect(await join_(bob, alice.id)).toBe(true);
    expect(await join_(bob, alice.id)).toBe(false);
    await clearGrowth(store, bob.id);
    await store.deleteAccount(bob.id);
    expect(await join_(await person("bob+again"), alice.id)).toBe(false);
    // Someone who signed up without an invite comes back with one.
    await join_(await person("carol"), null);
    expect(await join_(await person("carol+1"), alice.id)).toBe(false);
  });

  it("stops counting a burst from one address, and throwaway mail, for the inviter", async () => {
    open();
    const alice = await person("alice");
    for (let n = 0; n < INVITE.perAddressPerDay + 3; n += 1) expect(await join_(await person(`b${n}`), alice.id, "9.9.9.9")).toBe(true);
    await join_(await store.upsertUser({ email: "x@mailinator.com" }), alice.id);
    expect((await inviteView(store, alice.id))?.joined).toBe(INVITE.perAddressPerDay);
  });

  it("leaves test and staff accounts out of the gift and the counts", async () => {
    open();
    expect(await join_(await store.upsertUser({ email: "someone@example.com" }), (await person("alice")).id)).toBe(false);
    expect((await growthCounts(store)).signups).toBe(0);
  });

  it("counts an opened link once, and no preview or crawler", async () => {
    open();
    for (const agent of ["Mozilla/5.0", "Mozilla/5.0", "Slackbot-LinkExpanding 1.0", "Googlebot/2.1", null]) await countOpened(store, "abcdefghij", "7.7.7.7", agent);
    expect((await growthCounts(store)).opened).toBe(1);
  });
});

describe("deleting an account", () => {
  it("takes a friend off the inviter's list before the reward, and leaves an earned one", async () => {
    open();
    const alice = await person("alice");
    const early = await realFriend("early", alice, 0);
    goTo(9);
    await loadAccount(store, alice);
    const late = await realFriend("late", alice, 9);
    for (const friend of [early, late]) await clearGrowth(store, friend.id);
    goTo(30);
    await loadAccount(store, alice);
    expect(await inviteView(store, alice.id)).toMatchObject({ joined: 0, earned_days: 30 });
    const left = JSON.stringify((await store.cacheGet(`grow:v1:${alice.id}`))?.output);
    for (const friend of [early, late]) expect(left).not.toContain(friend.id);
    expect(await store.cacheGet(`grow:v1:${early.id}`)).toBeNull();
  });

  it("leaves nothing of a rewarded friend in the inviter's record, not even a code of the account", async () => {
    open();
    const alice = await person("alice");
    const bob = await realFriend("bob", alice, 0);
    goTo(9);
    await loadAccount(store, alice);
    const ids = async () => ((await store.cacheGet(`grow:v1:${alice.id}`))?.output as { grants: { id: string }[] }).grants.map((grant) => grant.id);
    const before = await ids();
    await clearGrowth(store, bob.id);
    expect(await ids()).toHaveLength(1);
    expect(await ids()).not.toEqual(before);
    expect(await plan(alice)).toBe("pro");
  });

  it("does not bring the record back when a page load was under way", async () => {
    open();
    const alice = await person("alice");
    await realFriend("bob", alice, 0);
    goTo(9);
    const read = store.cacheGet.bind(store);
    let cleared = false;
    vi.spyOn(store, "cacheGet").mockImplementation(async (key) => {
      const saved = await read(key);
      if (key === `grow:v1:${alice.id}` && !cleared) {
        cleared = true;
        await clearGrowth(store, alice.id);
      }
      return saved;
    });
    await loadAccount(store, alice);
    expect(await read(`grow:v1:${alice.id}`)).toBeNull();
  });

  it("removes the inviter from its friends, who keep their days, also with the switch off", async () => {
    open();
    const alice = await person("alice");
    const bob = await person("bob");
    await join_(bob, alice.id);
    open("");
    await clearGrowth(store, alice.id);
    expect(JSON.stringify((await store.cacheGet(`grow:v1:${bob.id}`))?.output)).not.toContain(alice.id);
    open();
    expect(await plan(bob)).toBe("pro");
  });
});

describe("the referral link", () => {
  const visit = (code: string, headers: Record<string, string> = {}, query = "") => referralLink(new Request(`http://x/r/${code}${query}`, { headers }), { params: Promise.resolve({ code }) });

  it("goes home as before while the offer is off", async () => {
    const response = await visit(referralCodeFor("u"));
    expect(response.headers.get("location")).toMatch(/\/\?ref=1$/);
    expect(response.headers.get("set-cookie")).toContain(`tact_ref=${referralCodeFor("u")}`);
  });

  it("goes to the invite page while it is open, and its button to sign-up with the code remembered", async () => {
    open();
    const { getStore } = await import("../src/lib/store");
    const live = getStore();
    const owner = await live.upsertUser({ email: `owner-${Math.random()}@mail.dev` });
    const code = await ensureReferralCode(live, owner.id);
    const first = await visit(code);
    expect(first.headers.get("location")).toMatch(new RegExp(`/invite/${code}$`));
    expect(first.headers.get("set-cookie")).toContain(`tact_ref=${code}`);
    expect((await visit(code, {}, "?start=1")).headers.get("location")).toContain("/login?mode=signup");
    // A browser where an account was already used keeps its mark.
    expect((await visit(code, { cookie: "tact_ref=used" })).headers.get("set-cookie")).toBeNull();
    expect((await visit("aaaaaaaaaa")).headers.get("location")).toMatch(/\/\?ref=1$/);
  });

  it("keeps the 50 calls of the first program beside the free days", async () => {
    open();
    const alice = await person("alice");
    const code = await ensureReferralCode(store, alice.id);
    expect(await recordReferral(store, (await person("bob")).id, code)).toBe(alice.id);
  });
});

describe("the agent's line", () => {
  const good = { outcome: "done", verified: true, lessons: 1, problems: 0 };
  const base = { open: true, moment: good, stopped: false, link: "https://t/r/x", now: day(0) };

  it("comes only after checked work with an earlier lesson and no problem", () => {
    expect(inviteLine(base)).toContain("https://t/r/x");
    expect(inviteLine(base)).not.toContain("\n");
    for (const change of [{ outcome: "failed" }, { outcome: "partial" }, { outcome: "abandoned" }, { verified: false }, { lessons: 0 }, { problems: 1 }]) {
      expect(inviteLine({ ...base, moment: { ...good, ...change } })).toBeNull();
    }
    expect(inviteLine({ ...base, open: false })).toBeNull();
    expect(inviteLine({ ...base, stopped: true })).toBeNull();
    expect(inviteLine({ ...base, lastAt: day(-13).toISOString() })).toBeNull();
    expect(inviteLine({ ...base, lastAt: day(-14).toISOString() })).not.toBeNull();
  });

  it("knows a request to stop from work on somebody's invite page", () => {
    for (const text of ["no invite notes", "Please stop the invite notes", "don't show me invite lines again", "No more invite messages", "User said: no invite notes", "Stop showing me the invite notes, please."]) expect(stopsInvites(text)).toBe(true);
    for (const text of ["Never use emojis in the invite messages", "don't break the invite message layout", "stop the invite line from wrapping", "Do not log invite notes that hold an email address", "build an invite page", "stop the referral email from failing", "add invite notes to the calendar app"]) expect(stopsInvites(text)).toBe(false);
  });

  async function workOnce(user: UserRecord, n: number, extra: object = {}) {
    const options = { appUrl: "https://t", now: new Date() };
    const run = await startRun(store, user.id, "free", { request: `Fix the stripe webhook signature check number ${n}`, project: "shop" }, options);
    return finishRun(store, user.id, "free", { run: run.run, outcome: "done", summary: "Fixed the webhook check", evidence: { tests: "passed", proof: "npm test: 12 passed" }, ...extra }, options);
  }

  it("is added to a finish at a good moment, once in 14 days, until the user stops it", async () => {
    const alice = await person("alice");
    await remember(store, alice.id, "free", { kind: "lesson", text: "Stripe webhook signature check: read the raw body before parsing", scope: "shop" }, { source: "user" });
    const quiet = await workOnce(alice, 1);
    expect(quiet).not.toHaveProperty("invite");
    open();
    const said = await workOnce(alice, 2);
    expect(said).toHaveProperty("invite");
    expect((said as { next: string }).next).toContain(`/r/${referralCodeFor(alice.id)}`);
    expect(await workOnce(alice, 3)).not.toHaveProperty("invite");
    goTo(15);
    expect(await workOnce(alice, 4, { user_feedback: ["no invite notes please"] })).not.toHaveProperty("invite");
    goTo(40);
    expect(await workOnce(alice, 5)).not.toHaveProperty("invite");
    expect((await inviteView(store, alice.id))?.mentions).toBe(false);
  });

  it("is said by one of two finishes at the same moment", async () => {
    open();
    const alice = await person("alice");
    const taken = await Promise.all([1, 2, 3].map(() => takeMention(store, alice.id, new Date())));
    expect(taken.filter(Boolean)).toHaveLength(1);
  });
});

describe("ready messages", () => {
  it("all carry the link and say what the sender gets", () => {
    for (const message of shareMessages("https://t/r/x")) {
      expect(message.text).toContain("https://t/r/x");
      expect(message.text).toContain(`I get ${INVITE.rewardDays} free days if you use it`);
      expect(message.text).not.toMatch(/[–—]/);
    }
    expect(shareMessages(`https://www.tactmcp.com/r/abcdefghij`)[0].text.length).toBeLessThanOrEqual(280);
    expect(OFFER_LINE).not.toMatch(/[–—]/);
  });
});

describe("founding places", () => {
  it("are counted from accounts that paid, once each, and stop at the last one", async () => {
    open();
    expect(await foundingLeft(store)).toBe(FOUNDING.seats);
    const users = [];
    for (let n = 0; n < FOUNDING.seats + 2; n += 1) users.push(await person(`p${n}`));
    for (const user of users) await pay(user);
    await Promise.all(users.slice(0, 5).map((user) => loadAccount(store, user)));
    await loadAccount(store, users[0]);
    expect(await foundingLeft(store)).toBe(FOUNDING.seats - 5);
    for (const user of users) await loadAccount(store, user);
    expect(await foundingLeft(store)).toBe(0);
    expect((await inviteView(store, users[0].id))?.seat).toBeGreaterThan(0);
    expect((await inviteView(store, users.at(-1)!.id))?.seat).toBeNull();
    // A place is not sold twice, and a deleted account leaves nothing that points to it.
    await clearGrowth(store, users[0].id);
    expect(await foundingLeft(store)).toBe(0);
  });

  it("no longer promise the old price after the plan was cancelled and bought again", async () => {
    open();
    const user = await person("back");
    await pay(user);
    await loadAccount(store, user);
    expect((await inviteView(store, user.id))?.seat).toBe(1);
    await pay(user, false);
    await loadAccount(store, user);
    await pay(user, true, "sub_new");
    await loadAccount(store, user);
    expect((await inviteView(store, user.id))?.seat).toBeNull();
    expect(await foundingLeft(store)).toBe(FOUNDING.seats - 1);
    await clearGrowth(store, user.id);
    expect((await store.cacheGet("grow:founding"))?.output).toMatchObject({ seats: [{ who: null }] });
  });

  it("are not taken by a plan without a Stripe subscription, or by a test account", async () => {
    open();
    const given = await person("given");
    await pay(given, true, null as never);
    await loadAccount(store, given);
    const test = await store.upsertUser({ email: "t@example.com" });
    await pay(test);
    await loadAccount(store, test);
    expect(await foundingLeft(store)).toBe(FOUNDING.seats);
  });
});
