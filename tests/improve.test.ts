import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AdminImprove } from "../src/components/admin-improve";
import { contributeLesson, sharedLessonsFor } from "../src/lib/agent/commons";
import {
  clearAccountImprovement,
  emptyImprovement,
  GAP_DOMAINS,
  gapDomains,
  IMPROVE_LIMITS,
  type Improvement,
  lessonId,
  lessonWeight,
  pickSharedLessons,
  rankOffers,
  readImprovement,
  readImprovementNow,
  recordFinishSignal,
  type FinishSignal,
  skillEvidence,
  weekOf,
  weeklyReport,
  weeklyReview,
  type WeekTable,
  wilson,
} from "../src/lib/agent/improve";
import type { Store } from "../src/lib/store/types";

/** The two calls the module makes, over a map that copies like a database does. */
class FakeStore {
  data = new Map<string, string>();
  reads: string[] = [];
  failing = false;
  delay = 0;
  async cacheGet(key: string) {
    this.reads.push(key);
    if (this.delay) await new Promise((resolve) => setTimeout(resolve, this.delay));
    if (this.failing) throw new Error("down");
    const text = this.data.get(key);
    return text === undefined ? null : { output: JSON.parse(text) as unknown, hits: 1, created_at: "" };
  }
  async cacheSet(input: { key: string; output: unknown }) {
    if (this.delay) await new Promise((resolve) => setTimeout(resolve, this.delay));
    if (this.failing) throw new Error("down");
    this.data.set(input.key, JSON.stringify(input.output));
  }
  async getUserById(id: string) {
    return { id, email: `${id}@example.test` };
  }
  as() {
    return this as unknown as Store;
  }
}

const [GOOD, BAD, PLAIN, FRESH] = ["code.read-first", "code.acceptance-first", "code.smallest-slice", "code.edge-cases"];
const SKILLS = [GOOD, BAD, PLAIN, FRESH].map((id) => ({ id }));
const NOW = new Date("2026-12-16T10:00:00.000Z");
const signal = (fields: Partial<FinishSignal> = {}): FinishSignal => ({ kind: "feature", outcome: "done", result: "win", offered: [GOOD], used: [GOOD], ...fields });
const order = (improvement: Improvement, runId = "run00000", items = SKILLS) => rankOffers(items, { kind: "feature", improvement, runId }).map((item) => item.id);

describe("ranking", () => {
  it("keeps the given order when nothing is known, whatever the run id", () => {
    for (let n = 0; n < 200; n += 1) expect(order(emptyImprovement(), `run${n}`)).toEqual(SKILLS.map((item) => item.id));
  });

  it("moves nothing on one report", async () => {
    const store = new FakeStore();
    await recordFinishSignal(store.as(), "a", signal({ result: "loss", outcome: "failed" }), NOW);
    expect(order(await readImprovementNow(store.as(), "a"))[0]).toBe(GOOD);
  });

  it("lifts what works and sinks what is offered and never used", async () => {
    const store = new FakeStore();
    for (let account = 0; account < 12; account += 1) {
      for (let run = 0; run < 5; run += 1) {
        await recordFinishSignal(store.as(), `u${account}`, signal({ offered: [BAD, PLAIN, GOOD], used: run % 2 ? [GOOD, PLAIN] : [GOOD], result: run % 5 === 0 ? "none" : "win" }), NOW);
      }
    }
    // Seen by an account that has never finished a run: only the crowd speaks.
    const seen = await readImprovementNow(store.as(), "stranger");
    const ranked = order(seen, "aaaa", [{ id: BAD }, { id: PLAIN }, { id: GOOD }]);
    expect(ranked[0]).toBe(GOOD);
    expect(ranked[2]).toBe(BAD);
    expect(skillEvidence(GOOD, "feature", seen).multiplier).toBeGreaterThan(1.1);
    expect(skillEvidence(BAD, "feature", seen).multiplier).toBeLessThan(0.7);
    // Counted per kind of work: nothing is known about it elsewhere.
    expect(skillEvidence(BAD, "docs", seen).multiplier).toBe(1);
  });

  it("sinks a skill that is used and keeps losing", async () => {
    const store = new FakeStore();
    for (let account = 0; account < 8; account += 1) {
      for (let run = 0; run < 4; run += 1) {
        await recordFinishSignal(store.as(), `u${account}`, signal({ offered: [BAD], used: [BAD], result: "loss", outcome: "failed" }), NOW);
        await recordFinishSignal(store.as(), `u${account}`, signal({ offered: [PLAIN], used: [PLAIN] }), NOW);
      }
    }
    expect(order(await readImprovementNow(store.as(), "x"), "aaaa", [{ id: BAD }, { id: PLAIN }])).toEqual([PLAIN, BAD]);
  });

  it("does not count silence as ignoring: skills_used left out says nothing", async () => {
    const store = new FakeStore();
    for (let n = 0; n < 40; n += 1) await recordFinishSignal(store.as(), `u${n}`, signal({ used: undefined, result: "win" }), NOW);
    const evidence = skillEvidence(GOOD, "feature", await readImprovementNow(store.as(), "x"));
    expect(evidence.crowd).toMatchObject({ offered: 40, used: 0, ignored: 0 });
    expect(evidence.multiplier).toBe(1);
  });

  it("one hostile account cannot sink a good skill, before or after others report", async () => {
    const store = new FakeStore();
    const attack = async () => {
      for (let n = 0; n < 300; n += 1) await recordFinishSignal(store.as(), "evil", signal(n % 2 ? { used: [] } : { result: "loss", outcome: "failed" }), NOW);
    };
    await attack();
    expect(skillEvidence(GOOD, "feature", await readImprovementNow(store.as(), "x")).multiplier).toBe(1);
    for (let account = 0; account < 6; account += 1) for (let run = 0; run < 6; run += 1) await recordFinishSignal(store.as(), `u${account}`, signal(), NOW);
    await attack();
    const seen = await readImprovementNow(store.as(), "x");
    expect(skillEvidence(GOOD, "feature", seen).crowd.offered).toBe(6 * 7);
    expect(skillEvidence(GOOD, "feature", seen).multiplier).toBeGreaterThan(1);
    expect(order(seen)[0]).toBe(GOOD);
    // Its own ranking is its own business.
    expect(skillEvidence(GOOD, "feature", await readImprovementNow(store.as(), "evil")).multiplier).toBeLessThan(0.9);
  });

  it("an account's own evidence beats the crowd's", async () => {
    const store = new FakeStore();
    for (let account = 0; account < 20; account += 1) for (let run = 0; run < 6; run += 1) await recordFinishSignal(store.as(), `u${account}`, signal({ offered: [BAD, PLAIN], used: [PLAIN] }), NOW);
    for (let run = 0; run < 12; run += 1) await recordFinishSignal(store.as(), "me", signal({ offered: [BAD, PLAIN], used: [BAD] }), NOW);
    const two = [{ id: PLAIN }, { id: BAD }];
    expect(order(await readImprovementNow(store.as(), "other"), "aaaa", two)).toEqual([PLAIN, BAD]);
    expect(order(await readImprovementNow(store.as(), "me"), "aaaa", two)).toEqual([BAD, PLAIN]);
  });

  it("gives a new skill a small, repeatable share of the third place", async () => {
    const store = new FakeStore();
    const three = [GOOD, BAD, PLAIN];
    for (let account = 0; account < 10; account += 1) for (let run = 0; run < 5; run += 1) await recordFinishSignal(store.as(), `u${account}`, signal({ offered: three, used: three }), NOW);
    const seen = await readImprovementNow(store.as(), "x");
    let explored = 0;
    for (let n = 0; n < 1000; n += 1) {
      const id = `r${n.toString(36)}x`;
      const ranked = order(seen, id);
      expect(ranked).toEqual(order(seen, id));
      expect(ranked.slice(0, 2)).toEqual([GOOD, BAD]);
      expect([...ranked].sort()).toEqual(SKILLS.map((item) => item.id).sort());
      if (ranked[2] === FRESH) explored += 1;
    }
    expect(explored).toBeGreaterThan(60);
    expect(explored).toBeLessThan(200);
  });

  it("never moves a pinned item and never loses or repeats one", async () => {
    const store = new FakeStore();
    for (let account = 0; account < 10; account += 1) await recordFinishSignal(store.as(), `u${account}`, signal({ offered: [GOOD, BAD], used: [BAD] }), NOW);
    const items = [{ id: "my.release", pinned: true }, { id: GOOD }, { id: BAD }, { id: PLAIN, pinned: true }];
    const ranked = rankOffers(items, { kind: "feature", improvement: await readImprovementNow(store.as(), "x"), runId: "q" });
    expect(ranked.map((item) => item.id)).toEqual(["my.release", BAD, GOOD, PLAIN]);
    expect(rankOffers([], { kind: "feature", improvement: emptyImprovement() })).toEqual([]);
  });

  it("orders search results by their score, with the kinds added up", async () => {
    const store = new FakeStore();
    for (let account = 0; account < 10; account += 1) for (const kind of ["feature", "bugfix"]) await recordFinishSignal(store.as(), `u${account}`, signal({ kind, offered: [GOOD, BAD], used: [BAD] }), NOW);
    const improvement = await readImprovementNow(store.as(), "x");
    expect(rankOffers([{ id: GOOD, fit: 5 }, { id: BAD, fit: 4.8 }], { improvement }).map((item) => item.id)).toEqual([BAD, GOOD]);
    // A far better match still leads: evidence is a nudge, not the answer.
    expect(rankOffers([{ id: GOOD, fit: 30 }, { id: BAD, fit: 4 }], { improvement }).map((item) => item.id)).toEqual([GOOD, BAD]);
  });

  it("simulated over weeks, the ranking finds the good skill and drops the bad one", async () => {
    const store = new FakeStore();
    // What each skill is really worth: how often an agent uses it, and how often that run holds up.
    const truth: Record<string, [number, number]> = { [BAD]: [0.05, 0.4], [PLAIN]: [0.4, 0.6], [GOOD]: [0.9, 0.95], [FRESH]: [0.8, 0.9] };
    const start = [BAD, PLAIN, GOOD, FRESH].map((id) => ({ id }));
    let seed = 7;
    const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const seenAt: Record<string, number> = { [BAD]: 0, [PLAIN]: 0, [GOOD]: 0, [FRESH]: 0 };
    for (let run = 0; run < 900; run += 1) {
      const user = `u${run % 45}`;
      const now = new Date(NOW.getTime() + run * 3600_000);
      const offered = order(await readImprovementNow(store.as(), user), `sim${run}`, start).slice(0, 3);
      const used = offered.filter((id) => next() < truth[id][0]);
      const won = used.length === 0 ? next() < 0.6 : next() < used.reduce((sum, id) => sum + truth[id][1], 0) / used.length;
      await recordFinishSignal(store.as(), user, signal({ offered, used, result: won ? "win" : "loss", outcome: won ? "done" : "failed" }), now);
      if (run >= 600) for (const id of offered) seenAt[id] += 1;
    }
    const final = order(await readImprovementNow(store.as(), "newcomer"), "aaaa", start);
    expect(final[0]).toBe(GOOD);
    expect(final[3]).toBe(BAD);
    // The skill that started fourth got its chance by exploration and is now offered nearly always.
    expect(seenAt[FRESH]).toBeGreaterThan(240);
    expect(seenAt[BAD]).toBeLessThan(90);
  });
});

describe("counting", () => {
  it("counts a partial run once and adds only the win when it is finished later", async () => {
    const store = new FakeStore();
    await recordFinishSignal(store.as(), "a", signal({ outcome: "partial", result: "none", offered: [GOOD, BAD] }), NOW);
    await recordFinishSignal(store.as(), "a", signal({ offered: [GOOD, BAD], used: [GOOD], earlier: { used: [GOOD], finished_at: NOW.toISOString() } }), NOW);
    const seen = await readImprovementNow(store.as(), "a");
    expect(skillEvidence(GOOD, "feature", seen).own).toEqual({ offered: 1, used: 1, ignored: 0, won: 1, lost: 0 });
    expect(skillEvidence(BAD, "feature", seen).own).toEqual({ offered: 1, used: 0, ignored: 1, won: 0, lost: 0 });
    const [week] = (await weeklyReport(store.as(), new Date("2026-12-22T00:00:00Z"))).weeks;
    expect(week.kinds.feature).toEqual({ runs: 1, done: 1, proven: 1, accounts: 1 });
  });

  it("leaves dropped runs, unknown skills and unknown kinds out", async () => {
    const store = new FakeStore();
    await recordFinishSignal(store.as(), "a", signal({ outcome: "abandoned", result: "none" }), NOW);
    await recordFinishSignal(store.as(), "a", signal({ kind: "__proto__" }), NOW);
    await recordFinishSignal(store.as(), "a", signal({ offered: ["__proto__", "secret plan for acme", "my.own"], used: ["constructor"] }), NOW);
    const saved = [...store.data.values()].join("\n");
    expect(saved).not.toMatch(/acme|proto|constructor|my\.own/);
  });

  it("the owner's runs teach the owner and stay out of the shared tables", async () => {
    const store = new FakeStore();
    await recordFinishSignal(store.as(), "owner", signal({ internal: true, gap: ["crypto"] }), NOW);
    expect([...store.data.keys()]).toEqual(["learn:improve:v1:u:owner"]);
  });

  it("keeps no account id, request or problem text in the shared tables", async () => {
    const store = new FakeStore();
    await recordFinishSignal(store.as(), "user-1234", signal({ gap: gapDomains("build a crypto wallet for Acme Corp"), problems: [{ what: "Acme token leaked in the log", fix: "Mask it" }], shared: ["abc123abc123"] }), NOW);
    for (const [key, value] of store.data) {
      if (key.includes(":u:")) continue;
      expect(value).not.toMatch(/user-1234|acme|token leaked|mask/i);
    }
  });

  it("deletes the account's own table and leaves the shared counts", async () => {
    const store = new FakeStore();
    await recordFinishSignal(store.as(), "a", signal(), NOW);
    expect(await clearAccountImprovement(store.as(), "a")).toBe(1);
    const after = await readImprovementNow(store.as(), "a");
    expect(after.own.offers).toEqual({});
    expect(skillEvidence(GOOD, "feature", after).crowd.offered).toBe(1);
  });

  it("caps hostile input and stays quick", async () => {
    const store = new FakeStore();
    const many = Array.from({ length: 100_000 }, (_, n) => `x${n}`);
    const began = performance.now();
    await recordFinishSignal(store.as(), "a", signal({ offered: [GOOD, ...many], used: many, shared: many, gap: many as never }), NOW);
    gapDomains("a ".repeat(500_000));
    rankOffers(many.map((id) => ({ id })), { kind: "feature", improvement: emptyImprovement(), runId: "z" });
    expect(performance.now() - began).toBeLessThan(1500);
    expect([...store.data.values()].join("").length).toBeLessThan(2000);
  });

  it("reads a damaged table as empty numbers, not a crash", async () => {
    const store = new FakeStore();
    for (const junk of [1, "x", [], { offers: 3 }, { offers: { feature: { [GOOD]: "x" } }, lessons: [] }, { offers: { feature: { [GOOD]: [1e999, -4, null] } } }]) {
      store.data.set("learn:improve:v1", JSON.stringify(junk));
      store.data.set("learn:improve:v1:u:a", JSON.stringify(junk));
      expect(order(await readImprovementNow(store.as(), "a"))).toEqual(SKILLS.map((item) => item.id));
      await recordFinishSignal(store.as(), "a", signal(), NOW);
    }
  });
});

describe("store trouble and many writers", () => {
  it("never throws, and a failed read is never written back as an empty table", async () => {
    const store = new FakeStore();
    await recordFinishSignal(store.as(), "a", signal(), NOW);
    const before = new Map(store.data);
    store.failing = true;
    await expect(recordFinishSignal(store.as(), "a", signal(), NOW)).resolves.toBe(false);
    await expect(readImprovement(store.as(), "a")).resolves.toBeDefined();
    expect(store.data).toEqual(before);
  });

  it("start waits for one read only: the shared table is served from memory", async () => {
    const store = new FakeStore();
    const never = new Promise<never>(() => undefined);
    const real = store.cacheGet.bind(store);
    store.cacheGet = (key: string) => (key === "learn:improve:v1" ? never : real(key));
    await expect(readImprovement(store.as(), "a")).resolves.toBeDefined();
    expect(store.reads).toEqual(["learn:improve:v1:u:a"]);
  });

  it("uses the shared table on the next start, and does not read it again while fresh", async () => {
    const store = new FakeStore();
    for (let account = 0; account < 5; account += 1) await recordFinishSignal(store.as(), `u${account}`, signal(), NOW);
    store.reads.length = 0;
    const seen = await readImprovement(store.as(), "x");
    expect(skillEvidence(GOOD, "feature", seen).crowd.accounts).toBe(5);
    expect(store.reads).toEqual(["learn:improve:v1:u:x"]);
  });

  it("loses nothing when many accounts finish at once in one process, and writes in batches", async () => {
    const store = new FakeStore();
    store.delay = 2;
    let writes = 0;
    const set = store.cacheSet.bind(store);
    store.cacheSet = (input) => {
      if (input.key === "learn:improve:v1") writes += 1;
      return set(input);
    };
    await Promise.all(Array.from({ length: 150 }, (_, n) => recordFinishSignal(store.as(), `u${n}`, signal(), NOW)));
    store.delay = 0;
    expect(skillEvidence(GOOD, "feature", await readImprovementNow(store.as(), "x")).crowd).toMatchObject({ offered: 150, won: 150, accounts: 150 });
    expect(writes).toBeLessThan(20);
  });

  it("two processes can lose reports, never invent them, and never lose an account's own", async () => {
    const store = new FakeStore();
    store.delay = 1;
    vi.resetModules();
    const other = await import("../src/lib/agent/improve");
    await Promise.all(Array.from({ length: 60 }, (_, n) => (n % 2 ? other : { recordFinishSignal }).recordFinishSignal(store.as(), `u${n}`, signal(), NOW)));
    store.delay = 0;
    const crowd = skillEvidence(GOOD, "feature", await readImprovementNow(store.as(), "x")).crowd;
    expect(crowd.offered).toBeGreaterThan(0);
    expect(crowd.offered).toBeLessThanOrEqual(60);
    expect(crowd.accounts).toBe(crowd.offered);
    for (let n = 0; n < 60; n += 1) expect(skillEvidence(GOOD, "feature", await readImprovementNow(store.as(), `u${n}`)).own.won).toBe(1);
  });
});

describe("shared lessons", () => {
  const WHAT = { what: "the Stripe webhook returns 400 on signature check", cause: "the body was parsed as JSON first", fix: "read the raw request body before verifying the signature" };
  const TEXT = `When ${WHAT.what}: ${WHAT.cause}. Fix: ${WHAT.fix}`;
  const seed = async () => {
    const store = new FakeStore();
    for (const id of ["a", "b"]) await contributeLesson(store.as(), id, { text: TEXT, kind: "bugfix", now: NOW });
    const lines = await sharedLessonsFor(store.as(), "c", "fix the stripe webhook signature bug", "bugfix");
    expect(lines).toHaveLength(1);
    return { store, lines, id: lessonId(lines[0]) };
  };

  it("has one id with or without the count at its end", () => {
    expect(lessonId(`${TEXT} (seen by 2 Tact users)`)).toBe(lessonId(TEXT));
    expect(lessonId(TEXT)).toMatch(/^[0-9a-f]{12}$/);
  });

  it("gains from a clean run, loses when the same problem comes back, and is dropped below the floor", async () => {
    const { store, lines, id } = await seed();
    const before = lessonWeight(emptyImprovement().crowd.lessons[id]);
    await recordFinishSignal(store.as(), "c", signal({ kind: "bugfix", shared: [id] }), NOW);
    expect(lessonWeight((await readImprovementNow(store.as(), "x")).crowd.lessons[id])).toBeGreaterThan(before);

    for (const account of ["d", "e", "f", "g", "h"]) {
      await recordFinishSignal(store.as(), account, signal({ kind: "bugfix", outcome: "failed", result: "loss", shared: [id], problems: [WHAT] }), NOW);
    }
    const seen = await readImprovementNow(store.as(), "x");
    expect(seen.crowd.lessons[id]).toMatchObject({ clean: 1, hit: 5 });
    expect(lessonWeight(seen.crowd.lessons[id])).toBeLessThan(IMPROVE_LIMITS.lessonFloor);
    expect(pickSharedLessons(lines, seen)).toEqual({ lines: [], ids: [] });
  });

  it("an unrelated problem is not held against the lesson, and an unproven run says nothing", async () => {
    const { store, id } = await seed();
    await recordFinishSignal(store.as(), "c", signal({ kind: "bugfix", shared: [id], problems: [{ what: "the footer overlaps on small phones", fix: "wrap it" }] }), NOW);
    await recordFinishSignal(store.as(), "d", signal({ kind: "bugfix", shared: [id], result: "none" }), NOW);
    expect((await readImprovementNow(store.as(), "x")).crowd.lessons[id]).toMatchObject({ clean: 1, hit: 0, accounts: 1 });
  });

  it("one account cannot drop a lesson for others, but stops seeing what fails it", async () => {
    const { store, lines, id } = await seed();
    for (let n = 0; n < 50; n += 1) await recordFinishSignal(store.as(), "evil", signal({ outcome: "failed", result: "loss", shared: [id], problems: [WHAT] }), NOW);
    expect(pickSharedLessons(lines, await readImprovementNow(store.as(), "x")).ids).toEqual([id]);
    expect(pickSharedLessons(lines, await readImprovementNow(store.as(), "evil")).ids).toEqual([]);
  });

  it("puts the lesson that holds up first and keeps to the limit", () => {
    const seen = emptyImprovement();
    const lines = ["one", "two", "three", "four"].map((word) => `When ${word} breaks. Fix: mend ${word}`);
    seen.crowd.lessons[lessonId(lines[3])] = { clean: 20, hit: 0, accounts: 9 };
    expect(pickSharedLessons(lines, seen).lines).toEqual([lines[3], lines[0], lines[1]]);
  });
});

describe("gaps", () => {
  it("has about 60 fixed names and answers only with them", () => {
    expect(GAP_DOMAINS.length).toBeGreaterThanOrEqual(55);
    expect(GAP_DOMAINS.length).toBeLessThanOrEqual(66);
    expect(new Set(GAP_DOMAINS).size).toBe(GAP_DOMAINS.length);
    for (const text of ["", "zzz qqq", "constructor __proto__", "ünïcode 你好"]) expect(gapDomains(text)).toEqual(["other"]);
  });

  it.each([
    ["generate an image prompt for a poster", "image-generation"],
    ["make a platformer game in unity", "game-development"],
    ["help me pick a tax deduction", "taxes"],
    ["write a cover letter and resume", "resumes"],
    ["translate the app to Spanish", "translation"],
    ["plan a trip to Japan with flights", "travel"],
    ["set up a docker container", "containers"],
    ["find the best price for headphones", "shopping"],
  ])("%s", (text, domain) => {
    expect(gapDomains(text)).toContain(domain);
    expect(gapDomains(text).length).toBeLessThanOrEqual(2);
  });

  it("counts a gap by kind and domain, at most a few times per account a week", async () => {
    const store = new FakeStore();
    for (let n = 0; n < 30; n += 1) await recordFinishSignal(store.as(), "a", signal({ offered: [], gap: ["travel"] }), NOW);
    await recordFinishSignal(store.as(), "b", signal({ offered: [], gap: ["travel", "made up" as never] }), NOW);
    const saved = JSON.parse(store.data.get(`learn:improve:v1:week:${weekOf(NOW)}`)!) as { gaps: unknown };
    expect(saved.gaps).toEqual({ feature: { travel: [IMPROVE_LIMITS.gapsPerAccountWeek + 1, 2] } });
  });
});

describe("weekly review", () => {
  const week = (start: string, fields: Partial<WeekTable> = {}): WeekTable => ({ week: start, accounts: 20, said: 80, silent: 20, kinds: { feature: { runs: 100, done: 80, proven: 70, accounts: 20 } }, offers: {}, lessons: {}, gaps: {}, ...fields });
  const LATER = new Date("2026-12-23T00:00:00.000Z");
  const LAST = "2026-12-14";
  const BEFORE = "2026-12-07";
  const crowd = () => emptyImprovement().crowd;

  it("starts weeks on Monday, UTC", () => {
    expect(weekOf(new Date("2026-12-20T23:59:59Z"))).toBe(LAST);
    expect(weekOf(new Date("2026-12-21T00:00:00Z"))).toBe("2026-12-21");
  });

  it("says when there is not enough data", () => {
    expect(weeklyReview({ weeks: [], crowd: crowd(), now: LATER })).toMatchObject({ status: "not_enough_data", findings: [] });
    const thin = weeklyReview({ weeks: [week(LAST, { kinds: { feature: { runs: 3, done: 1, proven: 0, accounts: 2 } } })], crowd: crowd(), now: LATER });
    expect(thin.status).toBe("not_enough_data");
    expect(thin.say).toMatch(/not enough data/i);
    // The week that is still running is not judged.
    expect(weeklyReview({ weeks: [week("2026-12-21")], crowd: crowd(), now: LATER }).status).toBe("not_enough_data");
  });

  it("finds each kind of problem, with counts and the change to make", () => {
    const table = crowd();
    table.offers.feature = {
      [GOOD]: { offered: 200, used: 150, ignored: 50, won: 140, lost: 10, accounts: 30 },
      [BAD]: { offered: 60, used: 40, ignored: 20, won: 8, lost: 32, accounts: 12 },
      [PLAIN]: { offered: 50, used: 0, ignored: 50, won: 0, lost: 0, accounts: 14 },
      [FRESH]: { offered: 6, used: 0, ignored: 6, won: 0, lost: 0, accounts: 3 },
    };
    table.lessons.aaaaaaaaaaaa = { clean: 15, hit: 0, accounts: 9 };
    table.lessons.bbbbbbbbbbbb = { clean: 0, hit: 9, accounts: 4 };
    const review = weeklyReview({
      now: LATER,
      crowd: table,
      lessonTexts: { aaaaaaaaaaaa: "When x breaks. Fix: y" },
      weeks: [
        week(BEFORE, { gaps: { build: { "game-development": { count: 4, accounts: 3 } } } }),
        week(LAST, { kinds: { feature: { runs: 100, done: 55, proven: 50, accounts: 20 } }, gaps: { build: { "game-development": { count: 14, accounts: 9 } } } }),
      ],
    });
    expect(review.status).toBe("ready");
    const by = (type: string) => review.findings.filter((finding) => finding.type === type);
    expect(by("rewrite").map((finding) => finding.subject)).toEqual([BAD]);
    expect(by("retire").map((finding) => finding.subject)).toEqual([PLAIN]);
    expect(by("gap")[0]).toMatchObject({ subject: "game-development", now: 14, before: 4 });
    expect(by("lesson_check")[0].evidence).toContain("When x breaks");
    expect(by("falling")[0]).toMatchObject({ kind: "feature", now: 55, before: 80 });
    expect(review.findings[0].type).toBe("falling");
    for (const finding of review.findings) {
      expect(finding.evidence).toMatch(/\d/);
      expect(finding.change.length).toBeGreaterThan(20);
      expect(`${finding.evidence}${finding.change}`).not.toMatch(/[\u2013\u2014]/);
    }
    expect(review.already.sunk.map((entry) => entry.id)).toEqual(expect.arrayContaining([BAD, PLAIN]));
    expect(review.already.lifted.map((entry) => entry.id)).toContain(GOOD);
    expect(review.already.lessons_hidden).toBe(1);
  });

  it("lists at most ten and says how many were left out", () => {
    const gaps = Object.fromEntries(GAP_DOMAINS.slice(0, 40).map((domain, n) => [domain, { count: 50 - n, accounts: 9 }]));
    const review = weeklyReview({ weeks: [week(LAST, { gaps: { build: gaps } })], crowd: crowd(), now: LATER });
    expect(review.findings.length).toBeLessThanOrEqual(IMPROVE_LIMITS.findings);
    expect(review.left_out).toBe(40 - review.findings.length);
    expect(review.findings[0].before).toBeNull();
  });

  it("does not call a small wobble a fall", () => {
    const review = weeklyReview({ now: LATER, crowd: crowd(), weeks: [week(BEFORE), week(LAST, { kinds: { feature: { runs: 100, done: 76, proven: 70, accounts: 20 } } })] });
    expect(review.findings).toEqual([]);
    expect(review.say).toMatch(/nothing/i);
  });

  it("keeps twelve finished weeks and reads the right ones", async () => {
    const store = new FakeStore();
    for (let n = 0; n < 15; n += 1) await recordFinishSignal(store.as(), "a", signal(), new Date(LATER.getTime() - n * 7 * 86_400_000));
    const report = await weeklyReport(store.as(), LATER);
    expect(report.weeks).toHaveLength(12);
    expect(report.weeks[0].week).toBe(LAST);
  });

  it("wilson gives a wide range for few reports and a narrow one for many", () => {
    expect(wilson(0, 0)).toEqual({ low: 0, high: 1 });
    expect(wilson(3, 3).low).toBeLessThan(0.6);
    expect(wilson(300, 300).low).toBeGreaterThan(0.98);
  });
});

describe("admin panel", () => {
  const html = (report: Parameters<typeof AdminImprove>[0]["report"]) => renderToStaticMarkup(createElement(AdminImprove, { report }));

  it("shows the unavailable, the thin and the full state", async () => {
    expect(html(null)).toContain("unavailable");
    const store = new FakeStore();
    expect(html(await weeklyReport(store.as(), NOW))).toMatch(/not enough data/i);
    for (let n = 0; n < 30; n += 1) await recordFinishSignal(store.as(), `u${n}`, signal({ offered: [GOOD, BAD], gap: ["travel"] }), NOW);
    const full = html(await weeklyReport(store.as(), new Date("2026-12-22T00:00:00Z")));
    expect(full).toContain("Write a skill for travel");
    expect(full).toContain(BAD);
    expect(full).not.toMatch(/[\u2013\u2014]/);
  });

  it("escapes lesson text", () => {
    const table = emptyImprovement().crowd;
    table.lessons.aaaaaaaaaaaa = { clean: 15, hit: 0, accounts: 9 };
    const review = weeklyReview({ now: new Date("2026-12-22T00:00:00Z"), crowd: table, lessonTexts: { aaaaaaaaaaaa: "<script>x</script>" }, weeks: [{ week: "2026-12-14", accounts: 9, said: 30, silent: 0, kinds: { feature: { runs: 30, done: 30, proven: 30, accounts: 9 } }, offers: {}, lessons: {}, gaps: {} }] });
    expect(html({ review, weeks: [] })).not.toContain("<script>");
  });
});

describe("attacks found in review", () => {
  it("deletes an account's own table even when it cannot be read first", async () => {
    const store = new FakeStore();
    await recordFinishSignal(store.as(), "a", signal(), NOW);
    store.cacheGet = async () => { throw new Error("read down"); };
    await expect(clearAccountImprovement(store.as(), "a")).resolves.toBe(0);
    expect(store.data.get("learn:improve:v1:u:a")).toBe("{}");
  });

  it("asks again when a background read never came back", async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    try {
      const store = new FakeStore();
      const real = store.cacheGet.bind(store);
      let asked = 0;
      store.cacheGet = (key: string) => (key === "learn:improve:v1" && (asked += 1) === 1 ? new Promise<never>(() => undefined) : real(key));
      await readImprovement(store.as(), "a");
      await readImprovement(store.as(), "a");
      expect(asked).toBe(1);
      vi.setSystemTime(NOW.getTime() + 120_000);
      await readImprovement(store.as(), "a");
      expect(asked).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("two accounts cannot make a kind of work look like it is falling", () => {
    const week = (start: string, done: number): WeekTable => ({ week: start, accounts: 2, said: 0, silent: 0, kinds: { feature: { runs: 20, done, proven: 0, accounts: 2 } }, offers: {}, lessons: {}, gaps: {} });
    const review = weeklyReview({ weeks: [week("2026-12-07", 20), week("2026-12-14", 0)], crowd: emptyImprovement().crowd, now: new Date("2026-12-23T00:00:00Z") });
    expect(review.findings).toEqual([]);
  });
});
