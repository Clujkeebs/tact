import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { syncSetup } from "../src/lib/agent/inventory";
import { MEMORY_LIMITS, memoryFullNote, readMemories, type Memory } from "../src/lib/agent/memory";
import { saveSkill } from "../src/lib/agent/user-skills";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { limitUpgradeNote, PLAN_ORDER, PLANS, planLimits, upgradeMessage } from "../src/lib/plans";
import { checkRateLimit, resetRateLimits } from "../src/lib/ratelimit";
import { LocalStore } from "../src/lib/store/local";
import type { Store } from "../src/lib/store/types";
import type { Plan } from "../src/lib/types";
import { buildUpgradeBlock, currentPeriod, nextPeriodStart, usageNotice } from "../src/lib/usage";

/**
 * The money path: every message an account can meet at a plan limit, read the
 * way a user's agent reads it, over MCP. Below the top plan each one names the
 * next plan, its price and the link that opens checkout for it. On the top
 * plan each one says to contact support. And every number and date in them is
 * checked against the plan table and the store.
 */

const NOW = new Date("2026-12-10T00:00:00.000Z");
const PERIOD = "2026-12";
const APP = "https://tact.dev";
const dirs: string[] = [];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a tool reply is whatever JSON the tool returned
type Reply = any;

async function freshStore(): Promise<LocalStore> {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-limit-messages-"));
  dirs.push(dir);
  return new LocalStore(dir);
}

async function connect(store: Store, userId: string, plan: Plan, extra: { admin?: boolean; lean?: boolean } = {}) {
  const server = createTactMcpServer({ store, userId, apiKeyId: null, plan, appUrl: APP, now: NOW, ...extra });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "tact-limit-messages", version: "1.0.0" });
  await client.connect(clientTransport);
  return {
    async call(name: string, args: Record<string, unknown> = {}): Promise<{ isError: boolean; text: string; body: Reply }> {
      const result = await client.callTool({ name, arguments: args });
      const text = (result.content as { type: string; text?: string }[]).find((block) => block.type === "text")?.text ?? "";
      return { isError: result.isError === true, text, body: text.startsWith("{") ? JSON.parse(text) : {} };
    },
    async close() {
      await client.close();
      await server.close();
    },
  };
}

async function newUser(store: LocalStore): Promise<string> {
  return (await store.upsertUser({ email: `limits-${Math.random()}@example.com` })).id;
}

/** The same store, reporting `used` calls this month. The plan's real limit is reached without writing thousands of rows. */
function withUsage(store: LocalStore, used: number): Store {
  return new Proxy(store, {
    get(target, property) {
      if (property === "countBillableUsage") return async () => used;
      if (property === "reserveUsage") {
        return async (input: Parameters<Store["reserveUsage"]>[0], limit: number) =>
          used >= limit ? { id: null, allowed: false, used } : target.reserveUsage(input, limit);
      }
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  }) as Store;
}

async function useCalls(store: LocalStore, userId: string, count: number) {
  for (let index = 0; index < count; index += 1) {
    await store.recordUsage({
      user_id: userId,
      api_key_id: null,
      tool: "pick_fonts",
      tokens_in: 0,
      tokens_out: 0,
      latency_ms: 1,
      cached: false,
      billable: true,
      period_month: PERIOD,
      created_at: NOW.toISOString(),
    });
  }
}

/** Fill the account's memory to `count` entries the user stated, which nothing drops to make room. */
async function fillMemory(store: LocalStore, userId: string, count: number) {
  const memories: Memory[] = Array.from({ length: count }, (_, index) => ({
    id: `m${index}`,
    kind: "rule",
    text: `Standing rule ${index} for project ${index * 7919}`,
    scope: "global",
    source: "user",
    created_at: NOW.toISOString(),
  }));
  await store.cacheSet({ key: `mem:v1:${userId}`, tool: "memory", output: memories, ttlSeconds: 3600 });
  expect(await readMemories(store, userId)).toHaveLength(count);
}

const skill = (index: number) => ({
  title: `Checklist number ${index} for the API`,
  when: `Before release number ${index}`,
  steps: [`Run suite number ${index}`],
  check: "CI is green",
});

const PAID: Exclude<Plan, "builder">[] = ["free", "pro"];
const nextOf = (plan: Plan) => PLANS[PLAN_ORDER[PLAN_ORDER.indexOf(plan) + 1]];
const thousands = (value: number) => value.toLocaleString("en-US");

/** The next plan by name, its price, and the link that opens checkout for it, in one message. */
function expectPriceAndLink(message: string, plan: Plan, label: string) {
  const next = nextOf(plan);
  // "Pro ($7 a month)" or "Pro ($7 a month, 2,000 calls)": the name and the price, together.
  expect(message, label).toContain(`${next.name} ($${next.priceMonthly} a month`);
  expect(message, label).toContain(`${APP}/pricing?buy=${next.id}`);
  // One link, and it is the checkout link: no bare pricing page, no doubled slash.
  expect(message.match(/https:\/\/\S+/g), label).toEqual([`${APP}/pricing?buy=${next.id}`]);
}

/** The top plan has nothing above it: the message says who to ask, links to them, and sells nothing. */
function expectContactSupport(message: string, label: string) {
  expect(message, label).toContain("Builder is the highest self-serve plan");
  expect(message, label).toMatch(/contact support/i);
  expect(message, label).not.toContain("pricing");
  expect(message, label).not.toContain("Upgrade");
  expect(message, label).not.toMatch(/\$\d/);
  // One link, the contact page, with nothing glued to its end.
  expect(message.match(/https:\/\/\S+/g), label).toEqual([`${APP}/contact`]);
}

beforeAll(() => {
  process.env.AUTH_SECRET = "limit-messages-secret-0123456789";
  process.env.API_KEY_PEPPER = "limit-messages-pepper-0123456789";
  delete process.env.ANTHROPIC_API_KEY;
});

beforeEach(() => {
  resetRateLimits();
});

afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })));
});

describe("the monthly call limit", () => {
  it("names the next plan, its price, its calls and the checkout link, with the true count and reset date", async () => {
    for (const plan of PAID) {
      const store = await freshStore();
      const userId = await newUser(store);
      const limit = planLimits(plan).callsPerMonth;
      const mine = await connect(withUsage(store, limit), userId, plan);
      try {
        const refused = await mine.call("pick_colors", { scheme: "dark", count: 1 });
        const next = nextOf(plan);
        expect(refused.isError).toBe(true);
        expect(refused.body.error).toMatchObject({ code: "usage_limit_exceeded", used: limit, limit, plan, period: PERIOD, resets_at: "2027-01-01T00:00:00.000Z" });
        expect(refused.body.error.message).toBe(
          `Monthly quota reached: ${thousands(limit)}/${thousands(limit)} on the ${PLANS[plan].name} plan (resets 2027-01-01). ` +
            `Tell your user they can upgrade to ${next.name} ($${next.priceMonthly} a month, ${thousands(next.callsPerMonth)} calls) or wait for next month. Upgrade: ${APP}/pricing?buy=${next.id}`,
        );
        expectPriceAndLink(refused.body.error.message, plan, `monthly ${plan}`);
        expect(refused.body.error.upgrade).toMatchObject({ url: `${APP}/pricing?buy=${next.id}`, recommended_plan: next.id, message: refused.body.error.message });

        // start does not fail at the limit. It says the same words and keeps working on the rules.
        const limited = await mine.call("start", { request: "fix the stripe webhook bug in checkout" });
        expect(limited.isError).toBe(false);
        expect(limited.body.status).toBe("limited");
        expect(limited.body.upgrade.message).toBe(refused.body.error.message);
        expect(limited.body.next).toContain(refused.body.error.message);
      } finally {
        await mine.close();
      }
    }
  });

  it("tells a Builder account to contact support, and offers no plan to buy", async () => {
    const store = await freshStore();
    const userId = await newUser(store);
    const limit = planLimits("builder").callsPerMonth;
    const mine = await connect(withUsage(store, limit), userId, "builder");
    try {
      const refused = await mine.call("pick_colors", { scheme: "dark", count: 1 });
      expect(refused.body.error.code).toBe("usage_limit_exceeded");
      expect(refused.body.error.message).toBe(
        "Monthly quota reached: 10,000/10,000 on the Builder plan (resets 2027-01-01). Builder is the highest self-serve plan. " +
          `Tell your user they can wait for next month, or contact support for a higher limit: ${APP}/contact`,
      );
      expect(limit).toBe(10_000);
      expectContactSupport(refused.body.error.message, "monthly");
      expect(refused.body.error.upgrade).toMatchObject({ recommended_plan: null, plans: [] });
      expect(refused.body.error.upgrade.url).not.toContain("buy=");

      const limited = await mine.call("start", { request: "fix the stripe webhook bug in checkout" });
      expect(limited.body.status).toBe("limited");
      expectContactSupport(limited.body.upgrade.message, "limited start");
    } finally {
      await mine.close();
    }
  });

  it("resets on the first day of the next calendar month in UTC, across a year end and a leap day", () => {
    const cases: [string, string, string][] = [
      ["2026-12-31T23:59:59.999Z", "2026-12", "2027-01-01T00:00:00.000Z"],
      ["2027-01-01T00:00:00.000Z", "2027-01", "2027-02-01T00:00:00.000Z"],
      ["2028-02-29T12:00:00.000Z", "2028-02", "2028-03-01T00:00:00.000Z"],
      ["2026-01-31T23:00:00.000Z", "2026-01", "2026-02-01T00:00:00.000Z"],
    ];
    for (const [now, period, resets] of cases) {
      expect(currentPeriod(new Date(now)), now).toBe(period);
      expect(nextPeriodStart(period), now).toBe(resets);
      const block = buildUpgradeBlock({ plan: "free", used: 50, limit: 50, period, appUrl: APP });
      expect(block.resets_at).toBe(resets);
      expect(block.message).toContain(`(resets ${resets.slice(0, 10)})`);
    }
  });

  it("never tells a user to upgrade to the plan they are on", () => {
    for (const plan of PLAN_ORDER) {
      const message = upgradeMessage({ current: plan, appUrl: APP, used: 1, limit: 1, resetsAt: "2027-01-01T00:00:00.000Z" });
      expect(message).not.toContain(`upgrade to ${PLANS[plan].name}`);
      expect(message).not.toContain(`buy=${plan}`);
    }
  });
});

describe("the notice at 80 percent", () => {
  it("is silent at 39 of 50 and speaks at 40, with the count the store holds", async () => {
    const store = await freshStore();
    const userId = await newUser(store);
    const mine = await connect(store, userId, "free");
    try {
      await useCalls(store, userId, 38);
      const before = await mine.call("start", { request: "fix the stripe webhook bug in checkout" });
      expect(await store.countBillableUsage(userId, PERIOD)).toBe(39);
      expect(before.body.usage).toMatchObject({ used: 39, limit: 50, remaining: 11 });
      expect(before.body.usage).not.toHaveProperty("notice");

      const at = await mine.call("start", { request: "add a dark mode toggle to the settings page" });
      expect(await store.countBillableUsage(userId, PERIOD)).toBe(40);
      expect(at.body.usage).toMatchObject({ used: 40, limit: 50, remaining: 10, notice: "40 of 50 calls used this month. Resets 2027-01-01." });

      // The last call of the month still runs, and says so.
      await useCalls(store, userId, 9);
      const last = await mine.call("start", { request: "rename the billing module" });
      expect(last.body.status).not.toBe("limited");
      expect(last.body.usage).toMatchObject({ used: 50, remaining: 0, notice: "50 of 50 calls used this month. Resets 2027-01-01." });
    } finally {
      await mine.close();
    }
  });

  it("starts at exactly four fifths of every plan's calls and never for an account without a cap", () => {
    const resets_at = "2027-01-01T00:00:00.000Z";
    for (const plan of PLAN_ORDER) {
      const limit = planLimits(plan).callsPerMonth;
      const first = Math.ceil(limit * 0.8);
      expect(first / limit).toBeCloseTo(0.8, 5);
      expect(usageNotice({ used: first - 1, limit, unlimited: false, resets_at }), plan).toBe("");
      expect(usageNotice({ used: first, limit, unlimited: false, resets_at }), plan).toBe(
        `${thousands(first)} of ${thousands(limit)} calls used this month. Resets 2027-01-01.`,
      );
      expect(usageNotice({ used: limit, limit, unlimited: true, resets_at }), plan).toBe("");
    }
    expect(usageNotice({ used: 0, limit: 0, unlimited: false, resets_at })).toBe("");
  });
});

describe("a start at the limit", () => {
  it("returns every rule, permission and known trap the user has, and counts nothing more", async () => {
    const store = await freshStore();
    const userId = await newUser(store);
    const mine = await connect(store, userId, "free");
    try {
      const rules = ["Never push to main without a review", "Always run the build before you say it is done", "Use pnpm, never npm"];
      for (const text of rules) await mine.call("remember", { kind: "rule", text });
      await mine.call("remember", { kind: "permission", text: "Ask before any database migration" });
      await mine.call("remember", { kind: "rule", text: "Only for the billing service: keep invoices immutable", scope: "billing" });
      await useCalls(store, userId, 50);

      for (let attempt = 0; attempt < 2; attempt += 1) {
        const limited = await mine.call("start", { request: "fix the stripe webhook bug in checkout" });
        expect(limited.isError).toBe(false);
        expect(limited.body.status).toBe("limited");
        expect(limited.body.know.rules).toEqual(expect.arrayContaining(rules));
        expect(limited.body.know.permissions).toEqual(["Ask before any database migration"]);
        // Another project's rule stays with that project.
        expect(limited.body.know.rules).not.toContain("Only for the billing service: keep invoices immutable");
        expect(limited.body.next).toContain("Follow the rules above");
        expectPriceAndLink(limited.body.upgrade.message, "free", "limited start");
        // The next step quotes the message, so the link still ends it.
        expect(limited.body.next.endsWith(`${APP}/pricing?buy=pro`)).toBe(true);
        expect(limited.body.upgrade.message).toContain("50/50");
      }
      const scoped = await mine.call("start", { request: "fix the invoice rounding bug", project: "billing" });
      expect(scoped.body.know.rules).toContain("Only for the billing service: keep invoices immutable");
      expect(await store.countBillableUsage(userId, PERIOD)).toBe(50);
    } finally {
      await mine.close();
    }
  });
});

describe("memory, saved skills and setups at the plan's number", () => {
  it("memory full: price and link below the top plan, with the true count", async () => {
    for (const plan of PAID) {
      const store = await freshStore();
      const userId = await newUser(store);
      const limit = MEMORY_LIMITS[plan];
      await fillMemory(store, userId, limit);
      const mine = await connect(store, userId, plan);
      try {
        const refused = await mine.call("remember", { kind: "rule", text: "One rule more than the plan keeps" });
        expect(refused.body).toMatchObject({ saved: false, count: limit, limit });
        expect(refused.body.next).toContain(`Memory is full (${thousands(limit)} on this plan).`);
        expect(refused.body.next).toContain(`keeps ${thousands(MEMORY_LIMITS[nextOf(plan).id])} memories`);
        expectPriceAndLink(refused.body.next, plan, `memory ${plan}`);
        expect(await readMemories(store, userId)).toHaveLength(limit);
      } finally {
        await mine.close();
      }
    }
  });

  it("memory full on Builder: make room, or contact support", async () => {
    const store = await freshStore();
    const userId = await newUser(store);
    await fillMemory(store, userId, MEMORY_LIMITS.builder);
    const mine = await connect(store, userId, "builder");
    try {
      const refused = await mine.call("remember", { kind: "rule", text: "One rule more than the plan keeps" });
      expect(refused.body).toMatchObject({ saved: false, count: 1000, limit: 1000 });
      expect(refused.body.next).toContain("Memory is full (1,000 on this plan).");
      expect(refused.body.next).toContain("forget the entries that no longer apply");
      expectContactSupport(refused.body.next, "memory builder");
      expect(refused.body.next).toContain(`${APP}/contact`);
    } finally {
      await mine.close();
    }
  });

  it("memory full without an address to link to still names the price, or support on the top plan", () => {
    expect(memoryFullNote("free", 25)).toBe(
      "Memory is full (25 on this plan). Call forget on entries that no longer apply, or upgrade. Tell the user: Pro ($7 a month) keeps 300 memories.",
    );
    expect(memoryFullNote("pro", 300)).toContain("Tell the user: Builder ($19 a month) keeps 1,000 memories.");
    expect(memoryFullNote("builder", 1000)).toContain("Builder is the highest self-serve plan. For a higher limit, contact support.");
    for (const plan of PLAN_ORDER) expect(memoryFullNote(plan, MEMORY_LIMITS[plan])).not.toContain("http");
  });

  it("saved skills full: price and link below the top plan, support on it", async () => {
    for (const plan of PLAN_ORDER) {
      const store = await freshStore();
      const userId = await newUser(store);
      const limit = planLimits(plan).agent.savedSkills;
      for (let index = 1; index <= limit; index += 1) await saveSkill(store, userId, plan, skill(index), { appUrl: APP, now: NOW });
      const mine = await connect(store, userId, plan);
      try {
        const refused = await mine.call("save_skill", skill(limit + 1));
        expect(refused.body).toMatchObject({ saved: false, count: limit, limit });
        expect(refused.body.next).toContain(`Not saved: this plan keeps ${limit} saved skills.`);
        if (plan === "builder") {
          expectContactSupport(refused.body.next, "skills builder");
          expect(refused.body.next).toContain(`${APP}/contact`);
        } else {
          expect(refused.body.next).toContain(`keeps ${nextOf(plan).agent.savedSkills} saved skills`);
          expectPriceAndLink(refused.body.next, plan, `skills ${plan}`);
        }
      } finally {
        await mine.close();
      }
    }
  }, 60_000);

  it("setups full: price and link below the top plan, support on it", async () => {
    for (const plan of PLAN_ORDER) {
      const store = await freshStore();
      const userId = await newUser(store);
      const limit = planLimits(plan).agent.setups;
      for (let index = 1; index <= limit; index += 1) {
        await syncSetup(store, userId, plan, { client: `client-${index}`, mcp_servers: [{ name: "Stripe" }] }, { appUrl: APP, now: NOW });
      }
      const mine = await connect(store, userId, plan);
      try {
        const refused = await mine.call("setup", { client: "one-more", mcp_servers: [{ name: "Stripe" }] });
        expect(refused.body.saved).toBe(false);
        expect(refused.body.clients).toHaveLength(limit);
        expect(refused.body.next).toContain(limit === 1 ? "this plan keeps 1 agent setup" : `this plan keeps ${limit} agent setups`);
        if (plan === "builder") {
          expectContactSupport(refused.body.note, "setups builder");
          expect(refused.body.note).toContain(`${APP}/contact`);
        } else {
          expect(refused.body.note).toContain(`keeps ${nextOf(plan).agent.setups} agent setups`);
          expectPriceAndLink(refused.body.note, plan, `setups ${plan}`);
        }
      } finally {
        await mine.close();
      }
    }
  });

  it("setup items over the Free plan's number: the rest is left out, with the count, the price and the link", async () => {
    const store = await freshStore();
    const userId = await newUser(store);
    const limit = planLimits("free").agent.setupItems;
    const mine = await connect(store, userId, "free");
    try {
      const skills = Array.from({ length: limit + 7 }, (_, index) => ({ name: `skill-${index + 1}` }));
      const saved = await mine.call("setup", { client: "claude-code", skills });
      expect(saved.body).toMatchObject({ saved: true, truncated: 7 });
      expect(saved.body.next).toContain(`7 items were left out: this plan keeps ${limit} per setup`);
      expect(saved.body.note).toContain(`keeps ${thousands(planLimits("pro").agent.setupItems)} items per setup`);
      expectPriceAndLink(saved.body.note, "free", "setup items");
    } finally {
      await mine.close();
    }
  });
});

describe("the research caps", () => {
  const CAPS = [
    { tool: "find_mcp_servers", kind: "mcpSearchesPerHour", label: "MCP searches", input: { query: "postgres" } },
    { tool: "check_sources", kind: "sourceChecksPerHour", label: "source checks", input: { sources: [{ url: "http://127.0.0.1/" }] } },
  ] as const;

  /** Use up the hour's allowance without a network call: the cap is checked before anything is fetched. */
  function exhaust(kind: string, userId: string, limit: number) {
    for (let index = 0; index < limit; index += 1) checkRateLimit(`${kind}:${userId}`, limit, 60 * 60_000);
  }

  it("names the plan's own number, how long to wait, and the next plan with its price and checkout link", async () => {
    for (const plan of PAID) {
      for (const cap of CAPS) {
        const store = await freshStore();
        const userId = await newUser(store);
        const limit = planLimits(plan).research[cap.kind];
        exhaust(cap.kind, userId, limit);
        const mine = await connect(store, userId, plan);
        try {
          const refused = await mine.call(cap.tool, cap.input);
          const label = `${cap.tool} ${plan}`;
          expect(refused.isError, label).toBe(true);
          expect(refused.body.error, label).toMatchObject({ code: "rate_limited", retryable: true });
          const message: string = refused.body.error.message;
          expect(message, label).toMatch(new RegExp(`^That's ${limit} ${cap.label} this hour; try again in (60|[1-5]?\\d) minutes?\\. Tell the user: `));
          expect(message, label).toContain(`allows ${nextOf(plan).research[cap.kind]} ${cap.label} an hour`);
          expectPriceAndLink(message, plan, label);
        } finally {
          await mine.close();
        }
      }
    }
  });

  it("tells a Builder account to contact support", async () => {
    for (const cap of CAPS) {
      const store = await freshStore();
      const userId = await newUser(store);
      const limit = planLimits("builder").research[cap.kind];
      exhaust(cap.kind, userId, limit);
      const mine = await connect(store, userId, "builder");
      try {
        const refused = await mine.call(cap.tool, cap.input);
        expect(refused.body.error.code).toBe("rate_limited");
        expect(refused.body.error.message).toContain(`That's ${limit} ${cap.label} this hour`);
        expectContactSupport(refused.body.error.message, cap.tool);
        expect(refused.body.error.message).toContain(`${APP}/contact`);
      } finally {
        await mine.close();
      }
    }
  });

  it("sells nothing to the owner's account, which is not on a plan limit here", async () => {
    const store = await freshStore();
    const userId = await newUser(store);
    exhaust("sourceChecksPerHour", userId, 1000);
    const mine = await connect(store, userId, "free", { admin: true });
    try {
      const refused = await mine.call("check_sources", { sources: [{ url: "http://127.0.0.1/" }] });
      expect(refused.body.error.message).toMatch(/^That's 1000 source checks this hour; try again in \d+ minutes?\.$/);
    } finally {
      await mine.close();
    }
  });

  it("says one minute, not one minutes", async () => {
    const store = await freshStore();
    const userId = await newUser(store);
    // A window that opened 59 minutes and 30 seconds ago has half a minute left.
    const opened = Date.now() - (59 * 60 + 30) * 1000;
    for (let index = 0; index < 10; index += 1) checkRateLimit(`sourceChecksPerHour:${userId}`, 10, 60 * 60_000, opened);
    const mine = await connect(store, userId, "free");
    try {
      const refused = await mine.call("check_sources", { sources: [{ url: "http://127.0.0.1/" }] });
      expect(refused.body.error.message).toContain("try again in 1 minute. ");
    } finally {
      await mine.close();
    }
  });
});

describe("the sentence every plan limit ends with", () => {
  it("reads the next plan's name and price from the plan table, and trims the address", () => {
    expect(limitUpgradeNote("free", "https://tact.dev///", "keeps more.")).toBe("Tell the user: Pro ($7 a month) keeps more. Upgrade: https://tact.dev/pricing?buy=pro");
    expect(limitUpgradeNote("pro", APP, (next) => `keeps ${next.agent.savedSkills} saved skills`)).toBe(
      "Tell the user: Builder ($19 a month) keeps 500 saved skills. Upgrade: https://tact.dev/pricing?buy=builder",
    );
    expect(limitUpgradeNote("builder", "https://tact.dev/", "keeps more")).toBe(
      "Tell the user: Builder is the highest self-serve plan. For a higher limit, contact support: https://tact.dev/contact",
    );
  });

  it("trims the address in the monthly message and its upgrade block too", () => {
    for (const plan of PLAN_ORDER) {
      const block = buildUpgradeBlock({ plan, used: 1, limit: 1, period: PERIOD, appUrl: `${APP}//` });
      expect(block.url, plan).not.toContain("//pricing");
      expect(block.message, plan).not.toMatch(/\/\/(pricing|contact)/);
      // Every message ends on its one link, so a client that auto-links does not sweep a full stop into it.
      expect(block.message, plan).toMatch(/ https:\/\/tact\.dev\/(pricing\?buy=(pro|builder)|contact)$/);
    }
  });
});
