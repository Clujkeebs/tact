import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { buildUtmUrl } from "../src/lib/ads/exports";
import * as marketingModule from "../src/lib/agent/marketing";
import {
  CAMPAIGN_STATUSES,
  CREATIVE_KINDS,
  CREATIVE_STATUSES,
  MARKETING_ACTIONS,
  MARKETING_CHANNELS,
  MARKETING_LIMITS,
  MARKETING_RULES,
  MARKETING_TOOL_DESCRIPTION,
  MARKETING_TOOL_NAME,
  MARKETING_TOOL_TITLE,
  MarketingInput,
  MarketingShape,
  clearMarketing,
  exportMarkdown,
  marketingBrief,
  marketingPlan,
  marketingProject,
  type MarketingNext,
  type MarketingResult,
} from "../src/lib/agent/marketing";
import { LocalStore } from "../src/lib/store/local";
import type { Store } from "../src/lib/store/types";

/**
 * The marketing engine: one plan per account that every connected assistant
 * reads, drafts against and reports to. These tests pin the storage and its
 * caps, the refusals, the approval rule, the arithmetic, the decisions, the
 * ranked next list, and the house style of every string
 * the module says.
 */

const NOW = new Date("2026-12-22T12:00:00.000Z");
const at = (days: number): Date => new Date(NOW.getTime() + days * 86_400_000);
const date = (days: number): string => at(days).toISOString().slice(0, 10);

const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);
const HYPE_WORDS = ["ultimate", "revolutionary", "game-changing", "seamless", "powerful", "effortless", "supercharge", "blazing", "unleash", "magic"];
const HYPE = new RegExp(`\\b(${HYPE_WORDS.join("|")})`, "i");

// ---------------------------------------------------------------------------
// A store that lives in memory. Like the local store it hands back the stored
// value itself, not a copy, so a module that changed what it read would show.
// ---------------------------------------------------------------------------

interface Entry {
  tool: string;
  output: unknown;
  expires: number;
  hits: number;
  created_at: string;
}

function memory() {
  const entries = new Map<string, Entry>();
  const sets: { key: string; tool: string; ttlSeconds: number }[] = [];
  const store = {
    async cacheGet(key: string) {
      const entry = entries.get(key);
      if (!entry || entry.expires <= Date.now()) return null;
      entry.hits += 1;
      return { output: entry.output, hits: entry.hits, created_at: entry.created_at };
    },
    async cacheSet(input: { key: string; tool: string; output: unknown; ttlSeconds: number }) {
      sets.push({ key: input.key, tool: input.tool, ttlSeconds: input.ttlSeconds });
      entries.set(input.key, {
        tool: input.tool,
        output: input.output,
        expires: Date.now() + input.ttlSeconds * 1000,
        hits: 0,
        created_at: new Date().toISOString(),
      });
    },
  };
  return { store: store as unknown as Store, entries, sets };
}

const keyOf = (userId: string): string => `marketing:v1:${userId}`;

/** A copy without the named fields. */
function without<T extends object, K extends keyof T>(value: T, ...keys: K[]): Omit<T, K> {
  const skip = new Set<PropertyKey>(keys);
  return Object.fromEntries(Object.entries(value).filter(([field]) => !skip.has(field))) as Omit<T, K>;
}

// Every sentence the engine wrote during this file, for the house style check at the end.
const said = new Set<string>();

function note(result: MarketingResult): MarketingResult {
  if (result.message) said.add(result.message);
  for (const line of result.next ?? []) {
    said.add(line.do);
    said.add(line.why);
  }
  for (const decision of result.decisions ?? []) said.add(decision.reason);
  // A hype finding quotes the word it found, so it is left out of the style check.
  for (const check of result.checks ?? []) if (check.check !== "hype") said.add(check.finding);
  for (const rule of result.rules) said.add(rule);
  return result;
}

type Run = (input: unknown, when?: Date) => Promise<MarketingResult>;

const BASE_PLAN = {
  product: "Acme Notes: field notes for site engineers",
  audience: ["Site engineers who file daily reports"],
  offer: "14 day free trial, then 30 USD a month",
  proof: ["Works offline on 2 platforms"],
  voice: ["Plain words"],
  goal: { metric: "paying accounts", target: 100, by: "2027-06-30" },
  price: 30,
  channels: [{ name: "x", purpose: "Short posts for engineers", cadence_per_week: 0, budget_daily: 50, budget_total: 2000 }],
  rules: ["Never name a competitor"],
  guardrails: { signup_cost: 20, paying_cost: 60, payback_months: 3 },
};

let accounts = 0;

async function account(plan: Record<string, unknown> | null = BASE_PLAN, when: Date = NOW) {
  const m = memory();
  const userId = `user-${++accounts}`;
  const run: Run = async (input, moment = NOW) => note(await marketingPlan(m.store, userId, input, moment));
  if (plan) await must(run({ action: "save", plan }, when));
  return { ...m, userId, run };
}

async function must(pending: Promise<MarketingResult>): Promise<MarketingResult> {
  const result = await pending;
  expect(result.status, result.message).toBe("ok");
  return result;
}

function expectOneSentence(text: string | undefined): void {
  expect(typeof text).toBe("string");
  const value = text ?? "";
  expect(value.endsWith("."), value).toBe(true);
  // A second sentence would show as a full stop, question mark or exclamation mark followed by a space.
  expect(/[.!?]\s/.test(value.slice(0, -1)), value).toBe(false);
}

async function refused(pending: Promise<MarketingResult>, pattern?: RegExp): Promise<MarketingResult> {
  const result = await pending;
  expect(result.status, JSON.stringify(result)).toBe("invalid");
  expectOneSentence(result.message);
  if (pattern) expect(result.message).toMatch(pattern);
  expect(result.rules).toEqual([...MARKETING_RULES]);
  return result;
}

const TEXT = "Field notes that sync when you are back online.";

/** A campaign with one creative that is approved and live, which makes the campaign live. */
async function live(run: Run, id: string, extra: Record<string, unknown> = {}, when: Date = NOW): Promise<void> {
  await must(run({ action: "campaign", campaign: { id, channel: "x", name: `Campaign ${id}`, ...extra } }, when));
  await must(run({ action: "creative", creative: { campaign: id, id: "c1", text: TEXT } }, when));
  await must(run({ action: "creative", creative: { campaign: id, id: "c1", status: "live", approved_text: TEXT } }, when));
}

const RANKS: [number, RegExp][] = [
  [1, /^Save the missing plan basics /],
  [2, /^Ask the user to approve \d+ drafts? in campaign /],
  [3, /^Give the user approved creatives? /],
  [4, /^Log results for campaign /],
  [5, /stops at its total budget or gets more/],
  [6, /^Ask the user to pause campaign |^Review campaign /],
  [7, / live on channel |^Draft \d+ more creatives? for campaign \S+ on channel |^Create a campaign on channel /],
  [8, /^Review the plan for project /],
  [9, / gets a higher daily budget/],
  [10, /^Create the first campaign /],
  [11, /^Draft a creative for campaign /],
];

const rank = (line: MarketingNext): number => RANKS.find(([, pattern]) => pattern.test(line.do))?.[0] ?? 0;
const ranks = (result: MarketingResult): number[] => (result.next ?? []).map(rank);
const ranked = (result: MarketingResult, wanted: number): MarketingNext[] => (result.next ?? []).filter((line) => rank(line) === wanted);

const dirs: string[] = [];
const fetchStub = vi.fn(() => {
  throw new Error("The marketing engine must not use the network.");
});

beforeAll(() => {
  vi.stubGlobal("fetch", fetchStub);
});

afterAll(() => {
  vi.unstubAllGlobals();
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------

describe("the tool contract", () => {
  it("exports exactly the names the server registers", () => {
    expect(Object.keys(marketingModule).sort()).toEqual(
      [
        "CAMPAIGN_STATUSES",
        "CREATIVE_KINDS",
        "CREATIVE_STATUSES",
        "MARKETING_ACTIONS",
        "MARKETING_CHANNELS",
        "MARKETING_LIMITS",
        "MARKETING_RULES",
        "MARKETING_TOOL_DESCRIPTION",
        "MARKETING_TOOL_NAME",
        "MARKETING_TOOL_TITLE",
        "MarketingInput",
        "MarketingShape",
        "clearMarketing",
        "exportMarkdown",
        "marketingBrief",
        "marketingPlan",
        "marketingProject",
      ].sort(),
    );
    expect(MARKETING_TOOL_NAME).toBe("marketing_plan");
    expect(MARKETING_TOOL_TITLE.length).toBeGreaterThan(10);
    expect(MARKETING_TOOL_TITLE.length).toBeLessThanOrEqual(60);
  });

  it("describes what it is for and when to call it in under 700 characters", () => {
    expect(MARKETING_TOOL_DESCRIPTION.length).toBeLessThan(700);
    expect(MARKETING_TOOL_DESCRIPTION).toMatch(/^Keep the one marketing plan every connected assistant follows/);
    expect(MARKETING_TOOL_DESCRIPTION).toContain("Call get before any marketing work");
    expect(MARKETING_TOOL_DESCRIPTION).toContain("Tact never posts or spends");
    expect(MARKETING_TOOL_DESCRIPTION).toContain("approved_text");
    for (const action of MARKETING_ACTIONS) expect(MARKETING_TOOL_DESCRIPTION).toContain(action);
  });

  it("takes one flat input with an action, a project and four optional parts", () => {
    expect(MARKETING_ACTIONS).toEqual(["get", "save", "campaign", "creative", "result", "next", "export", "clear"]);
    expect(CAMPAIGN_STATUSES).toEqual(["draft", "ready", "live", "paused", "done"]);
    expect(CREATIVE_KINDS).toEqual(["post", "ad", "email", "reply", "video_script"]);
    expect(CREATIVE_STATUSES).toEqual(["draft", "approved", "live", "paused", "rejected"]);
    expect(Object.keys(MarketingShape)).toEqual(["action", "project", "plan", "campaign", "creative", "result"]);
    expect(Object.keys(MarketingInput.shape)).toEqual(Object.keys(MarketingShape));

    const schema = z.toJSONSchema(MarketingInput, { io: "input" }) as {
      type: string;
      required?: string[];
      properties: Record<string, { description?: string; enum?: string[]; properties?: Record<string, unknown> }>;
    };
    expect(schema.type).toBe("object");
    expect(schema.required).toEqual(["action"]);
    expect(schema.properties.action.enum).toEqual([...MARKETING_ACTIONS]);
    for (const [name, property] of Object.entries(schema.properties)) expect(property.description, name).toBeTruthy();
    expect(Object.keys(schema.properties.plan.properties ?? {})).toEqual(
      expect.arrayContaining(["product", "audience", "offer", "proof", "voice", "goal", "price", "channels", "rules"]),
    );
    expect(Object.keys(schema.properties.campaign.properties ?? {})).toEqual(
      expect.arrayContaining(["id", "channel", "name", "objective", "audience", "landing_url", "utm", "budget_daily", "budget_total", "status", "starts", "ends"]),
    );
    expect(Object.keys(schema.properties.creative.properties ?? {})).toEqual(
      expect.arrayContaining(["campaign", "id", "kind", "text", "status", "note", "approved_text"]),
    );
    expect(Object.keys(schema.properties.result.properties ?? {})).toEqual(
      expect.arrayContaining(["campaign", "creative", "date", "spend", "impressions", "clicks", "signups", "paid", "revenue"]),
    );
    // Small enough to register as one tool without crowding the list.
    expect(JSON.stringify(schema).length).toBeLessThan(8000);
  });

  it("states every cap and every decision line in MARKETING_LIMITS", () => {
    expect(MARKETING_LIMITS).toMatchObject({
      projects: 8,
      campaigns: 24,
      creatives: 40,
      results: 120,
      next: 6,
      waiting: 5,
      results_stale_days: 3,
      budget_alert_share: 0.9,
      cadence_days: 7,
      plan_stale_days: 14,
      decide: {
        min_clicks: 40,
        payback_months: 3,
        paying_cost: 60,
        signups_per_paying: 3,
        pause_signup_cost_multiple: 2.5,
        pause_spend_multiple: 3,
        review_clicks_no_signup: 60,
        min_paying_to_scale: 2,
        scale_percent: 25,
      },
    });
    expect(MARKETING_LIMITS.document_bytes).toBeGreaterThan(100_000);
    expect(MARKETING_LIMITS.brief.line).toBeLessThan(300);
    for (const cap of Object.values(MARKETING_LIMITS.text)) expect(cap).toBeGreaterThan(0);
  });

  it("carries a limits table for the seven channels", () => {
    expect(MARKETING_CHANNELS.map((channel) => channel.name)).toEqual(["x", "reddit", "google_search", "linkedin", "email", "product_hunt", "hacker_news"]);
    const byName = Object.fromEntries(MARKETING_CHANNELS.map((channel) => [channel.name, channel]));
    expect(byName.x.post).toBe(280);
    expect(byName.reddit).toMatchObject({ post: 40_000, headline: 300 });
    expect(byName.google_search).toMatchObject({ post: 90, headline: 30 });
    expect(byName.linkedin).toMatchObject({ post: 3000, ad: 600 });
    expect(byName.email.post).toBeNull();
    expect(byName.product_hunt.headline).toBe(60);
    expect(byName.hacker_news).toMatchObject({ post: null, headline: 80 });
    for (const channel of MARKETING_CHANNELS) expect(channel.notes.length, channel.name).toBeGreaterThan(20);
  });

  it("always returns the standing rules", async () => {
    expect(MARKETING_RULES).toEqual([
      "Draft only: never post, send or spend without the user's approval of the exact text.",
      "Use the campaign link so signups are credited.",
      "Log results with action result.",
      "Use only facts in plan.proof and plan.offer: never invent numbers, quotes or results.",
    ]);
    const a = await account();
    const results = [
      await a.run({ action: "get" }),
      await a.run({ action: "next" }),
      await a.run({ action: "export" }),
      await a.run({ action: "save", plan: { price: 31 } }),
      await a.run({ action: "campaign", campaign: { channel: "email", name: "Welcome" } }),
      await a.run({ action: "nope" }),
      await a.run({ action: "clear", project: "main" }),
      await a.run({ action: "get" }),
    ];
    expect(results.map((result) => result.status)).toEqual(["ok", "ok", "ok", "ok", "ok", "invalid", "cleared", "empty"]);
    for (const result of results) expect(result.rules).toEqual([...MARKETING_RULES]);
  });
});

// ---------------------------------------------------------------------------

describe("storage", () => {
  it("reads an account with no plan as empty and writes nothing", async () => {
    const a = await account(null);
    const result = await a.run({ action: "get" });
    expect(result).toMatchObject({ status: "empty", project: "main", projects: [], waiting_on_user: [], waiting_more: 0 });
    expectOneSentence(result.message);
    expect(result.next).toHaveLength(1);
    expect(result.next?.[0]).toMatchObject({ who: "agent" });
    expect(result.next?.[0].do).toContain("action save");
    expect(a.sets).toHaveLength(0);
    expect(await marketingBrief(a.store, a.userId, undefined, NOW)).toBeNull();
    expect(await marketingProject(a.store, a.userId)).toBeNull();
  });

  it("keeps one document per account under marketing:v1 and gives the plan back as saved", async () => {
    const a = await account(null);
    const saved = await must(a.run({ action: "save", plan: BASE_PLAN }));
    expect(saved).toMatchObject({ project: "main", saved: { type: "plan", id: "main" } });
    expect(a.sets).toEqual([{ key: keyOf(a.userId), tool: "marketing", ttlSeconds: 60 * 60 * 24 * 365 }]);

    const read = await must(a.run({ action: "get" }));
    expect(read.plan).toEqual({ ...BASE_PLAN, updated: NOW.toISOString() });
    expect(read).toMatchObject({ campaigns: [], decisions: [], waiting_on_user: [], waiting_more: 0 });
    expect(read.numbers?.totals).toEqual({ spend: 0, impressions: 0, clicks: 0, signups: 0, paid: 0, revenue: 0 });

    // What is stored survives the JSON round trip every real store puts it through.
    const stored = a.entries.get(keyOf(a.userId))?.output;
    expect(JSON.parse(JSON.stringify(stored))).toStrictEqual(stored);
    expect(stored).toMatchObject({ v: 1, projects: [{ project: "main", plan: { product: BASE_PLAN.product } }] });
  });

  it("is durable in the local store across instances", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tact-marketing-"));
    dirs.push(dir);
    const first = new LocalStore(dir);
    await must(marketingPlan(first, "owner", { action: "save", plan: BASE_PLAN }, NOW));
    await must(marketingPlan(first, "owner", { action: "campaign", campaign: { channel: "x", name: "Spring launch" } }, NOW));
    await must(marketingPlan(first, "owner", { action: "creative", creative: { campaign: "spring-launch", text: TEXT } }, NOW));

    const second = new LocalStore(dir);
    const read = await must(marketingPlan(second, "owner", { action: "get", campaign: { id: "spring-launch" } }, NOW));
    expect(read.plan?.product).toBe(BASE_PLAN.product);
    expect(read.campaign?.creatives).toMatchObject([{ id: "post-1", kind: "post", status: "draft", text: TEXT }]);
    expect((await marketingPlan(second, "someone-else", { action: "get" }, NOW)).status).toBe("empty");
  });

  it("keeps accounts apart", async () => {
    const m = memory();
    await must(marketingPlan(m.store, "ana", { action: "save", plan: BASE_PLAN }, NOW));
    expect((await marketingPlan(m.store, "ben", { action: "get" }, NOW)).status).toBe("empty");
    await must(marketingPlan(m.store, "ben", { action: "save", plan: { product: "Another product for another person" } }, NOW));
    expect((await must(marketingPlan(m.store, "ana", { action: "get" }, NOW))).plan?.product).toBe(BASE_PLAN.product);
    expect([...m.entries.keys()].sort()).toEqual([keyOf("ana"), keyOf("ben")]);
  });

  it("lowercases the project name and makes it slug safe", async () => {
    const a = await account(null);
    const saved = await must(a.run({ action: "save", project: "  My Product! ", plan: { product: "One product" } }));
    expect(saved.project).toBe("my-product");
    expect((await must(a.run({ action: "get", project: "MY PRODUCT" }))).project).toBe("my-product");
    const cap = MARKETING_LIMITS.text.id;
    await refused(a.run({ action: "save", project: "p".repeat(cap + 1), plan: { product: "Long name" } }), /project is 49 characters, so send at most 48/);
    expect((await must(a.run({ action: "save", project: "p".repeat(cap), plan: { product: "Long name" } }))).project).toBe("p".repeat(cap));
  });

  it("defaults to main, or to the account's only plan when it reads", async () => {
    const a = await account(null);
    await must(a.run({ action: "save", project: "tact", plan: { product: "Only plan" } }));
    expect((await must(a.run({ action: "get" }))).project).toBe("tact");
    expect((await must(a.run({ action: "campaign", campaign: { channel: "email", name: "Welcome" } }))).project).toBe("tact");

    // A plan write says which plan it is for, so one product's plan is never overwritten with another's.
    const unnamed = await refused(a.run({ action: "save", plan: { product: "A different product" } }), /No project was named/);
    expect(unnamed.projects).toEqual(["tact"]);
    expect((await must(a.run({ action: "get" }))).plan?.product).toBe("Only plan");

    await must(a.run({ action: "save", project: "main", plan: { product: "The main plan" } }));
    expect((await must(a.run({ action: "get" }))).project).toBe("main");
    expect((await must(a.run({ action: "save", plan: { price: 5 } }))).project).toBe("main");

    const b = await account(null);
    await must(b.run({ action: "save", project: "one", plan: { product: "First" } }));
    await must(b.run({ action: "save", project: "two", plan: { product: "Second" } }));
    const read = await b.run({ action: "get" });
    expect(read).toMatchObject({ status: "empty", project: "main", projects: ["one", "two"] });
    expect(read.message).toContain("one, two");
    await refused(b.run({ action: "save", plan: { product: "Third" } }), /No project was named/);
  });

  it("cleans what it stores: one line per field, no empty or repeated list items", async () => {
    const a = await account(null);
    const saved = await must(
      a.run({
        action: "save",
        plan: {
          product: "  Acme Notes:\n field notes\tfor site engineers \u200b ",
          voice: ["Plain words", "Plain words", "", "  Short   sentences "],
          offer: "",
        },
      }),
    );
    expect(saved.plan?.product).toBe("Acme Notes: field notes for site engineers");
    expect(saved.plan?.voice).toEqual(["Plain words", "Short sentences"]);
    expect(saved.plan).not.toHaveProperty("offer");
    // An empty value clears an optional field that was set.
    await must(a.run({ action: "save", plan: { offer: "A free month" } }));
    expect((await must(a.run({ action: "save", plan: { offer: "" } }))).plan).not.toHaveProperty("offer");
  });

  it("never writes on a read", async () => {
    const a = await account();
    await live(a.run, "camp");
    const before = a.sets.length;
    await must(a.run({ action: "get" }));
    await must(a.run({ action: "next" }));
    await must(a.run({ action: "get", campaign: { id: "camp" } }));
    await must(a.run({ action: "export" }));
    await marketingBrief(a.store, a.userId, undefined, NOW);
    await marketingProject(a.store, a.userId);
    expect(a.sets.length).toBe(before);
  });

  it("saves a write whole or not at all, and never changes what it read", async () => {
    const a = await account();
    await live(a.run, "camp");
    const before = JSON.stringify(a.entries.get(keyOf(a.userId))?.output);

    // Each of these fails after the change was made in memory.
    await refused(a.run({ action: "campaign", campaign: { channel: "email", name: "Half made", budget_total: -1 } }));
    await refused(a.run({ action: "campaign", campaign: { id: "camp", name: "Renamed", ends: "not a date" } }));
    await refused(a.run({ action: "save", plan: { product: "Changed product", price: -5 } }));
    await refused(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", note: "A note", status: "paused", approved_text: "other" } }));
    expect(JSON.stringify(a.entries.get(keyOf(a.userId))?.output)).toBe(before);

    // A caller that changes a result does not change the plan, whether the result came from a write or a read.
    const wrote = await must(a.run({ action: "campaign", campaign: { id: "camp", objective: "More signups" } }));
    wrote.plan?.audience.push("Changed by the caller of a write");
    wrote.plan?.channels.splice(0);
    const stored = (await must(a.run({ action: "get" }))).plan;
    expect(stored?.audience).toEqual(BASE_PLAN.audience);
    expect(stored?.channels).toEqual(BASE_PLAN.channels);
    await must(a.run({ action: "campaign", campaign: { id: "camp", objective: "" } }));

    const read = await must(a.run({ action: "get" }));
    read.plan?.audience.push("Changed by the caller");
    read.campaigns?.splice(0);
    const again = await must(a.run({ action: "get" }));
    expect(again.plan?.audience).toEqual(BASE_PLAN.audience);
    expect(again.campaigns).toHaveLength(1);
    expect(JSON.stringify(a.entries.get(keyOf(a.userId))?.output)).toBe(before);
  });

  it("reads a damaged entry as empty instead of crashing", async () => {
    const a = await account(null);
    for (const output of ["garbage", 42, null, [], { v: 2, projects: [] }, { v: 1, projects: "none" }]) {
      await a.store.cacheSet({ key: keyOf(a.userId), tool: "marketing", output, ttlSeconds: 60 });
      expect((await a.run({ action: "get" })).status).toBe("empty");
      expect(await marketingBrief(a.store, a.userId, undefined, NOW)).toBeNull();
      // Account deletion removes it all the same: nothing unreadable is left under the account's key.
      expect(await clearMarketing(a.store, a.userId)).toBe(0);
      expect(a.entries.get(keyOf(a.userId))?.output, JSON.stringify(output)).toEqual({ v: 1, projects: [] });
      expect(a.sets.at(-1), JSON.stringify(output)).toEqual({ key: keyOf(a.userId), tool: "marketing", ttlSeconds: 1 });
    }
    const output = { v: 1, projects: [null, 5, { project: "half" }, { project: "good", plan: { product: "Still readable" }, campaigns: [{ nope: true }, { id: "kept" }] }] };
    await a.store.cacheSet({ key: keyOf(a.userId), tool: "marketing", output, ttlSeconds: 60 });
    const read = await must(a.run({ action: "get" }));
    expect(read.project).toBe("good");
    expect(read.plan).toMatchObject({ product: "Still readable", audience: [], proof: [], voice: [], channels: [], rules: [] });
    expect(read.campaigns?.map((campaign) => campaign.id)).toEqual(["kept"]);
    // Deletion counts the plans that could be read and removes the rest with them.
    expect(await clearMarketing(a.store, a.userId)).toBe(1);
    expect(a.entries.get(keyOf(a.userId))?.output).toEqual({ v: 1, projects: [] });
  });

  it("lets a store failure through instead of calling it bad input", async () => {
    const broken = { cacheGet: async () => Promise.reject(new Error("store is down")), cacheSet: async () => undefined } as unknown as Store;
    await expect(marketingPlan(broken, "user", { action: "get" }, NOW)).rejects.toThrow("store is down");
  });
});

// ---------------------------------------------------------------------------

describe("caps", () => {
  it("holds at most 8 plans per account", async () => {
    const a = await account(null);
    for (let index = 1; index <= MARKETING_LIMITS.projects; index += 1) {
      await must(a.run({ action: "save", project: `p${index}`, plan: { product: `Product ${index}` } }));
    }
    const extra = await refused(a.run({ action: "save", project: "p9", plan: { product: "Product 9" } }), /already holds 8 plans/);
    expect(extra.message).toContain("p1, p2");
    expect((await marketingPlan(a.store, a.userId, { action: "get", project: "p9" }, NOW)).status).toBe("empty");
    // Changing one of the eight still works.
    await must(a.run({ action: "save", project: "p8", plan: { price: 9 } }));
  });

  it("holds at most 24 campaigns per plan", async () => {
    const a = await account();
    for (let index = 1; index <= MARKETING_LIMITS.campaigns; index += 1) {
      await must(a.run({ action: "campaign", campaign: { channel: "email", name: `Letter ${index}` } }));
    }
    await refused(a.run({ action: "campaign", campaign: { channel: "email", name: "Letter 25" } }), /already holds 24 campaigns/);
    expect((await must(a.run({ action: "get" }))).campaigns).toHaveLength(24);
    await must(a.run({ action: "campaign", campaign: { id: "letter-24", objective: "Still editable" } }));
  });

  it("holds at most 40 creatives per campaign", async () => {
    const a = await account();
    await must(a.run({ action: "campaign", campaign: { id: "camp", channel: "email", name: "Letters" } }));
    for (let index = 1; index <= MARKETING_LIMITS.creatives; index += 1) {
      await must(a.run({ action: "creative", creative: { campaign: "camp", text: `Letter number ${index} about field notes.`, kind: "email" } }));
    }
    await refused(a.run({ action: "creative", creative: { campaign: "camp", text: "One letter too many.", kind: "email" } }), /already holds 40 creatives/);
    const read = await must(a.run({ action: "get" }));
    expect(read.campaigns?.[0].creatives).toEqual({ draft: 40 });
    expect(read.waiting_on_user).toHaveLength(MARKETING_LIMITS.waiting);
    expect(read.waiting_more).toBe(35);
    // An existing creative can still be changed at the cap.
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "email-40", note: "Edited at the cap" } }));
  });

  it("keeps the newest 120 result rows, drops the oldest first and keeps the totals true", async () => {
    const a = await account();
    await live(a.run, "camp", {}, at(-130));
    for (let day = -124; day <= 0; day += 1) {
      await must(a.run({ action: "result", result: { campaign: "camp", date: date(day), spend: 1.5, impressions: 10, clicks: 2 } }));
    }
    const stored = (await marketingProject(a.store, a.userId))?.campaigns[0];
    expect(stored?.results).toHaveLength(MARKETING_LIMITS.results);
    expect(stored?.results[0].date).toBe(date(-119));
    expect(stored?.results.at(-1)?.date).toBe(date(0));
    expect(stored?.earlier).toEqual({ spend: 7.5, impressions: 50, clicks: 10, signups: 0, paid: 0, revenue: 0, through: date(-120), rows: 5 });

    const read = await must(a.run({ action: "get" }));
    expect(read.numbers?.totals).toMatchObject({ spend: 187.5, impressions: 1250, clicks: 250 });
    expect(read.campaigns?.[0].totals.spend).toBe(187.5);

    // A dropped date cannot come back and count twice.
    await refused(a.run({ action: "result", result: { campaign: "camp", date: date(-120), spend: 9 } }), /already folded into the totals/);
    await refused(a.run({ action: "result", result: { campaign: "camp", date: date(-124), spend: 9 } }), /already folded into the totals/);
    // A kept date is replaced as usual.
    const replaced = await must(a.run({ action: "result", result: { campaign: "camp", date: date(-119), spend: 2.5, impressions: 10, clicks: 2 } }));
    expect(replaced.message).toMatch(/^Replaced/);
    expect(replaced.numbers?.totals.spend).toBe(188.5);
  });

  it("refuses a write that would take the document past its byte cap", async () => {
    const a = await account();
    await must(a.run({ action: "campaign", campaign: { id: "one", channel: "email", name: "One" } }));
    await must(a.run({ action: "campaign", campaign: { id: "two", channel: "email", name: "Two" } }));
    // Three bytes a character, so a full creative is about 12 KB and the cap comes long before 80 creatives.
    const text = "\u6f22".repeat(MARKETING_LIMITS.text.creative);
    let written = 0;
    let stopped: MarketingResult | undefined;
    for (const campaign of ["one", "two"]) {
      for (let index = 1; index <= MARKETING_LIMITS.creatives && !stopped; index += 1) {
        const result = await a.run({ action: "creative", creative: { campaign, id: `c${index}`, text, kind: "email" } });
        if (result.status === "ok") written += 1;
        else stopped = result;
      }
    }
    expect(stopped?.status).toBe("invalid");
    expectOneSentence(stopped?.message);
    expect(stopped?.message).toContain(`over the ${MARKETING_LIMITS.document_bytes} allowed`);
    expect(written).toBeGreaterThan(40);
    expect(written).toBeLessThan(60);
    const stored = JSON.stringify(a.entries.get(keyOf(a.userId))?.output);
    expect(new TextEncoder().encode(stored).length).toBeLessThanOrEqual(MARKETING_LIMITS.document_bytes);
    const read = await must(a.run({ action: "get" }));
    expect((read.campaigns ?? []).reduce((sum, campaign) => sum + (campaign.creatives.draft ?? 0), 0)).toBe(written);
  });

  it("caps every string, at the limit and one past it", async () => {
    const T = MARKETING_LIMITS.text;
    const s = (length: number): string => "a".repeat(length);
    const url = (length: number): string => `https://example.com/${s(length - "https://example.com/".length)}`;
    const cases: [string, number, (length: number) => unknown][] = [
      ["plan.product", T.product, (n) => ({ action: "save", plan: { product: s(n) } })],
      ["plan.offer", T.offer, (n) => ({ action: "save", plan: { offer: s(n) } })],
      ["plan.audience item", T.item, (n) => ({ action: "save", plan: { audience: [s(n)] } })],
      ["plan.proof item", T.item, (n) => ({ action: "save", plan: { proof: [s(n)] } })],
      ["plan.voice item", T.item, (n) => ({ action: "save", plan: { voice: [s(n)] } })],
      ["plan.rules item", T.rule, (n) => ({ action: "save", plan: { rules: [s(n)] } })],
      ["plan.goal.metric", T.metric, (n) => ({ action: "save", plan: { goal: { metric: s(n), target: 5 } } })],
      ["plan.channels name", T.channel, (n) => ({ action: "save", plan: { channels: [{ name: s(n) }] } })],
      ["plan.channels purpose", T.purpose, (n) => ({ action: "save", plan: { channels: [{ name: "email", purpose: s(n) }] } })],
      ["campaign.name", T.name, (n) => ({ action: "campaign", campaign: { id: "new", channel: "email", name: s(n) } })],
      ["campaign.channel", T.channel, (n) => ({ action: "campaign", campaign: { id: "new", channel: s(n), name: "New" } })],
      ["campaign.objective", T.objective, (n) => ({ action: "campaign", campaign: { id: "camp", objective: s(n) } })],
      ["campaign.audience", T.audience, (n) => ({ action: "campaign", campaign: { id: "camp", audience: s(n) } })],
      ["campaign.landing_url", T.url, (n) => ({ action: "campaign", campaign: { id: "camp", landing_url: url(n) } })],
      ["campaign.utm.source", T.utm, (n) => ({ action: "campaign", campaign: { id: "camp", utm: { source: s(n), medium: "m", campaign: "c" } } })],
      ["campaign.utm.content", T.utm, (n) => ({ action: "campaign", campaign: { id: "camp", utm: { source: "s", medium: "m", campaign: "c", content: s(n) } } })],
      ["creative.text", T.creative, (n) => ({ action: "creative", creative: { campaign: "camp", id: "long", text: s(n), kind: "email" } })],
      ["creative.note", T.note, (n) => ({ action: "creative", creative: { campaign: "camp", id: "c1", note: s(n) } })],
    ];
    for (const [label, limit, build] of cases) {
      const a = await account();
      await must(a.run({ action: "campaign", campaign: { id: "camp", channel: "email", name: "Camp" } }));
      await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", text: TEXT, kind: "email" } }));
      const over = await refused(a.run(build(limit + 1)));
      expect(over.message, label).toContain(String(limit));
      expect((await a.run(build(limit))).status, label).toBe("ok");
    }
  });

  it("refuses an id over its cap, because two long ids cut to the same text would share one record", async () => {
    const a = await account();
    const cap = MARKETING_LIMITS.text.id;
    await refused(a.run({ action: "campaign", campaign: { id: "C".repeat(cap + 1), channel: "email", name: "Long id" } }), /campaign\.id is 49 characters, so send at most 48/);
    const campaign = await must(a.run({ action: "campaign", campaign: { id: "C".repeat(cap), channel: "email", name: "Long id" } }));
    expect(campaign.saved?.id).toBe("c".repeat(cap));
    await refused(a.run({ action: "creative", creative: { campaign: "c".repeat(cap), id: "D".repeat(cap + 1), text: TEXT } }), /creative\.id is 49 characters/);
    const creative = await must(a.run({ action: "creative", creative: { campaign: "c".repeat(cap), id: "D".repeat(cap), text: TEXT } }));
    expect(creative.saved?.id).toBe(`${"c".repeat(cap)}/${"d".repeat(cap)}`);
  });

  it("makes an id from the name, and never writes over another campaign whose id comes out the same", async () => {
    const a = await account();
    const add = async (channel: string, name: string): Promise<string | undefined> =>
      (await must(a.run({ action: "campaign", campaign: { channel, name } }))).saved?.id;
    expect(await add("email", "Spring Launch: Week 1!")).toBe("spring-launch-week-1");
    // A different name with the same slug, and the same name on another channel, are other campaigns.
    expect(await add("email", "Spring Launch, week 1?")).toBe("spring-launch-week-1-2");
    expect(await add("x", "Spring Launch: Week 1!")).toBe("spring-launch-week-1-3");
    // The same name on the same channel is the same campaign, so a repeated call adds nothing.
    expect(await add("email", "spring launch: week 1!")).toBe("spring-launch-week-1");
    // Long names that share a beginning stay apart, inside the cap.
    const long = "a very long campaign name that runs past the cap of an id";
    const ids = [await add("email", `${long} one`), await add("email", `${long} two`)];
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) expect(id?.length).toBeLessThanOrEqual(MARKETING_LIMITS.text.id);
    const read = await must(a.run({ action: "get" }));
    expect(read.campaigns?.map((campaign) => campaign.channel)).toEqual(["email", "email", "x", "email", "email"]);
    // With no channel a name still finds the campaign it made.
    expect((await must(a.run({ action: "campaign", campaign: { name: "Spring launch week 1", status: "ready" } }))).saved).toMatchObject({ id: "spring-launch-week-1", status: "ready" });
    await refused(a.run({ action: "campaign", campaign: { channel: "email", name: "\u6625\u306e" } }), /campaign\.name has no letters from a to z or digits to make an id from, so send campaign\.id/);
    expect((await must(a.run({ action: "campaign", campaign: { id: "haru", channel: "email", name: "\u6625\u306e" } }))).saved?.id).toBe("haru");
  });

  it("takes names such as __proto__ and constructor as plain text", async () => {
    const a = await account(null);
    for (const name of ["__proto__", "constructor", "toString"]) {
      const id = name.replace(/_/g, "").toLowerCase();
      expect((await must(a.run({ action: "save", project: name, plan: { product: name, channels: [{ name }] } }))).project).toBe(id);
      await must(a.run({ action: "campaign", project: name, campaign: { id: name, channel: name, name } }));
      const saved = await must(a.run({ action: "creative", project: name, creative: { campaign: name, id: name, text: name } }));
      expect(saved.saved?.id).toBe(`${id}/${id}`);
      await must(a.run({ action: "result", project: name, result: { campaign: name, creative: name, date: date(0), spend: 1 } }));
      await refused(a.run(JSON.parse(`{"action":"save","project":"${id}","plan":{"product":"p","${name}":{"polluted":true}}}`)));
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect((await must(a.run({ action: "get", project: "__proto__" }))).numbers?.totals.spend).toBe(1);
  });

  it("caps every list and every number", async () => {
    const a = await account();
    await must(a.run({ action: "campaign", campaign: { id: "camp", channel: "email", name: "Camp" } }));
    const items = (count: number): string[] => Array.from({ length: count }, (_, index) => `Item ${index + 1}`);
    const lists = MARKETING_LIMITS.lists;
    for (const field of ["audience", "proof", "voice", "rules"] as const) {
      const over = await refused(a.run({ action: "save", plan: { [field]: items(lists[field] + 1) } }));
      expect(over.message).toContain(`at most ${lists[field]}`);
      await must(a.run({ action: "save", plan: { [field]: items(lists[field]) } }));
    }
    const channels = (count: number) => Array.from({ length: count }, (_, index) => ({ name: `channel ${index + 1}` }));
    await refused(a.run({ action: "save", plan: { channels: channels(lists.channels + 1) } }), /at most 12/);
    await must(a.run({ action: "save", plan: { channels: channels(lists.channels) } }));

    const money = MARKETING_LIMITS.numbers.money;
    await refused(a.run({ action: "save", plan: { price: money + 1 } }), /from 0 to 10000000/);
    await must(a.run({ action: "save", plan: { price: money } }));
    await refused(a.run({ action: "campaign", campaign: { id: "camp", budget_daily: money + 1 } }), /from 0 to 10000000/);
    await refused(a.run({ action: "save", plan: { channels: [{ name: "x", cadence_per_week: 101 }] } }), /from 0 to 100/);
    await refused(a.run({ action: "save", plan: { channels: [{ name: "x", cadence_per_week: 1.5 }] } }), /whole number/);
    await refused(a.run({ action: "result", result: { campaign: "camp", date: date(0), impressions: MARKETING_LIMITS.numbers.count + 1 } }), /whole number/);
    await refused(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: money + 1 } }), /from 0 to 10000000/);
    await refused(a.run({ action: "save", plan: { price: Number.NaN } }), /plan\.price must be a number/);
    await refused(a.run({ action: "save", plan: { price: Number.POSITIVE_INFINITY } }));
  });

  it("answers a value past the transport cap as invalid too", async () => {
    const a = await account();
    await must(a.run({ action: "campaign", campaign: { id: "camp", channel: "email", name: "Camp" } }));
    await refused(a.run({ action: "save", plan: { product: "a".repeat(2001) } }), /plan\.product is too long/);
    await refused(a.run({ action: "creative", creative: { campaign: "camp", text: "a".repeat(20_001) } }), /creative\.text is too long/);
    await refused(a.run({ action: "save", plan: { audience: Array.from({ length: 101 }, (_, index) => `Group ${index}`) } }), /plan\.audience is too long/);
    await refused(a.run({ action: "get", project: "p".repeat(2001) }), /project is too long/);
  });
});

// ---------------------------------------------------------------------------

describe("bad input comes back as invalid with one sentence and never throws", () => {
  it("refuses input that is not a marketing_plan call", async () => {
    const a = await account(null);
    await refused(a.run(undefined), /^The input must be an object/);
    await refused(a.run(null), /^The input must be an object/);
    await refused(a.run("get"), /^The input must be an object/);
    await refused(a.run(42), /^The input must be an object/);
    await refused(a.run([]), /^The input must be an object/);
    const actions = /^action must be one of: get, save, campaign, creative, result, next, export, clear\.$/;
    await refused(a.run({}), actions);
    await refused(a.run({ action: "dance" }), actions);
    await refused(a.run({ action: 7 }), actions);
    await refused(a.run({ action: "get", project: 42 }), /^project must be a string/);
    await refused(a.run({ action: "get", project: "!!!" }), /project must contain letters or digits/);
    await refused(a.run({ action: "save", plan: "text" }), /^plan must be an object/);
    await refused(a.run({ action: "save", plan: { producto: "x" } }), /plan has no field named producto/);
    await refused(a.run({ action: "campaign", campaign: { channel: "x", name: "A", budget: 5 } }), /campaign has no field named budget/);
    expect(a.sets).toHaveLength(0);
  });

  it("refuses a part the action does not take and an action without its part", async () => {
    const a = await account(null);
    await refused(a.run({ action: "save" }), /Action save needs plan/);
    await refused(a.run({ action: "campaign" }), /Action campaign needs campaign/);
    await refused(a.run({ action: "creative" }), /Action creative needs creative/);
    await refused(a.run({ action: "result" }), /Action result needs result/);
    await refused(a.run({ action: "get", plan: { product: "x" } }), /Action get does not take plan, so send plan with action save/);
    await refused(a.run({ action: "save", plan: { product: "x" }, campaign: { id: "a" } }), /Action save does not take campaign/);
    await refused(a.run({ action: "result", result: { campaign: "a", date: date(0), spend: 1 }, creative: { campaign: "a" } }), /Action result does not take creative/);
    await refused(a.run({ action: "clear" }), /Action clear needs project/);
  });

  it("refuses a write to a plan that does not exist and says how to start one", async () => {
    const a = await account(null);
    const none = /No plan is saved for project "main", so send action save with plan\.product first\./;
    await refused(a.run({ action: "campaign", campaign: { channel: "x", name: "A" } }), none);
    await refused(a.run({ action: "creative", creative: { campaign: "a", text: "t" } }), none);
    await refused(a.run({ action: "result", result: { campaign: "a", date: date(0), spend: 1 } }), none);
    await refused(a.run({ action: "export" }), none);
    await refused(a.run({ action: "clear", project: "nope" }), /No plan is saved for project "nope"/);
    await refused(a.run({ action: "save", plan: {} }), /A new plan needs plan\.product/);
    await refused(a.run({ action: "save", plan: { audience: ["Engineers"] } }), /A new plan needs plan\.product/);
    await refused(a.run({ action: "save", plan: { product: "" } }), /A new plan needs plan\.product/);

    const b = await account();
    const other = await refused(b.run({ action: "campaign", project: "other", campaign: { channel: "x", name: "A" } }), /so use one of: main, or send action save/);
    expect(other.projects).toEqual(["main"]);
  });

  it("refuses every bad plan, campaign, creative and result field with what to send instead", async () => {
    const a = await account();
    await must(a.run({ action: "campaign", campaign: { id: "camp", channel: "x", name: "Camp" } }));
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", text: TEXT } }));
    const before = JSON.stringify(a.entries.get(keyOf(a.userId))?.output);
    const writes = a.sets.length;

    const cases: [unknown, RegExp][] = [
      // The plan.
      [{ action: "save", plan: {} }, /plan has no fields in it/],
      [{ action: "save", plan: { product: "" } }, /plan\.product is missing/],
      [{ action: "save", plan: { goal: { metric: "Signups" } } }, /plan\.goal\.target is missing/],
      [{ action: "save", plan: { goal: { target: 5 } } }, /plan\.goal\.metric is missing/],
      [{ action: "save", plan: { goal: { metric: "Signups", target: -1 } } }, /plan\.goal\.target must be a number from 0 to 10000000/],
      [{ action: "save", plan: { goal: { metric: "Signups", target: 5, by: "2027-02-30" } } }, /plan\.goal\.by is not a real calendar date/],
      [{ action: "save", plan: { goal: { metric: "Signups", target: 5, by: "next June" } } }, /plan\.goal\.by must be a date written as YYYY-MM-DD/],
      [{ action: "save", plan: { price: -1 } }, /plan\.price must be an amount in USD/],
      [{ action: "save", plan: { channels: [{ name: "x" }, { name: "Twitter" }] } }, /plan\.channels lists x twice/],
      [{ action: "save", plan: { channels: [{ purpose: "No name" }] } }, /plan\.channels item 1 name is missing/],
      [{ action: "save", plan: { channels: [{ name: "!!!" }] } }, /name must contain letters or digits/],
      [{ action: "save", plan: { guardrails: { signup_cost: 0 } } }, /plan\.guardrails\.signup_cost must be a number above 0/],
      [{ action: "save", plan: { channels: [{ name: "x", budget_daily: "ten" }] } }, /plan\.channels\.0\.budget_daily must be a number/],
      // A campaign.
      [{ action: "campaign", campaign: {} }, /campaign needs id or name/],
      [{ action: "campaign", campaign: { name: "No channel yet" } }, /so send channel and name to create it or use one of: camp/],
      [{ action: "campaign", campaign: { id: "nope" } }, /No campaign "nope" exists in project "main"/],
      [{ action: "campaign", campaign: { id: "!!!" } }, /campaign\.id must contain letters or digits/],
      [{ action: "campaign", campaign: { id: "camp", channel: "???" } }, /campaign\.channel must contain letters or digits/],
      [{ action: "campaign", campaign: { id: "camp", landing_url: "http://example.com/" } }, /must be a public https link/],
      [{ action: "campaign", campaign: { id: "camp", landing_url: "https://user:secret@example.com/" } }, /must be a public https link with no login in it/],
      [{ action: "campaign", campaign: { id: "camp", landing_url: "https://localhost/" } }, /must be a public https link/],
      [{ action: "campaign", campaign: { id: "camp", landing_url: "not a link" } }, /is not a full link/],
      [{ action: "campaign", campaign: { id: "camp", utm: { source: "x", medium: "paid" } } }, /campaign\.utm needs source, medium and campaign/],
      [{ action: "campaign", campaign: { id: "camp", utm: { source: "x y", medium: "paid", campaign: "c" } } }, /campaign\.utm\.source must be letters, digits/],
      [{ action: "campaign", campaign: { id: "camp", starts: "2027-01-10", ends: "2027-01-01" } }, /campaign\.ends 2027-01-01 is before campaign\.starts 2027-01-10/],
      [{ action: "campaign", campaign: { id: "camp", starts: "January" } }, /campaign\.starts must be a date written as YYYY-MM-DD/],
      [{ action: "campaign", campaign: { id: "camp", status: "running" } }, /^campaign\.status must be one of: draft, ready, live, paused, done\.$/],
      [{ action: "campaign", campaign: { id: "camp", status: "live" } }, /has no approved creative/],
      [{ action: "campaign", campaign: { id: "camp", budget_total: -5 } }, /campaign\.budget_total must be an amount in USD/],
      [{ action: "campaign", campaign: { id: "camp", budget_daily: 60 } }, /would add up to \$60 a day, above the \$50 a day the plan gives that channel/],
      [{ action: "campaign", campaign: { id: "camp", budget_total: 2001 } }, /would add up to \$2001 in total, above the \$2000 in total/],
      // A creative.
      [{ action: "creative", creative: { text: "No campaign named" } }, /creative\.campaign is missing, so send the campaign id, one of: camp/],
      [{ action: "creative", creative: { campaign: "nope", text: "Unknown campaign" } }, /No campaign "nope" exists in project "main", so send one of: camp/],
      [{ action: "creative", creative: { campaign: "camp" } }, /creative needs id or text/],
      [{ action: "creative", creative: { campaign: "camp", id: "zz" } }, /No creative "zz" exists in campaign "camp", so send text to draft it or use one of: c1/],
      [{ action: "creative", creative: { campaign: "camp", id: "other/c1", note: "Wrong campaign" } }, /names another campaign than "camp"/],
      [{ action: "creative", creative: { campaign: "camp", id: "c1", kind: "banner" } }, /^creative\.kind must be one of: post, ad, email, reply, video_script\.$/],
      [{ action: "creative", creative: { campaign: "camp", id: "c1", status: "posted" } }, /^creative\.status must be one of: draft, approved, live, paused, rejected\.$/],
      [{ action: "creative", creative: { campaign: "camp", id: "c1", status: "paused" } }, /only a live creative can be paused/],
      [{ action: "creative", creative: { campaign: "camp", id: "c1", approved_text: TEXT } }, /approved_text goes with status approved/],
      // A result.
      [{ action: "result", result: { date: date(0), spend: 1 } }, /result\.campaign is missing/],
      [{ action: "result", result: { campaign: "nope", date: date(0), spend: 1 } }, /No campaign "nope" exists/],
      [{ action: "result", result: { campaign: "camp", spend: 1 } }, /result\.date must be a date written as YYYY-MM-DD/],
      [{ action: "result", result: { campaign: "camp", date: "12/01/2026", spend: 1 } }, /result\.date must be a date written as YYYY-MM-DD/],
      [{ action: "result", result: { campaign: "camp", date: "2026-02-30", spend: 1 } }, /result\.date is not a real calendar date/],
      [{ action: "result", result: { campaign: "camp", date: date(3), spend: 1 } }, /is in the future/],
      [{ action: "result", result: { campaign: "camp", date: date(0) } }, /result has no numbers in it/],
      [{ action: "result", result: { campaign: "camp", date: date(0), impressions: 2, clicks: 5 } }, /result\.clicks 5 is above result\.impressions 2/],
      [{ action: "result", result: { campaign: "camp", date: date(0), spend: -1 } }, /result\.spend must be an amount in USD/],
      [{ action: "result", result: { campaign: "camp", date: date(0), clicks: 1.5 } }, /result\.clicks must be a whole number/],
      [{ action: "result", result: { campaign: "camp", date: date(0), signups: "3" } }, /^result\.signups must be a number/],
      [{ action: "result", result: { campaign: "camp", creative: "zz", date: date(0), spend: 1 } }, /No creative "zz" exists in campaign "camp", so send one of: c1/],
      // Reads and removals.
      [{ action: "get", campaign: { id: "nope" } }, /No campaign "nope" exists/],
      [{ action: "get", campaign: {} }, /campaign\.id is missing/],
      [{ action: "export", campaign: { id: "nope" } }, /No campaign "nope" exists/],
      [{ action: "clear", project: "main", campaign: { id: "nope" } }, /No campaign "nope" exists/],
      [{ action: "clear", project: "main", creative: { campaign: "camp", id: "zz" } }, /there is nothing to remove/],
      [{ action: "clear", project: "main", creative: { campaign: "camp" } }, /creative\.id is missing/],
    ];
    for (const [input, pattern] of cases) await refused(a.run(input), pattern);

    expect(a.sets.length).toBe(writes);
    expect(JSON.stringify(a.entries.get(keyOf(a.userId))?.output)).toBe(before);
  });

  it("refuses a year that is a typing slip, and keeps a small target as sent", async () => {
    const a = await account();
    await must(a.run({ action: "campaign", campaign: { id: "camp", channel: "x", name: "Camp" } }));
    await refused(a.run({ action: "result", result: { campaign: "camp", date: "0026-12-20", spend: 1 } }), /result\.date 0026-12-20 is before 2000-01-01, so check the year/);
    await refused(a.run({ action: "campaign", campaign: { id: "camp", starts: "1026-12-20" } }), /before 2000-01-01/);
    await refused(a.run({ action: "result", result: { campaign: "camp", date: "0000-00-00", spend: 1 } }), /not a real calendar date/);
    const saved = await must(a.run({ action: "save", plan: { goal: { metric: "signup rate", target: 0.004 }, guardrails: { payback_months: 1 } } }));
    expect(saved.plan?.goal?.target).toBe(0.004);
    await refused(a.run({ action: "save", plan: { guardrails: { payback_months: 0.001 } } }), /must be a number above 0/);
  });

  it("accepts a date one day ahead, for a platform that reports in another time zone", async () => {
    const a = await account();
    await must(a.run({ action: "campaign", campaign: { id: "camp", channel: "x", name: "Camp" } }));
    await must(a.run({ action: "result", result: { campaign: "camp", date: date(1), spend: 1 } }));
    await refused(a.run({ action: "result", result: { campaign: "camp", date: date(2), spend: 1 } }), /is in the future/);
  });
});

// ---------------------------------------------------------------------------

describe("the approval rule", () => {
  async function drafted() {
    const a = await account();
    await must(a.run({ action: "campaign", campaign: { id: "camp", channel: "x", name: "Camp" } }));
    const draft = await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", text: TEXT } }));
    return { ...a, draft };
  }
  const statusOf = async (run: Run, id = "c1"): Promise<string | undefined> =>
    (await must(run({ action: "get", campaign: { id: "camp" } }))).campaign?.creatives.find((creative) => creative.id === id)?.status;

  it("starts every creative as a draft that waits for the user", async () => {
    const a = await drafted();
    expect(a.draft).toMatchObject({ saved: { type: "creative", id: "camp/c1", status: "draft" }, checks: [] });
    expect(a.draft.message).toContain("needs the user's approval of the exact text");
    expect(a.draft.waiting_on_user).toEqual([{ id: "camp/c1", what: `Approve the exact text of this post for x: "${TEXT}"` }]);
    await refused(a.run({ action: "creative", creative: { campaign: "camp", text: "Approved from the start.", status: "approved" } }), /A new creative starts as a draft/);
    await refused(a.run({ action: "creative", creative: { campaign: "camp", text: "Live from the start.", status: "live" } }), /A new creative starts as a draft/);
    await refused(
      a.run({ action: "creative", creative: { campaign: "camp", text: "Approved in one go.", approved_text: "Approved in one go." } }),
      /A new creative cannot be approved in the same write/,
    );
    expect((await must(a.run({ action: "get" }))).campaigns?.[0].creatives).toEqual({ draft: 1 });
  });

  it("gives a new creative an id and a kind when none is sent", async () => {
    const a = await account();
    for (const [id, channel] of [["posts", "x"], ["letters", "email"], ["search", "google"], ["talks", "podcast"]]) {
      await must(a.run({ action: "campaign", campaign: { id, channel, name: id } }));
    }
    const saved = async (creative: Record<string, string>) => must(a.run({ action: "creative", creative }));
    // The channel says what a creative is when the write does not: a letter on email, an ad on search.
    const letter = await saved({ campaign: "letters", text: "Subject: notes\nRead https://example.com/a and https://example.com/b" });
    expect(letter.saved?.id).toBe("letters/email-1");
    expect(letter.checks?.map((check) => check.check)).toEqual(["link"]);
    expect(letter.waiting_on_user?.map((item) => item.what.slice(0, 40))).toEqual(["Approve the exact text of this email: \"S"]);
    expect((await saved({ campaign: "search", text: "Field notes for engineers" })).saved?.id).toBe("search/ad-1");
    expect((await saved({ campaign: "letters", kind: "post", text: "A post kept as a post." })).saved?.id).toBe("letters/post-1");

    expect((await saved({ campaign: "posts", text: "First post about field notes." })).saved?.id).toBe("posts/post-1");
    expect((await saved({ campaign: "posts", text: "Second post about field notes." })).saved?.id).toBe("posts/post-2");
    expect((await saved({ campaign: "posts", text: "A reply about field notes.", kind: "reply" })).saved?.id).toBe("posts/reply-1");
    expect((await saved({ campaign: "posts", text: "A script about field notes.", kind: "video_script" })).saved?.id).toBe("posts/video-script-1");
    expect((await saved({ campaign: "posts", id: "My Own Name", text: "A named post about field notes." })).saved?.id).toBe("posts/my-own-name");
    expect((await saved({ campaign: "talks", text: "A talk about field notes." })).saved?.id).toBe("talks/post-1");

    const read = await must(a.run({ action: "get", campaign: { id: "posts" } }));
    expect(read.campaign?.creatives.map((creative) => [creative.id, creative.kind, creative.status])).toEqual([
      ["post-1", "post", "draft"],
      ["post-2", "post", "draft"],
      ["reply-1", "reply", "draft"],
      ["video-script-1", "video_script", "draft"],
      ["my-own-name", "post", "draft"],
    ]);
    // A freed id is used again, so ids stay short.
    await must(a.run({ action: "clear", project: "main", creative: { campaign: "posts", id: "post-1" } }));
    expect((await saved({ campaign: "posts", text: "A third post about field notes." })).saved?.id).toBe("posts/post-1");
  });

  it("approves only when approved_text is identical to the stored text", async () => {
    const a = await drafted();
    const missing = await refused(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "approved" } }), /needs approved_text identical to its stored text/);
    // The refusal hands back the exact text to show the user.
    expect(missing.waiting_on_user).toEqual([{ id: "camp/c1", what: `Approve the exact text of this post for x: "${TEXT}"` }]);
    await refused(
      a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "approved", approved_text: TEXT.replace("sync", "synchronise") } }),
      /approved_text is not identical to the stored text of camp\/c1/,
    );
    await refused(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "approved", approved_text: TEXT.toLowerCase() } }), /not identical/);
    await refused(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "approved", approved_text: TEXT.slice(0, -1) } }), /not identical/);
    expect(await statusOf(a.run)).toBe("draft");

    const approved = await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "approved", approved_text: TEXT } }));
    expect(approved).toMatchObject({ saved: { id: "camp/c1", status: "approved" }, message: "camp/c1 is approved exactly as stored.", waiting_on_user: [] });
    expect(approved.campaigns?.[0].creatives).toEqual({ approved: 1 });
  });

  it("compares the text as stored, so the same words sent twice match", async () => {
    const a = await account();
    await must(a.run({ action: "campaign", campaign: { id: "camp", channel: "email", name: "Camp" } }));
    const raw = "  Subject: your notes,   offline \r\n\r\n\r\n\r\nBody line one.\u200b  \r\nBody line two.  ";
    const stored = "Subject: your notes, offline\n\nBody line one.\nBody line two.";
    const draft = await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", kind: "email", text: raw } }));
    expect(draft.waiting_on_user?.[0].what).toBe(`Approve the exact text of this email: "${stored}"`);
    // Either the words as first sent or the words as stored approve it.
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "approved", approved_text: raw } }));
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "draft" } }));
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "approved", approved_text: stored } }));
  });

  it("lets only an approved creative go live", async () => {
    const a = await drafted();
    const blocked = await refused(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "live" } }), /camp\/c1 is not approved/);
    expect(blocked.waiting_on_user).toHaveLength(1);
    await refused(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "live", approved_text: "Other words." } }), /not identical/);
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "approved", approved_text: TEXT } }));
    const wentLive = await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "live" } }));
    expect(wentLive.saved).toEqual({ type: "creative", id: "camp/c1", status: "live" });

    // Approval and going live can share one write when the exact text comes with it.
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c2", text: "A second post about field notes." } }));
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c2", status: "live", approved_text: "A second post about field notes." } }));
    expect(await statusOf(a.run, "c2")).toBe("live");
  });

  it("takes approval away on rejected and on draft", async () => {
    const a = await drafted();
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "approved", approved_text: TEXT } }));
    const rejected = await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "rejected" } }));
    expect(rejected.message).toBe("camp/c1 is rejected and will not go live.");
    expect(rejected.waiting_on_user).toEqual([]);
    await refused(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "live" } }), /is not approved/);

    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "approved", approved_text: TEXT } }));
    const back = await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "draft" } }));
    expect(back.waiting_on_user).toHaveLength(1);
    await refused(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "live" } }), /is not approved/);
  });

  it("pauses only a live creative and lets it come back without a new approval", async () => {
    const a = await drafted();
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "approved", approved_text: TEXT } }));
    await refused(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "paused" } }), /camp\/c1 is approved, and only a live creative can be paused/);
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "live" } }, at(-9)));
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "paused" } }, at(-5)));
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "live" } }, at(-1)));
    // It keeps the day it first went live, so the weekly count does not see it twice.
    const stored = (await marketingProject(a.store, a.userId))?.campaigns[0].creatives[0];
    expect(stored).toMatchObject({ status: "live", live_at: at(-9).toISOString() });
  });

  it("lets a campaign go live only with an approved creative, and a live creative makes its campaign live", async () => {
    const a = await drafted();
    await refused(a.run({ action: "campaign", campaign: { id: "camp", status: "live" } }), /Campaign "camp" has no approved creative/);
    await must(a.run({ action: "campaign", campaign: { id: "camp", status: "ready" } }));
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "approved", approved_text: TEXT } }));
    const wentLive = await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "live" } }));
    expect(wentLive.message).toBe("camp/c1 is marked live, and campaign camp is now marked live.");
    expect(wentLive.campaigns?.[0]).toMatchObject({ id: "camp", status: "live", creatives: { live: 1 } });
    expect(wentLive.decisions).toMatchObject([{ campaign: "camp", status: "live", action: "collect" }]);

    // A paused or finished campaign is not restarted by a creative.
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c2", text: "A second post about field notes." } }));
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c2", status: "approved", approved_text: "A second post about field notes." } }));
    await must(a.run({ action: "campaign", campaign: { id: "camp", status: "paused" } }));
    await refused(a.run({ action: "creative", creative: { campaign: "camp", id: "c2", status: "live" } }), /Campaign "camp" is paused, so set it live with action campaign/);
    await must(a.run({ action: "campaign", campaign: { id: "camp", status: "done" } }));
    await refused(a.run({ action: "creative", creative: { campaign: "camp", id: "c2", status: "live" } }), /Campaign "camp" is done/);
    const resumed = await must(a.run({ action: "campaign", campaign: { id: "camp", status: "live" } }));
    expect(resumed.message).toBe("Saved campaign camp as live.");
  });
});

// ---------------------------------------------------------------------------

describe("a text change returns the creative to draft", () => {
  const NEW_TEXT = "Field notes that sync the moment you are back online.";

  async function approved(liveToo = false) {
    const a = await account();
    await must(a.run({ action: "campaign", campaign: { id: "camp", channel: "x", name: "Camp" } }));
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", text: TEXT } }));
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: liveToo ? "live" : "approved", approved_text: TEXT } }));
    return a;
  }

  it("sends an approved creative back to draft and asks for a new approval", async () => {
    const a = await approved();
    const changed = await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", text: NEW_TEXT } }));
    expect(changed.saved).toEqual({ type: "creative", id: "camp/c1", status: "draft" });
    expect(changed.message).toBe("The text of camp/c1 changed, so it is a draft again and needs the user's approval.");
    expect(changed.waiting_on_user).toEqual([{ id: "camp/c1", what: `Approve the exact text of this post for x: "${NEW_TEXT}"` }]);
    // The old approval does not carry over to the new words.
    await refused(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "live" } }), /is not approved/);
    await refused(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "approved", approved_text: TEXT } }), /not identical/);
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "approved", approved_text: NEW_TEXT } }));
  });

  it("sends a live creative back to draft", async () => {
    const a = await approved(true);
    const changed = await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", text: NEW_TEXT } }));
    expect(changed.saved?.status).toBe("draft");
    expect(changed.campaigns?.[0].creatives).toEqual({ draft: 1 });
    expect(ranked(changed, 2)).toHaveLength(1);
  });

  it("refuses a text change that tries to stay approved in the same write", async () => {
    const a = await approved();
    const before = JSON.stringify(a.entries.get(keyOf(a.userId))?.output);
    await refused(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", text: NEW_TEXT, status: "approved", approved_text: NEW_TEXT } }), /Changing the text returns the creative to draft/);
    await refused(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", text: NEW_TEXT, status: "live" } }), /Changing the text returns the creative to draft/);
    await refused(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", text: NEW_TEXT, approved_text: NEW_TEXT } }), /cannot share one write/);
    expect(JSON.stringify(a.entries.get(keyOf(a.userId))?.output)).toBe(before);
  });

  it("keeps the approval when the same text or only a note is sent", async () => {
    const a = await approved();
    const same = await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", text: `  ${TEXT}  ` } }));
    expect(same.saved?.status).toBe("approved");
    const noted = await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", note: "Post on Tuesday morning", kind: "ad" } }));
    expect(noted.saved?.status).toBe("approved");
    const stored = async () => (await must(a.run({ action: "get", campaign: { id: "camp" } }))).campaign?.creatives[0];
    expect(await stored()).toMatchObject({ id: "c1", kind: "ad", note: "Post on Tuesday morning", status: "approved", text: TEXT });
    const cleared = await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", note: "" } }));
    expect(cleared.saved?.status).toBe("approved");
    expect(await stored()).not.toHaveProperty("note");
    // The same words with no id find the creative instead of making a second one.
    const found = await must(a.run({ action: "creative", creative: { campaign: "camp", text: TEXT } }));
    expect(found.saved).toEqual({ type: "creative", id: "camp/c1", status: "approved" });
    expect(found.campaigns?.[0].creatives).toEqual({ approved: 1 });
  });

  it("says a changed draft is still a draft", async () => {
    const a = await account();
    await must(a.run({ action: "campaign", campaign: { id: "camp", channel: "x", name: "Camp" } }));
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", text: TEXT } }));
    const changed = await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", text: NEW_TEXT } }));
    expect(changed.message).toBe("Saved the new text of camp/c1, still a draft.");
  });
});

// ---------------------------------------------------------------------------

describe("numbers", () => {
  it("adds the rows up and derives each ratio from the totals", async () => {
    const a = await account();
    await live(a.run, "camp");
    await must(a.run({ action: "result", result: { campaign: "camp", date: date(-1), spend: 60, impressions: 6000, clicks: 120, signups: 6, paid: 2, revenue: 60 } }));
    const read = await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: 40, impressions: 4000, clicks: 80, signups: 4, paid: 2, revenue: 60 } }));
    const expected = {
      spend: 100,
      impressions: 10_000,
      clicks: 200,
      signups: 10,
      paid: 4,
      revenue: 120,
      ctr: 0.02,
      cost_per_click: 0.5,
      cost_per_signup: 10,
      cost_per_paying: 25,
      payback_months: 0.83,
    };
    expect(read.numbers?.totals).toEqual(expected);
    expect(read.numbers?.campaigns).toEqual([{ id: "camp", ...expected }]);
    expect(read.campaigns?.[0]).toMatchObject({ totals: { spend: 100, clicks: 200, signups: 10, paid: 4 }, last_result: date(0) });
    expect(read.saved).toEqual({ type: "result", id: `camp ${date(0)}` });
  });

  it("leaves out every ratio whose denominator is zero", async () => {
    const a = await account();
    await live(a.run, "camp");
    const bare = ["clicks", "impressions", "paid", "revenue", "signups", "spend"];
    const keys = (result: MarketingResult): string[] => Object.keys(result.numbers?.totals ?? {}).sort();

    expect(keys(await must(a.run({ action: "get" })))).toEqual(bare);
    expect(keys(await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: 25 } })))).toEqual(bare);
    // Clicks only: a cost per click, nothing else.
    const clicks = await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: 25, clicks: 10 } }));
    expect(keys(clicks)).toEqual([...bare, "cost_per_click"].sort());
    // Impressions with no clicks: a click rate of zero, and no cost per click.
    const shown = await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: 25, impressions: 300 } }));
    expect(keys(shown)).toEqual([...bare, "ctr"].sort());
    expect(shown.numbers?.totals.ctr).toBe(0);
    const signups = await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: 25, impressions: 300, clicks: 1, signups: 2 } }));
    expect(keys(signups)).toEqual([...bare, "ctr", "cost_per_click", "cost_per_signup"].sort());
    expect(signups.numbers?.totals).toMatchObject({ ctr: 0.0033, cost_per_click: 25, cost_per_signup: 12.5 });
    const paid = await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: 25, signups: 2, paid: 1 } }));
    expect(keys(paid)).toEqual([...bare, "cost_per_signup", "cost_per_paying", "payback_months"].sort());
    for (const row of paid.numbers?.campaigns ?? []) for (const value of Object.values(row)) expect(value === row.id || Number.isFinite(value)).toBe(true);
  });

  it("gives payback only when the plan has a price above zero", async () => {
    const noPrice = without(BASE_PLAN, "price");
    for (const plan of [noPrice, { ...BASE_PLAN, price: 0 }]) {
      const a = await account(plan);
      await live(a.run, "camp");
      const read = await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: 90, clicks: 50, signups: 9, paid: 3 } }));
      expect(read.numbers?.totals.cost_per_paying).toBe(30);
      expect(read.numbers?.totals).not.toHaveProperty("payback_months");
    }
    const a = await account({ ...BASE_PLAN, price: 7 });
    await live(a.run, "camp");
    const read = await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: 90, clicks: 50, signups: 9, paid: 3 } }));
    expect(read.numbers?.totals.payback_months).toBe(4.29);
  });

  it("replaces the row when the same campaign, creative and date are logged again", async () => {
    const a = await account();
    await live(a.run, "camp");
    const first = await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: 10, clicks: 20 } }));
    expect(first.message).toBe(`Logged the result row for camp ${date(0)}.`);
    const second = await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: 12, clicks: 25, signups: 1 } }));
    expect(second.message).toBe(`Replaced the result row for camp ${date(0)}.`);
    expect(second.numbers?.totals).toMatchObject({ spend: 12, clicks: 25, signups: 1 });

    await must(a.run({ action: "result", result: { campaign: "camp", creative: "c1", date: date(-1), spend: 5, clicks: 4 } }));
    const again = await must(a.run({ action: "result", result: { campaign: "camp", creative: "camp/c1", date: date(-1), spend: 6, clicks: 5 } }));
    expect(again.saved).toEqual({ type: "result", id: `camp/c1 ${date(-1)}` });
    expect(again.message).toMatch(/^Replaced/);
    expect(again.numbers?.totals).toMatchObject({ spend: 18, clicks: 30 });
    expect((await marketingProject(a.store, a.userId))?.campaigns[0].results).toHaveLength(2);
  });

  it("never counts a day twice when the campaign and its creatives are both logged", async () => {
    const a = await account();
    await live(a.run, "camp");
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c2", text: "A second post about field notes." } }));
    await must(a.run({ action: "result", result: { campaign: "camp", creative: "c1", date: date(0), spend: 30, clicks: 10 } }));
    const perCreative = await must(a.run({ action: "result", result: { campaign: "camp", creative: "c2", date: date(0), spend: 25, clicks: 5 } }));
    expect(perCreative.numbers?.totals).toMatchObject({ spend: 55, clicks: 15 });
    // The whole campaign row wins for what it states. The creative rows fill in what it leaves out.
    const whole = await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: 50 } }));
    expect(whole.numbers?.totals).toMatchObject({ spend: 50, clicks: 15 });
  });

  it("adds campaigns up into the totals and rounds money to cents", async () => {
    const a = await account();
    await live(a.run, "one");
    await live(a.run, "two");
    await must(a.run({ action: "result", result: { campaign: "one", date: date(0), spend: 10.004, clicks: 3, impressions: 9 } }));
    const read = await must(a.run({ action: "result", result: { campaign: "two", date: date(0), spend: 0.105, clicks: 1 } }));
    expect(read.numbers?.campaigns.map((row) => [row.id, row.spend])).toEqual([["one", 10], ["two", 0.11]]);
    expect(read.numbers?.totals).toMatchObject({ spend: 10.11, clicks: 4, impressions: 9, ctr: 0.4444, cost_per_click: 2.53 });
  });

  it("says so when numbers are logged for a campaign that is not marked live", async () => {
    const a = await account();
    await must(a.run({ action: "campaign", campaign: { id: "camp", channel: "x", name: "Camp" } }));
    const logged = await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: 5 } }));
    expect(logged.message).toBe(`Logged the result row for camp ${date(0)}, and the campaign is still marked draft, so set its status if it is running.`);
    expect(logged.decisions).toEqual([]);
  });
});

// ---------------------------------------------------------------------------

describe("decisions", () => {
  type Row = Partial<Record<"spend" | "impressions" | "clicks" | "signups" | "paid" | "revenue", number>>;

  async function decide(rows: Row | Row[], options: { plan?: Record<string, unknown>; campaign?: Record<string, unknown>; paused?: boolean } = {}) {
    const a = await account(options.plan ?? BASE_PLAN);
    await live(a.run, "camp", options.campaign ?? {});
    for (const [index, row] of [rows].flat().entries()) {
      await must(a.run({ action: "result", result: { campaign: "camp", date: date(-index), ...row } }));
    }
    if (options.paused) await must(a.run({ action: "campaign", campaign: { id: "camp", status: "paused" } }));
    const read = await must(a.run({ action: "get" }));
    expect(read.decisions).toHaveLength(1);
    const decision = read.decisions![0];
    expectOneSentence(decision.reason);
    expect(decision.campaign).toBe("camp");
    for (const value of Object.values(decision.numbers)) expect(Number.isFinite(value)).toBe(true);
    return { decision, read };
  }

  it("decides only for live and paused campaigns", async () => {
    const a = await account();
    for (const status of ["draft", "ready", "done"]) {
      await must(a.run({ action: "campaign", campaign: { id: status, channel: "email", name: status, status } }));
      await must(a.run({ action: "result", result: { campaign: status, date: date(0), spend: 80, clicks: 90 } }));
    }
    expect((await must(a.run({ action: "get" }))).decisions).toEqual([]);
    await live(a.run, "running");
    await live(a.run, "stopped");
    await must(a.run({ action: "campaign", campaign: { id: "stopped", status: "paused" } }));
    const read = await must(a.run({ action: "get" }));
    expect(read.decisions?.map((decision) => [decision.campaign, decision.status])).toEqual([["running", "live"], ["stopped", "paused"]]);
  });

  it("collects when nothing is logged or there is too little to judge", async () => {
    const none = await decide([]);
    expect(none.decision).toEqual({ campaign: "camp", status: "live", action: "collect", reason: "No results are logged yet, so there is nothing to judge.", numbers: {} });

    const few = await decide({ clicks: 10, spend: 12 });
    expect(few.decision).toMatchObject({ action: "collect", numbers: { clicks: 10, spend: 12, min_clicks: 40, pause_spend: 60 } });
    expect(few.decision.reason).toBe("10 clicks and $12 spent are under the 40 click and $60 lines, so keep the budget flat and collect more.");
    expect((await decide({ clicks: 39, spend: 59.99 })).decision.action).toBe("collect");
  });

  it("pauses at the spend line with no signups, and past the signup cost line", async () => {
    const spent = await decide({ clicks: 30, spend: 60 });
    expect(spent.decision).toMatchObject({ action: "pause", numbers: { spend: 60, signups: 0, pause_spend: 60 } });
    expect(spent.decision.reason).toBe("$60 spent with no signups is at or over the $60 line.");

    const costly = await decide({ clicks: 100, spend: 110, signups: 2 });
    expect(costly.decision).toMatchObject({ action: "pause", numbers: { cost_per_signup: 55, signup_cost_target: 20, pause_line: 50 } });
    expect(costly.decision.reason).toBe("Cost per signup $55 is over the pause line of $50, 2.5 times the $20 target.");
    // Exactly on the pause line is not past it.
    expect((await decide({ clicks: 100, spend: 100, signups: 2 })).decision.action).toBe("hold");
  });

  it("reviews when clicks do not turn into signups or the rows do not line up", async () => {
    const page = await decide({ clicks: 80, spend: 40 });
    expect(page.decision).toMatchObject({ action: "review", numbers: { clicks: 80, signups: 0, review_clicks: 60 } });
    expect(page.decision.reason).toBe("80 clicks and no signups point at the landing page or the link, so check both before spending more.");

    expect((await decide({ clicks: 50, spend: 20, signups: 1, paid: 3 })).decision).toMatchObject({ action: "review", numbers: { paid: 3, signups: 1 } });
    expect((await decide({ clicks: 5, spend: 10, signups: 9 })).decision).toMatchObject({ action: "review", numbers: { signups: 9, clicks: 5 } });
    const impressions = await decide([{ impressions: 10, clicks: 5 }, { clicks: 50 }]);
    expect(impressions.decision).toMatchObject({ action: "review", numbers: { clicks: 55, impressions: 10 } });
  });

  it("holds between the lines", async () => {
    const quiet = await decide({ clicks: 45, spend: 30 });
    expect(quiet.decision).toMatchObject({ action: "hold" });
    expect(quiet.decision.reason).toBe("45 clicks and no signups yet, so hold the budget and watch the next rows.");

    const dear = await decide({ clicks: 100, spend: 90, signups: 3 });
    expect(dear.decision).toMatchObject({ action: "hold", numbers: { cost_per_signup: 30, signup_cost_target: 20, pause_line: 50 } });
    expect(dear.decision.reason).toContain("above the $20 target but under the pause line of $50");

    const early = await decide({ clicks: 100, spend: 40, signups: 4, paid: 1 });
    expect(early.decision).toMatchObject({ action: "hold", numbers: { cost_per_signup: 10, paid: 1, min_paying: 2 } });
    expect(early.decision.reason).toBe("Cost per signup $10 is on target, but 1 paying account is too few to scale on.");

    const slow = await decide({ clicks: 200, spend: 140, signups: 10, paid: 2 });
    expect(slow.decision).toMatchObject({ action: "hold", numbers: { paid: 2, cost_per_paying: 70, payback_months: 2.33, paying_cost_target: 60, payback_target: 3 } });
    expect(slow.decision.reason).toBe("2 paying accounts at $70 each repay in 2.33 months, outside the $60 and 3 months lines, so hold the budget.");

    const noPrice = without(BASE_PLAN, "price");
    const unpriced = await decide({ clicks: 200, spend: 100, signups: 10, paid: 2 }, { plan: noPrice });
    expect(unpriced.decision.action).toBe("hold");
    expect(unpriced.decision.reason).toContain("the plan has no price, so payback cannot be judged until plan.price is saved");
  });

  it("scales only with two paying accounts inside both lines, by a quarter at most", async () => {
    const good = { clicks: 200, spend: 100, signups: 10, paid: 2 };
    const scaled = await decide(good, { campaign: { budget_daily: 20 } });
    expect(scaled.decision).toMatchObject({
      action: "scale",
      suggested_budget_daily: 25,
      numbers: { paid: 2, cost_per_paying: 50, payback_months: 1.67, paying_cost_target: 60, payback_target: 3, budget_daily: 20 },
    });
    expect(scaled.decision.reason).toBe(
      "2 paying accounts at $50 each repay in 1.67 months, inside the $60 and 3 months lines, so the daily budget can rise from $20 to $25 with the user's approval.",
    );
    const asked = ranked(scaled.read, 9);
    expect(asked).toEqual([{ do: "Ask the user whether campaign camp gets a higher daily budget, $25 at most.", why: scaled.decision.reason, who: "user" }]);

    const noBudget = await decide(good);
    expect(noBudget.decision.action).toBe("scale");
    expect(noBudget.decision).not.toHaveProperty("suggested_budget_daily");
    expect(noBudget.decision.reason).toContain("can rise by up to 25 percent with the user's approval");

    // One paying account is never enough, however cheap.
    expect((await decide({ clicks: 200, spend: 20, signups: 10, paid: 1 }, { campaign: { budget_daily: 20 } })).decision.action).toBe("hold");
  });

  it("holds a scale that would pass the channel's daily budget", async () => {
    const plan = { ...BASE_PLAN, channels: [{ name: "x", budget_daily: 22, budget_total: 2000 }] };
    const capped = await decide({ clicks: 200, spend: 100, signups: 10, paid: 2 }, { plan, campaign: { budget_daily: 20 } });
    expect(capped.decision).toMatchObject({ action: "hold", numbers: { budget_daily: 20, channel_room_daily: 22 } });
    expect(capped.decision).not.toHaveProperty("suggested_budget_daily");
    expect(capped.decision.reason).toContain("a rise to $25 a day would pass the $22 a day the plan leaves this campaign on x");
    expect(ranked(capped.read, 9)).toEqual([]);

    // Another campaign on the channel takes its share of the room.
    const a = await account({ ...BASE_PLAN, channels: [{ name: "x", budget_daily: 40, budget_total: 2000 }] });
    await live(a.run, "one", { budget_daily: 20 });
    await live(a.run, "two", { budget_daily: 18 });
    const read = await must(a.run({ action: "result", result: { campaign: "one", date: date(0), clicks: 200, spend: 100, signups: 10, paid: 2 } }));
    expect(read.decisions?.[0]).toMatchObject({ campaign: "one", action: "hold", numbers: { channel_room_daily: 22 } });
  });

  it("pauses when the total budget is spent, whatever the other numbers say", async () => {
    const spent = await decide({ clicks: 200, spend: 100, signups: 20, paid: 5 }, { campaign: { budget_total: 100 } });
    expect(spent.decision).toMatchObject({ action: "pause", numbers: { spend: 100, budget_total: 100 } });
    expect(spent.decision.reason).toBe("The total budget of $100 is spent, so stop here until the user approves more.");
  });

  it("holds a campaign with no spend logged instead of calling it a cheap one to scale", async () => {
    const a = await account();
    await live(a.run, "camp", { budget_daily: 10 });
    const read = await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), clicks: 500, signups: 20, paid: 4 } }));
    expect(read.decisions?.[0]).toMatchObject({ action: "hold", numbers: { signups: 20, paid: 4, spend: 0 } });
    expect(read.decisions?.[0].reason).toBe("20 signups and 4 paying accounts came in with no spend logged, so keep going and log the spend if any of it was paid for.");
    expect(ranked(read, 9)).toEqual([]);
  });

  it("asks to pause a campaign that spends against a total budget of zero", async () => {
    const a = await account();
    await live(a.run, "camp", { budget_total: 0 });
    expect((await must(a.run({ action: "get" }))).decisions?.[0].action).toBe("collect");
    const read = await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: 5, clicks: 3 } }));
    expect(read.decisions?.[0]).toMatchObject({ action: "pause", numbers: { spend: 5, budget_total: 0 } });
    expect(ranks(read)).toEqual([6]);
    expect(JSON.stringify(read)).not.toMatch(/Infinity|NaN|null/);
  });

  it("marks the decision of a paused campaign as paused and does not ask to pause it again", async () => {
    const paused = await decide({ clicks: 30, spend: 60 }, { paused: true });
    expect(paused.decision).toMatchObject({ status: "paused", action: "pause" });
    expect(ranked(paused.read, 6)).toEqual([]);
  });

  it("takes its lines from the plan's guardrails, else from the price, else from the stated defaults", async () => {
    const row = { clicks: 50, spend: 57 };
    const priced = { ...without(BASE_PLAN, "guardrails"), price: 19 };
    // Price 19: a paying account may cost 19 times 3, a signup a third of that, and the pause line is three signups.
    const byPrice = await decide(row, { plan: priced });
    expect(byPrice.decision).toMatchObject({ action: "pause", numbers: { pause_spend: 57 } });
    expect((await decide({ clicks: 50, spend: 56 }, { plan: priced })).decision.action).toBe("hold");

    const bare = without(priced, "price");
    const byDefault = await decide({ clicks: 50, spend: 60 }, { plan: bare });
    expect(byDefault.decision).toMatchObject({ action: "pause", numbers: { pause_spend: 60 } });
    expect((await decide(row, { plan: bare })).decision.action).toBe("hold");

    const dear = await decide({ clicks: 50, spend: 299 }, { plan: { ...priced, price: 100 } });
    expect(dear.decision.action).toBe("hold");
    expect((await decide({ clicks: 50, spend: 300 }, { plan: { ...priced, price: 100 } })).decision).toMatchObject({ action: "pause", numbers: { pause_spend: 300 } });

    const own = await decide({ clicks: 50, spend: 30 }, { plan: { ...BASE_PLAN, guardrails: { signup_cost: 10 } } });
    expect(own.decision).toMatchObject({ action: "pause", numbers: { pause_spend: 30 } });
  });
});

// ---------------------------------------------------------------------------

describe("next, in ranked order", () => {
  it("ranks plan basics, drafts, approved creatives, stale results, budget and pause in that order", async () => {
    const plan = without(BASE_PLAN, "offer");
    const a = await account(plan, at(-10));
    const start = at(-10);
    await must(a.run({ action: "campaign", campaign: { id: "alpha", channel: "x", name: "Alpha", budget_total: 100 } }, start));
    await must(a.run({ action: "creative", creative: { campaign: "alpha", id: "c1", text: TEXT } }, start));
    await must(a.run({ action: "creative", creative: { campaign: "alpha", id: "c1", status: "approved", approved_text: TEXT } }, start));
    await must(a.run({ action: "creative", creative: { campaign: "alpha", id: "c2", text: "A second post about field notes." } }, start));
    await must(a.run({ action: "campaign", campaign: { id: "alpha", status: "live" } }, start));
    await must(a.run({ action: "result", result: { campaign: "alpha", date: date(-5), spend: 95, clicks: 100, signups: 10 } }, at(-5)));
    await live(a.run, "beta", {}, start);
    await must(a.run({ action: "result", result: { campaign: "beta", date: date(0), spend: 60, clicks: 50 } }));

    const read = await must(a.run({ action: "next" }));
    expect(ranks(read)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(read.next).toEqual([
      {
        do: "Save the missing plan basics for project main with action save: offer.",
        why: "Drafts and decisions rest on them, so ask the user and do not guess.",
        who: "agent",
      },
      {
        do: "Ask the user to approve 1 draft in campaign alpha: c2.",
        why: "Nothing goes live until the user has approved the exact text, and action get with campaign.id alpha shows every text.",
        who: "user",
      },
      {
        do: "Give the user approved creative c1 of campaign alpha to publish exactly as approved, then mark it live with action creative and status live.",
        why: "The text is approved and waiting, and only the user, or an assistant the user told to post, may publish it.",
        who: "agent",
      },
      {
        do: "Log results for campaign alpha with action result, using the numbers its platform reports.",
        why: `It is live and its last result row is dated ${date(-5)}, 5 days ago.`,
        who: "agent",
      },
      {
        do: "Ask the user whether campaign alpha stops at its total budget or gets more.",
        why: "$95 of $100 is spent, 95 percent.",
        who: "user",
      },
      {
        do: "Ask the user to pause campaign beta on its platform, then save status paused with action campaign.",
        why: "$60 spent with no signups is at or over the $60 line.",
        who: "user",
      },
    ]);
    // get and next are the same read.
    expect((await must(a.run({ action: "get" }))).next).toEqual(read.next);
  });

  it("ranks stale results, budget, pause, cadence, plan review and a scale in that order", async () => {
    const plan = { ...BASE_PLAN, channels: [{ name: "x", cadence_per_week: 2, budget_daily: 50, budget_total: 2000 }] };
    const a = await account(plan, at(-20));
    await live(a.run, "gamma", { budget_total: 100 }, at(-20));
    await live(a.run, "delta", { channel: "reddit", budget_daily: 10 }, at(-20));
    await must(a.run({ action: "result", result: { campaign: "gamma", date: date(-6), spend: 92, clicks: 80 } }, at(-6)));
    await must(a.run({ action: "result", result: { campaign: "delta", date: date(0), spend: 100, clicks: 200, signups: 10, paid: 2 } }));

    const read = await must(a.run({ action: "get" }));
    expect(ranks(read)).toEqual([4, 5, 6, 7, 8, 9]);
    expect(read.next?.map((line) => line.do)).toEqual([
      "Log results for campaign gamma with action result, using the numbers its platform reports.",
      "Ask the user whether campaign gamma stops at its total budget or gets more.",
      "Ask the user to pause campaign gamma on its platform, then save status paused with action campaign.",
      "Draft 2 more creatives for campaign gamma on channel x with action creative.",
      "Review the plan for project main with the user, then save it with action save, even if nothing changes.",
      "Ask the user whether campaign delta gets a higher daily budget, $12.50 at most.",
    ]);
    expect(read.next?.map((line) => line.who)).toEqual(["agent", "user", "user", "agent", "agent", "user"]);
    expect(read.next?.[3].why).toBe("The plan says 2 a week on x and 0 went live in the last 7 days.");
    expect(read.next?.[4].why).toBe("The plan was last saved 20 days ago, and a save marks it reviewed.");
  });

  it("returns at most six lines, each with what to do, why and who", async () => {
    const plan = without(BASE_PLAN, "offer");
    const a = await account(plan);
    for (let index = 1; index <= 9; index += 1) {
      await must(a.run({ action: "campaign", campaign: { id: `c${index}`, channel: "email", name: `Letter ${index}` } }));
      await must(a.run({ action: "creative", creative: { campaign: `c${index}`, text: `Letter ${index} about field notes.`, kind: "email" } }));
    }
    const read = await must(a.run({ action: "get" }));
    expect(read.next).toHaveLength(MARKETING_LIMITS.next);
    expect(ranks(read)).toEqual([1, 2, 2, 2, 2, 2]);
    for (const line of read.next ?? []) {
      expect(Object.keys(line).sort()).toEqual(["do", "who", "why"]);
      expect(["agent", "user"]).toContain(line.who);
      expect(line.do.length).toBeGreaterThan(10);
      expect(line.why.length).toBeGreaterThan(10);
    }
  });

  it("gives every rule a line before any rule gets a second, so drafts never hide a campaign to pause", async () => {
    const a = await account();
    await live(a.run, "burning");
    await must(a.run({ action: "result", result: { campaign: "burning", date: date(0), spend: 90, clicks: 90 } }));
    for (let index = 1; index <= 9; index += 1) {
      await must(a.run({ action: "campaign", campaign: { id: `c${index}`, channel: "email", name: `Letter ${index}` } }));
      await must(a.run({ action: "creative", creative: { campaign: `c${index}`, text: `Letter ${index} about field notes.` } }));
    }
    const read = await must(a.run({ action: "next" }));
    expect(ranks(read)).toEqual([2, 2, 2, 2, 2, 6]);
    expect(read.next?.at(-1)?.do).toContain("pause campaign burning");
  });

  it("does not ask for more creatives when approved ones already cover the week", async () => {
    const a = await account({ ...BASE_PLAN, channels: [{ name: "x", cadence_per_week: 1 }] });
    await must(a.run({ action: "campaign", campaign: { id: "camp", channel: "x", name: "Camp" } }));
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", text: TEXT } }));
    expect(ranks(await must(a.run({ action: "next" })))).toEqual([2, 7]);
    expect(ranks(await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "approved", approved_text: TEXT } })))).toEqual([3]);
  });

  it("gives a campaign that comes back after a pause the same days before it asks for numbers", async () => {
    const a = await account(BASE_PLAN, at(-9));
    await live(a.run, "camp", {}, at(-40));
    await must(a.run({ action: "result", result: { campaign: "camp", date: date(-30), spend: 5, clicks: 5 } }, at(-30)));
    await must(a.run({ action: "campaign", campaign: { id: "camp", status: "paused" } }, at(-29)));
    await must(a.run({ action: "campaign", campaign: { id: "camp", status: "live" } }, at(-1)));
    expect(ranked(await must(a.run({ action: "next" })), 4)).toEqual([]);
    expect(ranked(await must(a.run({ action: "next" }, at(2))), 4)[0].why).toBe(`It is live and its last result row is dated ${date(-30)}, 32 days ago.`);
  });

  it("rule 1: names the missing basics and stops once they are saved", async () => {
    const a = await account({ product: "A product with nothing else saved" });
    const bare = await must(a.run({ action: "get" }));
    expect(ranked(bare, 1).map((line) => line.do)).toEqual(["Save the missing plan basics for project main with action save: audience, offer, goal, price, channels."]);
    expect(ranks(bare)).toEqual([1, 10]);
    const full = await must(a.run({ action: "save", plan: without(BASE_PLAN, "product") }));
    expect(ranked(full, 1)).toEqual([]);
    // A price of zero is a price: nothing is missing for a free product.
    const b = await account({ ...BASE_PLAN, price: 0 });
    expect(ranked(await must(b.run({ action: "get" })), 1)).toEqual([]);
  });

  it("rule 2: asks for approval campaign by campaign, live campaigns first, and skips finished ones", async () => {
    const a = await account();
    for (const id of ["later", "done"]) {
      await must(a.run({ action: "campaign", campaign: { id, channel: "email", name: id } }));
      for (let index = 1; index <= 6; index += 1) {
        await must(a.run({ action: "creative", creative: { campaign: id, id: `d${index}`, text: `Draft ${index} for ${id}.`, kind: "email" } }));
      }
    }
    await must(a.run({ action: "campaign", campaign: { id: "done", status: "done" } }));
    await live(a.run, "running");
    await must(a.run({ action: "creative", creative: { campaign: "running", id: "c2", text: "A second post about field notes." } }));
    const read = await must(a.run({ action: "get" }));
    expect(ranked(read, 2).map((line) => line.do)).toEqual([
      "Ask the user to approve 1 draft in campaign running: c2.",
      "Ask the user to approve 6 drafts in campaign later: d1, d2, d3, d4 and 2 more.",
    ]);
    expect(read.waiting_on_user?.map((item) => item.id)).toEqual(["running/c2", "later/d1", "later/d2", "later/d3", "later/d4"]);
    expect(read.waiting_more).toBe(2);
  });

  it("rule 3: asks to post approved creatives, but not in a paused or finished campaign", async () => {
    const a = await account();
    for (const id of ["open", "held", "over"]) {
      await must(a.run({ action: "campaign", campaign: { id, channel: "email", name: id } }));
      for (const creative of ["c1", "c2"]) {
        const text = `Letter ${creative} for ${id}.`;
        await must(a.run({ action: "creative", creative: { campaign: id, id: creative, text, kind: "email" } }));
        await must(a.run({ action: "creative", creative: { campaign: id, id: creative, status: "approved", approved_text: text } }));
      }
    }
    await must(a.run({ action: "campaign", campaign: { id: "held", status: "paused" } }));
    await must(a.run({ action: "campaign", campaign: { id: "over", status: "done" } }));
    const read = await must(a.run({ action: "get" }));
    expect(ranked(read, 3).map((line) => line.do)).toEqual([
      "Give the user approved creatives c1, c2 of campaign open to publish exactly as approved, then mark each live with action creative and status live.",
    ]);
  });

  it("rule 4: asks for numbers after three days, and not from a campaign that just went live", async () => {
    const a = await account();
    await live(a.run, "camp");
    expect(ranked(await must(a.run({ action: "get" })), 4)).toEqual([]);
    expect(ranked(await must(a.run({ action: "get" }, at(2))), 4)).toEqual([]);
    expect(ranked(await must(a.run({ action: "get" }, at(3))), 4)).toEqual([
      {
        do: "Log results for campaign camp with action result, using the numbers its platform reports.",
        why: `It has been live since ${date(0)} and has no result rows yet.`,
        who: "agent",
      },
    ]);

    await must(a.run({ action: "result", result: { campaign: "camp", date: date(2), spend: 4, clicks: 9 } }, at(3)));
    expect(ranked(await must(a.run({ action: "get" }, at(3))), 4)).toEqual([]);
    expect(ranked(await must(a.run({ action: "get" }, at(4))), 4)).toEqual([]);
    expect(ranked(await must(a.run({ action: "get" }, at(5))), 4).map((line) => line.why)).toEqual([
      `It is live and its last result row is dated ${date(2)}, 3 days ago.`,
    ]);

    // Paused and finished campaigns are not asked.
    await must(a.run({ action: "campaign", campaign: { id: "camp", status: "paused" } }, at(5)));
    expect(ranked(await must(a.run({ action: "get" }, at(20))), 4)).toEqual([]);

    // A campaign set live with action campaign gets the same days of grace.
    const b = await account();
    await must(b.run({ action: "campaign", campaign: { id: "camp", channel: "x", name: "Camp" } }));
    await must(b.run({ action: "creative", creative: { campaign: "camp", id: "c1", text: TEXT } }));
    await must(b.run({ action: "creative", creative: { campaign: "camp", id: "c1", status: "approved", approved_text: TEXT } }));
    await must(b.run({ action: "campaign", campaign: { id: "camp", status: "live" } }, at(1)));
    expect(ranked(await must(b.run({ action: "get" }, at(3))), 4)).toEqual([]);
    expect(ranked(await must(b.run({ action: "get" }, at(4))), 4).map((line) => line.why)).toEqual([
      `It has been live since ${date(1)} and has no result rows yet.`,
    ]);
  });

  it("asks nothing about a paused campaign", async () => {
    const a = await account(BASE_PLAN, at(-10));
    await live(a.run, "stopped", { budget_daily: 20, budget_total: 100 }, at(-10));
    await must(a.run({ action: "result", result: { campaign: "stopped", date: date(-8), spend: 95, clicks: 200, signups: 10, paid: 2 } }, at(-8)));
    await must(a.run({ action: "campaign", campaign: { id: "empty", channel: "email", name: "Empty" } }, at(-8)));
    // Live: stale numbers, a budget nearly spent, a rise the numbers support, and a campaign with nothing in it.
    expect(ranks(await must(a.run({ action: "get" })))).toEqual([4, 5, 9, 11]);

    await must(a.run({ action: "campaign", campaign: { id: "stopped", status: "paused" } }));
    await must(a.run({ action: "campaign", campaign: { id: "empty", status: "paused" } }));
    const paused = await must(a.run({ action: "get" }));
    // A paused campaign is still judged, so the user can see why it could come back. It is not asked about.
    expect(paused.decisions).toMatchObject([
      { campaign: "stopped", status: "paused", action: "scale", suggested_budget_daily: 25 },
      { campaign: "empty", status: "paused", action: "collect" },
    ]);
    expect(paused.next).toEqual([]);
    expect((await must(a.run({ action: "export" }))).markdown).toContain("## Next\n\nNothing is due.");
  });

  it("rule 5: asks about the budget from 90 percent of the total", async () => {
    const a = await account();
    await live(a.run, "camp", { budget_total: 100 });
    const under = await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: 89.99, clicks: 100, signups: 9 } }));
    expect(ranked(under, 5)).toEqual([]);
    const at90 = await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: 90, clicks: 100, signups: 9 } }));
    expect(ranked(at90, 5)).toEqual([
      { do: "Ask the user whether campaign camp stops at its total budget or gets more.", why: "$90 of $100 is spent, 90 percent.", who: "user" },
    ]);
  });

  it("rule 6: asks to pause or review, and asks about a spent budget once, not twice", async () => {
    const a = await account();
    await live(a.run, "spent", { budget_total: 100 });
    await live(a.run, "odd");
    await must(a.run({ action: "result", result: { campaign: "spent", date: date(0), spend: 100, clicks: 200, signups: 20 } }));
    const read = await must(a.run({ action: "result", result: { campaign: "odd", date: date(0), spend: 20, clicks: 50, signups: 1, paid: 3 } }));
    expect(read.decisions?.map((decision) => [decision.campaign, decision.action])).toEqual([["spent", "pause"], ["odd", "review"]]);
    expect(ranked(read, 5).map((line) => line.do)).toEqual(["Ask the user whether campaign spent stops at its total budget or gets more."]);
    expect(ranked(read, 6)).toEqual([
      {
        do: "Review campaign odd before more is spent on it.",
        why: "3 paying accounts against 1 signup do not line up, so check the logged rows before any budget change.",
        who: "agent",
      },
    ]);
  });

  it("rule 7: counts the creatives that went live in the last seven days against the weekly cadence", async () => {
    const plan = { ...BASE_PLAN, channels: [{ name: "x", cadence_per_week: 2, budget_daily: 50, budget_total: 2000 }, { name: "email", cadence_per_week: 0 }] };
    const lines = (result: MarketingResult): string[] => ranked(result, 7).map((line) => line.do);

    // No campaign on the channel yet.
    const a = await account(plan);
    expect(lines(await must(a.run({ action: "get" })))).toEqual(["Create a campaign on channel x with action campaign, then draft 2 creatives for it."]);

    // A campaign with nothing in it, then with drafts that only need to go live.
    await must(a.run({ action: "campaign", campaign: { id: "camp", channel: "twitter", name: "Camp" } }));
    expect(lines(await must(a.run({ action: "get" })))).toEqual(["Draft 2 more creatives for campaign camp on channel x with action creative."]);
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "d1", text: "First draft about field notes." } }));
    expect(lines(await must(a.run({ action: "get" })))).toEqual(["Draft 1 more creative for campaign camp on channel x with action creative."]);
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "d2", text: "Second draft about field notes." } }));
    const waiting = await must(a.run({ action: "get" }));
    expect(lines(waiting)).toEqual(["Get 2 drafts approved and live on channel x this week, starting with camp/d1."]);
    expect(ranked(waiting, 7)[0].why).toBe("The plan says 2 a week on x and 0 went live in the last 7 days.");

    // One goes live: one short. Both live inside the week: nothing to say.
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "d1", status: "live", approved_text: "First draft about field notes." } }, at(-3)));
    const one = await must(a.run({ action: "get" }));
    expect(lines(one)).toEqual(["Get 1 draft approved and live on channel x this week, starting with camp/d2."]);
    expect(ranked(one, 7)[0].why).toBe("The plan says 2 a week on x and 1 went live in the last 7 days.");
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "d2", status: "live", approved_text: "Second draft about field notes." } }, at(-6)));
    expect(lines(await must(a.run({ action: "get" })))).toEqual([]);

    // Seven days on, both are outside the window.
    expect(lines(await must(a.run({ action: "get" }, at(1))))).toEqual(["Draft 1 more creative for campaign camp on channel x with action creative."]);
    expect(lines(await must(a.run({ action: "get" }, at(4))))).toEqual(["Draft 2 more creatives for campaign camp on channel x with action creative."]);

    // A channel the user paused is left alone. One whose campaigns are all finished needs a new campaign.
    await must(a.run({ action: "campaign", campaign: { id: "camp", status: "paused" } }, at(4)));
    expect(lines(await must(a.run({ action: "get" }, at(4))))).toEqual([]);
    await must(a.run({ action: "campaign", campaign: { id: "camp", status: "done" } }, at(4)));
    expect(lines(await must(a.run({ action: "get" }, at(4))))).toEqual(["Create a campaign on channel x with action campaign, then draft 2 creatives for it."]);
  });

  it("rule 8: asks for a plan review after fourteen days, and a save answers it", async () => {
    const a = await account(BASE_PLAN, at(-14));
    expect(ranked(await must(a.run({ action: "get" }, at(-1))), 8)).toEqual([]);
    const due = await must(a.run({ action: "get" }));
    expect(ranked(due, 8)).toEqual([
      {
        do: "Review the plan for project main with the user, then save it with action save, even if nothing changes.",
        why: "The plan was last saved 14 days ago, and a save marks it reviewed.",
        who: "agent",
      },
    ]);
    // A campaign write does not count as a plan review.
    const campaign = await must(a.run({ action: "campaign", campaign: { channel: "email", name: "Welcome" } }));
    expect(ranked(campaign, 8)).toHaveLength(1);
    const saved = await must(a.run({ action: "save", plan: { product: BASE_PLAN.product } }));
    expect(ranked(saved, 8)).toEqual([]);
    expect(saved.plan?.updated).toBe(NOW.toISOString());
  });

  it("after the ranked rules: the first campaign, then a first creative for each empty campaign", async () => {
    const a = await account();
    const empty = await must(a.run({ action: "get" }));
    expect(empty.next).toEqual([
      {
        do: "Create the first campaign for project main with action campaign: channel and name.",
        why: "The plan has no campaign yet, so there is nothing to draft against.",
        who: "agent",
      },
    ]);
    const one = await must(a.run({ action: "campaign", campaign: { channel: "email", name: "Welcome" } }));
    expect(one.next).toEqual([{ do: "Draft a creative for campaign welcome with action creative.", why: "The campaign has no creative yet.", who: "agent" }]);
    const drafted = await must(a.run({ action: "creative", creative: { campaign: "welcome", text: "Welcome to field notes.", kind: "email" } }));
    expect(ranks(drafted)).toEqual([2]);
  });

  it("names the campaign, the creative or the project every line is about", async () => {
    const plan = without(BASE_PLAN, "offer");
    const a = await account({ ...plan, channels: [{ name: "x", cadence_per_week: 3 }] }, at(-30));
    await live(a.run, "alpha", { budget_total: 50 }, at(-30));
    await must(a.run({ action: "creative", creative: { campaign: "alpha", id: "c2", text: "A second post about field notes." } }, at(-30)));
    await must(a.run({ action: "result", result: { campaign: "alpha", date: date(-9), spend: 49, clicks: 70 } }, at(-9)));
    for (const when of [at(-30), at(-9), NOW, at(40)]) {
      const read = await must(a.run({ action: "get" }, when));
      for (const line of read.next ?? []) expect(line.do, line.do).toMatch(/campaign alpha|alpha\/c\d|project main|channel x/);
      const order = ranks(read);
      expect(order).toEqual([...order].sort((left, right) => left - right));
      expect(order.every((value) => value > 0)).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------

describe("waiting_on_user", () => {
  it("lists every draft as an id and the exact text to approve, five at most, with a count of the rest", async () => {
    const a = await account();
    await must(a.run({ action: "campaign", campaign: { id: "camp", channel: "linkedin", name: "Camp" } }));
    const texts = Array.from({ length: 7 }, (_, index) => `Post ${index + 1}: "notes" that\nsurvive a dead battery.`);
    for (const [index, text] of texts.entries()) {
      await must(a.run({ action: "creative", creative: { campaign: "camp", id: `p${index + 1}`, text, kind: index === 0 ? "video_script" : "post" } }));
    }
    const read = await must(a.run({ action: "get" }));
    expect(read.waiting_on_user).toHaveLength(5);
    expect(read.waiting_more).toBe(2);
    for (const [index, item] of (read.waiting_on_user ?? []).entries()) {
      expect(Object.keys(item).sort()).toEqual(["id", "what"]);
      expect(item.id).toBe(`camp/p${index + 1}`);
      expect(item.what.endsWith(`: "${texts[index]}"`)).toBe(true);
    }
    expect(read.waiting_on_user?.[0].what).toMatch(/^Approve the exact text of this video script for linkedin: /);
    expect(read.waiting_on_user?.[1].what).toMatch(/^Approve the exact text of this post for linkedin: /);

    // Approving, rejecting or finishing takes a draft off the list.
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "p1", status: "approved", approved_text: texts[0] } }));
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "p2", status: "rejected" } }));
    const fewer = await must(a.run({ action: "get" }));
    expect(fewer.waiting_on_user?.map((item) => item.id)).toEqual(["camp/p3", "camp/p4", "camp/p5", "camp/p6", "camp/p7"]);
    expect(fewer.waiting_more).toBe(0);
    const done = await must(a.run({ action: "campaign", campaign: { id: "camp", status: "done" } }));
    expect(done).toMatchObject({ waiting_on_user: [], waiting_more: 0 });
  });
});

// ---------------------------------------------------------------------------

describe("checks on a creative write", () => {
  const LINK = "https://example.com/notes?utm_source=x&utm_medium=social&utm_campaign=spring";

  async function checked(creative: Record<string, unknown>, campaign: Record<string, unknown> = {}, plan: Record<string, unknown> = BASE_PLAN) {
    const a = await account(plan);
    await must(
      a.run({
        action: "campaign",
        campaign: {
          id: "camp",
          channel: "x",
          name: "Camp",
          landing_url: "https://example.com/notes",
          utm: { source: "x", medium: "social", campaign: "spring" },
          ...campaign,
        },
      }),
    );
    const result = await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c1", ...creative } }));
    // Every finding is a warning: the creative is saved as a draft either way.
    expect(result.saved).toEqual({ type: "creative", id: "camp/c1", status: "draft" });
    return result.checks ?? [];
  }
  const kinds = (checks: { check: string }[]): string[] => checks.map((check) => check.check);

  it("finds nothing in a clean post, and reports only on a creative write", async () => {
    expect(await checked({ text: `Field notes that sync when you are back online. 14 day free trial. ${LINK}` })).toEqual([]);
    const a = await account();
    expect(await must(a.run({ action: "get" }))).not.toHaveProperty("checks");
    expect(await must(a.run({ action: "save", plan: { price: 31 } }))).not.toHaveProperty("checks");
    expect(await must(a.run({ action: "campaign", campaign: { channel: "x", name: "Camp" } }))).not.toHaveProperty("checks");
  });

  it("measures an X post the way X counts it", async () => {
    expect(await checked({ text: "a".repeat(280) })).toEqual([]);
    expect(await checked({ text: "a".repeat(281) })).toEqual([{ check: "length", finding: "The text counts 281 characters on x, over the limit of 280." }]);
    // A link counts as 23 whatever its length, and an emoji counts as two.
    expect(await checked({ text: `${"a".repeat(256)} ${LINK}` })).toEqual([]);
    expect(kinds(await checked({ text: `${"a".repeat(257)} ${LINK}` }))).toEqual(["length"]);
    expect(await checked({ text: `${"a".repeat(278)}\u{1F642}` })).toEqual([]);
    expect(kinds(await checked({ text: `${"a".repeat(279)}\u{1F642}` }))).toEqual(["length"]);
    // Characters outside the Latin ranges count as two.
    expect(await checked({ text: "\u6f22".repeat(140) })).toEqual([]);
    expect(kinds(await checked({ text: "\u6f22".repeat(141) }))).toEqual(["length"]);
    // A video script is not a post, so the post limit does not apply to it.
    expect(await checked({ text: "a".repeat(900), kind: "video_script" })).toEqual([]);
  });

  it("reads each channel by its own limits", async () => {
    const google = await checked({ text: `Notes for site engineers\n${"d".repeat(90)}\n${"e".repeat(91)}`, kind: "ad" }, { channel: "google" });
    expect(google).toEqual([{ check: "length", finding: "Line 3 is 91 characters, over the 90 a description takes on google_search." }]);

    const reddit = await checked({ text: `${"t".repeat(301)}\nA body that fits.`, kind: "ad" }, { channel: "reddit" });
    expect(reddit).toEqual([{ check: "length", finding: "The first line is read as the title and is 301 characters, over the 300 that reddit takes." }]);
    expect(await checked({ text: `${"t".repeat(300)}\nA body that fits.` }, { channel: "reddit" })).toEqual([]);

    expect(kinds(await checked({ text: "a".repeat(601), kind: "ad" }, { channel: "linkedin" }))).toEqual(["length"]);
    expect(await checked({ text: "a".repeat(601), kind: "post" }, { channel: "linkedin" })).toEqual([]);
    expect(kinds(await checked({ text: "a".repeat(3001), kind: "post" }, { channel: "linkedin" }))).toEqual(["length"]);

    const hunt = await checked({ text: `${"t".repeat(61)}\n${"b".repeat(261)}` }, { channel: "producthunt" });
    expect(hunt.map((check) => check.finding)).toEqual([
      "The first line is read as the tagline and is 61 characters, over the 60 that product_hunt takes.",
      "The text after the first line is 261 characters, over the 260 that product_hunt takes.",
    ]);
    expect(kinds(await checked({ text: "t".repeat(81) }, { channel: "hn" }))).toEqual(["length"]);

    // No fixed limit, or a channel the table does not know: no length finding.
    expect(await checked({ text: "a".repeat(4000), kind: "email" }, { channel: "email" })).toEqual([]);
    expect(await checked({ text: "a".repeat(4000) }, { channel: "podcast" })).toEqual([]);
  });

  it("flags more than one link and a link that is not the campaign link", async () => {
    const two = await checked({ text: `Read the notes at ${LINK} and at https://example.org/other.` });
    expect(two).toEqual([{ check: "links", finding: "The text has 2 links, so keep one, the campaign link." }]);

    const wrong = await checked({ text: "Read the notes at https://example.org/page." });
    expect(wrong).toEqual([{ check: "link", finding: `No link in the text is the campaign link, so use ${LINK} or signups are not credited.` }]);
    // The landing page without its tags is not credited either.
    expect(kinds(await checked({ text: "Read the notes at https://example.com/notes" }))).toEqual(["link"]);
    // A content tag of its own is fine, and so is another page of the same site with the campaign's tags.
    expect(await checked({ text: `Read the notes at ${LINK}&utm_content=a.` })).toEqual([]);
    expect(await checked({ text: "See the prices at https://example.com/pricing?utm_source=x&utm_medium=social&utm_campaign=spring" })).toEqual([]);
    // One tag that belongs to another campaign, or another site, and the signup is credited elsewhere.
    for (const tags of [
      "utm_source=reddit&utm_medium=social&utm_campaign=spring",
      "utm_source=x&utm_medium=email&utm_campaign=spring",
      "utm_source=x&utm_medium=social&utm_campaign=autumn",
    ]) {
      expect(kinds(await checked({ text: `Read the notes at https://example.com/notes?${tags}` })), tags).toEqual(["link"]);
    }
    expect(kinds(await checked({ text: "Read https://example.org/notes?utm_source=x&utm_medium=social&utm_campaign=spring" }))).toEqual(["link"]);

    const untracked = await checked({ text: "Read the notes at https://example.com/notes" }, { utm: undefined });
    expect(untracked).toEqual([
      { check: "link", finding: "Campaign camp has no tracking link, so set landing_url and utm on it or signups from this text are not credited." },
    ]);
    // An email may carry several links.
    expect(await checked({ text: `Subject: notes\nRead ${LINK} or reply at https://example.com/help`, kind: "email" }, { channel: "email" })).toEqual([]);
  });

  it("flags more than two hashtags", async () => {
    expect(await checked({ text: "Field notes for site work #sitework #engineering" })).toEqual([]);
    expect(await checked({ text: "Field notes for site work #sitework #engineering #notes" })).toEqual([
      { check: "hashtags", finding: "The text has 3 hashtags, so keep two at most." },
    ]);
  });

  it("flags a number the plan does not back", async () => {
    const unproven = await checked({ text: "Trusted by 5,000 engineers and 40% faster." });
    expect(unproven).toEqual([{ check: "numbers", finding: "The numbers 5000, 40% are not in plan.proof or plan.offer, so add the fact there or take them out." }]);
    expect(await checked({ text: "Save 45 percent of your typing." })).toEqual([
      { check: "numbers", finding: "The number 45% is not in plan.proof or plan.offer, so add the fact there or take it out." },
    ]);

    // Backed by the proof list, the offer or the price, in either spelling.
    expect(await checked({ text: "Works offline on 2 platforms. 14 day free trial, then $30 a month." })).toEqual([]);
    const proven = { ...BASE_PLAN, proof: ["Used by 5,000 engineers", "45% less typing in our own test"] };
    expect(await checked({ text: "Used by 5000 engineers. 45 percent less typing." }, {}, proven)).toEqual([]);

    // Not claims: a year near today, a product name with a number in it, a numbered list.
    expect(await checked({ text: "New for 2027: notes that work with ISO-5 and v2.1 exports.\n1. Write\n2. Sync" })).toEqual([]);
    expect(kinds(await checked({ text: "Loved since 1999 by 2000 engineers." }))).toEqual(["numbers"]);
  });

  it("flags hype wording by the word it found", async () => {
    const hype = await checked({ text: `The ${HYPE_WORDS[0]} notes app. Simply the best.` });
    expect(hype).toEqual([{ check: "hype", finding: `Hype wording found (${HYPE_WORDS[0]}, the best), so say the plain fact instead.` }]);
    for (const word of HYPE_WORDS) expect(kinds(await checked({ text: `A ${word} way to keep notes.` })), word).toEqual(["hype"]);
  });

  it("flags a guarantee unless the plan's offer or proof states one", async () => {
    expect(await checked({ text: "Guaranteed to save you time." })).toEqual([
      { check: "hype", finding: "Hype wording found (guaranteed), so say the plain fact instead." },
    ]);
    const promised = { ...BASE_PLAN, offer: "14 day free trial with a money back guarantee, then 30 USD a month" };
    expect(await checked({ text: "Try it with our money back guarantee." }, {}, promised)).toEqual([]);
    expect(await checked({ text: "An industry-leading, top rated notes app." })).toEqual([
      { check: "hype", finding: "Hype wording found (industry-leading, top rated), so say the plain fact instead." },
    ]);
  });

  it("reports several findings at once and still saves the draft", async () => {
    const all = await checked({ text: `${"a".repeat(270)} 99% #a #b #c https://example.org/a https://example.org/b ${HYPE_WORDS[1]}` });
    expect(kinds(all)).toEqual(["length", "links", "link", "hashtags", "numbers", "hype"]);
  });
});

// ---------------------------------------------------------------------------

describe("the campaign link", () => {
  it("is built by buildUtmUrl when the landing page and the tags are both set", async () => {
    const a = await account();
    const bare = await must(a.run({ action: "campaign", campaign: { id: "camp", channel: "email", name: "June letter" } }));
    expect(bare.campaigns?.[0]).not.toHaveProperty("link");
    const page = await must(a.run({ action: "campaign", campaign: { id: "camp", landing_url: "https://example.com/pricing?ref=a" } }));
    expect(page.campaigns?.[0]).not.toHaveProperty("link");

    const utm = { source: "news", medium: "email", campaign: "june", content: "top" };
    const tagged = await must(a.run({ action: "campaign", campaign: { id: "camp", utm } }));
    expect(tagged.campaigns?.[0].link).toBe("https://example.com/pricing?ref=a&utm_source=news&utm_medium=email&utm_campaign=june&utm_content=top");
    expect(tagged.campaigns?.[0].link).toBe(buildUtmUrl({ origin: "https://example.com", path: "/pricing?ref=a", ...utm }));

    const detail = await must(a.run({ action: "get", campaign: { id: "camp" } }));
    expect(detail.campaign).toMatchObject({ id: "camp", channel: "email", name: "June letter", link: tagged.campaigns?.[0].link, creatives: [], texts_left_out: 0, latest_results: [] });

    const viaNext = await must(a.run({ action: "next", campaign: { id: "camp" } }));
    expect(viaNext.campaign).toEqual(detail.campaign);
    expect(viaNext.next).toEqual(detail.next);

    const cleared = await must(a.run({ action: "campaign", campaign: { id: "camp", landing_url: "" } }));
    expect(cleared.campaigns?.[0]).not.toHaveProperty("link");
  });

  it("shows the compact campaign: id, channel, name, status, budgets, creatives by status and totals", async () => {
    const a = await account();
    await live(a.run, "camp", { budget_daily: 10, budget_total: 300 });
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c2", text: "A second post about field notes." } }));
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c3", text: "A third post about field notes." } }));
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c3", status: "rejected" } }));
    const read = await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: 7, clicks: 14 } }));
    expect(read.campaigns).toEqual([
      {
        id: "camp",
        channel: "x",
        name: "Campaign camp",
        status: "live",
        budget_daily: 10,
        budget_total: 300,
        creatives: { live: 1, draft: 1, rejected: 1 },
        totals: { spend: 7, impressions: 0, clicks: 14, signups: 0, paid: 0, revenue: 0 },
        last_result: date(0),
      },
    ]);
  });
});

// ---------------------------------------------------------------------------

describe("marketingBrief", () => {
  it("is null when the account has no plan for that project", async () => {
    const a = await account(null);
    expect(await marketingBrief(a.store, a.userId, undefined, NOW)).toBeNull();
    expect(await marketingBrief(a.store, a.userId, "tact", NOW)).toBeNull();
    await must(a.run({ action: "save", project: "tact", plan: BASE_PLAN }));
    expect(await marketingBrief(a.store, a.userId, "other", NOW)).toBeNull();
    // No project named, or the word start uses for none, means the default plan.
    for (const project of [undefined, "", "global", "Global", "TACT"]) {
      expect((await marketingBrief(a.store, a.userId, project, NOW))?.line, String(project)).toMatch(/^Marketing plan tact: /);
    }
  });

  it("gives one line under 300 characters, the top three next lines and the waiting drafts", async () => {
    const a = await account();
    await live(a.run, "camp");
    for (const id of ["d1", "d2"]) await must(a.run({ action: "creative", creative: { campaign: "camp", id, text: `Draft ${id} about field notes.` } }));
    const read = await must(a.run({ action: "result", result: { campaign: "camp", date: date(0), spend: 100.5, clicks: 200, signups: 10, paid: 4 } }));
    const sets = a.sets.length;

    const brief = await marketingBrief(a.store, a.userId, "main", NOW);
    expect(brief?.line).toBe(
      "Marketing plan main: Acme Notes: field notes for site engineers. Goal: paying accounts, target 100 by 2027-06-30. 1 campaign marked live: camp. Logged so far: $100.50 spent, 4 paying accounts.",
    );
    expect(brief?.line.length).toBeLessThan(300);
    expect(read.next?.length).toBeGreaterThan(0);
    expect(brief?.next).toEqual(read.next?.slice(0, 3).map((line) => line.do));
    expect(brief?.waiting).toEqual(read.waiting_on_user);
    expect(brief?.waiting).toEqual([
      { id: "camp/d1", what: 'Approve the exact text of this post for x: "Draft d1 about field notes."' },
      { id: "camp/d2", what: 'Approve the exact text of this post for x: "Draft d2 about field notes."' },
    ]);
    expect(Object.keys(brief ?? {}).sort()).toEqual(["line", "next", "waiting"]);
    expect(a.sets.length).toBe(sets);

    const busy = await account();
    for (const id of ["one", "two", "three"]) await live(busy.run, id);
    expect((await marketingBrief(busy.store, busy.userId, undefined, NOW))?.line).toContain(" 3 campaigns marked live: one, two and 1 more. ");

    const quiet = await account({ product: "A plan with nothing else" });
    const bare = await marketingBrief(quiet.store, quiet.userId, undefined, NOW);
    expect(bare).toEqual({
      line: "Marketing plan main: A plan with nothing else. No goal saved yet. No campaign marked live. Logged so far: $0 spent, 0 paying accounts.",
      next: [
        "Save the missing plan basics for project main with action save: audience, offer, goal, price, channels.",
        "Create the first campaign for project main with action campaign: channel and name.",
      ],
      waiting: [],
    });
  });

  it("stays under 300 characters with the longest values and never cuts the numbers", async () => {
    const T = MARKETING_LIMITS.text;
    const plan = {
      ...BASE_PLAN,
      product: "Acme Notes for site engineers ".repeat(8).trim().slice(0, T.product),
      goal: { metric: "m".repeat(T.metric), target: 9_999_999.99, by: "2027-12-31" },
      channels: [],
    };
    const a = await account(null);
    const project = "p".repeat(T.id);
    await must(a.run({ action: "save", project, plan }));
    for (const letter of ["a", "b", "c"]) {
      const id = letter.repeat(T.id);
      await must(a.run({ action: "campaign", project, campaign: { id, channel: "email", name: id } }));
      await must(a.run({ action: "creative", project, creative: { campaign: id, id: "c1", text: TEXT, kind: "email" } }));
      await must(a.run({ action: "creative", project, creative: { campaign: id, id: "c1", status: "live", approved_text: TEXT } }));
      await must(a.run({ action: "result", project, result: { campaign: id, date: date(0), spend: 3_333_333.33, paid: 333_333_333 } }));
    }
    const brief = await marketingBrief(a.store, a.userId, project, NOW);
    expect(brief?.line.length).toBeLessThan(300);
    expect(brief?.line).toMatch(new RegExp(`^Marketing plan ${project}: Acme Notes`));
    expect(brief?.line).toContain("9999999.99 by 2027-12-31.");
    expect(brief?.line).toContain("3 campaigns marked live.");
    expect(brief?.line.endsWith("Logged so far: $9999999.99 spent, 999999999 paying accounts.")).toBe(true);
    expect(brief?.next.length).toBeLessThanOrEqual(3);
  });

  it("cuts a long draft, says so and says where to read all of it", async () => {
    const a = await account();
    await must(a.run({ action: "campaign", campaign: { id: "letters", channel: "email", name: "Letters" } }));
    const long = `Subject: notes\n${"A long letter about field notes. ".repeat(40).trim()}`;
    await must(a.run({ action: "creative", creative: { campaign: "letters", id: "long", text: long, kind: "email" } }));
    for (let index = 1; index <= 6; index += 1) {
      await must(a.run({ action: "creative", creative: { campaign: "letters", id: `s${index}`, text: `Short letter ${index}.`, kind: "email" } }));
    }
    const brief = await marketingBrief(a.store, a.userId, undefined, NOW);
    expect(brief?.waiting).toHaveLength(MARKETING_LIMITS.waiting);
    const first = brief?.waiting[0];
    expect(first?.id).toBe("letters/long");
    expect(first?.what.startsWith(`Read this email in full with action get and campaign.id letters, then ask the user to approve its exact text. It is ${long.length} characters and starts: "Subject: notes\nA long letter`)).toBe(true);
    expect(first?.what.length).toBeLessThan(MARKETING_LIMITS.brief.text + 220);
    expect(brief?.waiting[1]).toEqual({ id: "letters/s1", what: 'Approve the exact text of this email: "Short letter 1."' });
    // Exactly at the cap a draft is still quoted whole. One character more and it is cut.
    const b = await account();
    await must(b.run({ action: "campaign", campaign: { id: "letters", channel: "email", name: "Letters" } }));
    const fits = "a".repeat(MARKETING_LIMITS.brief.text);
    await must(b.run({ action: "creative", creative: { campaign: "letters", id: "fits", text: fits } }));
    await must(b.run({ action: "creative", creative: { campaign: "letters", id: "over", text: `${fits}b` } }));
    const edge = await marketingBrief(b.store, b.userId, undefined, NOW);
    expect(edge?.waiting).toEqual([
      { id: "letters/fits", what: `Approve the exact text of this email: "${fits}"` },
      {
        id: "letters/over",
        what: `Read this email in full with action get and campaign.id letters, then ask the user to approve its exact text. It is 401 characters and starts: "${fits}"`,
      },
    ]);

    // The tool itself always quotes the whole text.
    const read = await must(a.run({ action: "get" }));
    expect(read.waiting_on_user?.[0].what).toBe(`Approve the exact text of this email: "${long}"`);
    expect((await must(a.run({ action: "get", campaign: { id: "letters" } }))).campaign?.creatives[0].text).toBe(long);
  });
});

// ---------------------------------------------------------------------------

describe("export", () => {
  async function planned() {
    const a = await account();
    await live(a.run, "camp", { landing_url: "https://example.com/notes", utm: { source: "x", medium: "social", campaign: "spring" }, budget_daily: 10, budget_total: 300, objective: "Signups from site engineers", starts: "2026-12-01", ends: "2027-01-31" });
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c2", text: "Line one of the second post.\n\nLine two | with a bar.", note: "Post on Tuesday" } }));
    await must(a.run({ action: "campaign", campaign: { id: "letters", channel: "email", name: "Letters" } }));
    await must(a.run({ action: "result", result: { campaign: "camp", date: date(-1), spend: 20, impressions: 2000, clicks: 50, signups: 2 } }));
    await must(a.run({ action: "result", result: { campaign: "camp", creative: "c1", date: date(0), spend: 5, clicks: 9 } }));
    return a;
  }

  it("writes the whole plan as readable markdown", async () => {
    const a = await planned();
    const project = await marketingProject(a.store, a.userId);
    const markdown = exportMarkdown(project!, NOW);
    expect(typeof exportMarkdown(project!)).toBe("string");

    const headings = markdown.split("\n").filter((line) => /^#{1,3} /.test(line));
    expect(headings).toEqual([
      "# Marketing plan: main",
      "## Plan",
      "### Audience",
      "### Proof",
      "### Voice",
      "### Plan rules",
      "### Channels",
      "## Numbers",
      "### Decisions",
      "## Next",
      "## Campaigns",
      "### Campaign camp (camp)",
      "### Letters (letters)",
      "## Rules",
    ]);
    for (const expected of [
      `Plan saved ${date(0)}. Exported ${date(0)}.`,
      `- Product: ${BASE_PLAN.product}`,
      `- Offer: ${BASE_PLAN.offer}`,
      "- Price: $30 a month per paying account",
      "- Goal: paying accounts, target 100 by 2027-06-30",
      "- Site engineers who file daily reports",
      "- Works offline on 2 platforms",
      "- Never name a competitor",
      "| x | Short posts for engineers | 0 | $50 | $2000 |",
      "$25 spent, 59 clicks, 2 signups, 0 paying accounts, $0 revenue.",
      "- camp: hold. Cost per signup $12.50 is on target, but 0 paying accounts are too few to scale on.",
      "1. Ask the user to approve 1 draft in campaign camp: c2. (user) Nothing goes live until the user has approved the exact text, and action get with campaign.id camp shows every text.",
      "1 draft waits for the user's approval of the exact text.",
      "- Channel: x",
      "- Status: live",
      "- Objective: Signups from site engineers",
      "- Link: https://example.com/notes?utm_source=x&utm_medium=social&utm_campaign=spring",
      "- Daily budget: $10",
      "- Total budget: $300",
      "- Dates: 2026-12-01 to 2027-01-31",
      "- So far: $25 spent, 59 clicks, 2 signups, 0 paying accounts",
      "#### c1 (post, live)",
      `> ${TEXT}`,
      "#### c2 (post, draft)",
      "> Line one of the second post.\n>\n> Line two | with a bar.",
      "Note: Post on Tuesday",
      "Latest 2 result rows of 2:",
      `| ${date(-1)} | all | 20 | 2000 | 50 | 2 |  |  |`,
      `| ${date(0)} | c1 | 5 |  | 9 |  |  |  |`,
      "No creatives yet.",
      ...MARKETING_RULES.map((rule) => `- ${rule}`),
    ]) {
      expect(markdown, expected).toContain(expected);
    }
    expect(markdown).not.toMatch(DASHES);
    for (const line of markdown.split("\n")) said.add(line);
  });

  it("returns it under markdown for action export, whole or for one campaign", async () => {
    const a = await planned();
    const project = await marketingProject(a.store, a.userId);
    const whole = await a.run({ action: "export" });
    expect(whole).toEqual({ status: "ok", project: "main", markdown: exportMarkdown(project!, NOW), rules: [...MARKETING_RULES] });

    const one = await must(a.run({ action: "export", campaign: { id: "letters" } }));
    expect(one.markdown).toBe(exportMarkdown(project!, NOW, "letters"));
    expect(one.markdown).toContain("### Letters (letters)");
    expect(one.markdown).not.toContain("### Campaign camp (camp)");
    expect(one.markdown).not.toContain("## Plan");
    expect(one.markdown).toContain("## Rules");
  });

  it("says what a plan lacks instead of leaving a blank", async () => {
    const a = await account({ product: "A plan with nothing else" });
    const markdown = (await must(a.run({ action: "export" }))).markdown ?? "";
    expect(markdown).toContain("### Proof\n\nNone saved. Use no numbers or results in copy until a fact is added.");
    expect(markdown).toContain("### Channels\n\nNone saved.");
    expect(markdown).toContain("## Campaigns\n\nNo campaigns yet.");
    expect(markdown).not.toContain("### Decisions");
  });

  it("cuts a very large plan at a campaign and says which were left out", async () => {
    const a = await account();
    const text = "word ".repeat(790).trim();
    for (const id of ["one", "two", "three"]) {
      await must(a.run({ action: "campaign", campaign: { id, channel: "email", name: id } }));
      for (let index = 1; index <= 8; index += 1) {
        await must(a.run({ action: "creative", creative: { campaign: id, id: `c${index}`, text: `${id} ${index} ${text}`, kind: "email" } }));
      }
    }
    const markdown = (await must(a.run({ action: "export" }))).markdown ?? "";
    expect(markdown.length).toBeLessThan(MARKETING_LIMITS.export_chars + 1000);
    expect(markdown).toContain("### one (one)");
    expect(markdown).not.toContain("### three (three)");
    expect(markdown).toMatch(/Left out to keep this export short: (two, )?three\. Ask for one with action export and campaign\.id\./);
    expect((await must(a.run({ action: "export", campaign: { id: "three" } }))).markdown).toContain("### three (three)");

    // Reading one campaign in full leaves out texts past its own budget and says how many.
    const detail = (await must(a.run({ action: "get", campaign: { id: "one" } }))).campaign;
    expect(detail?.creatives).toHaveLength(8);
    expect(detail?.texts_left_out).toBe(2);
    expect(detail?.creatives.filter((creative) => creative.text === undefined).map((creative) => creative.id)).toEqual(["c7", "c8"]);
  });
});

// ---------------------------------------------------------------------------

describe("clear", () => {
  async function filled() {
    const a = await account();
    await live(a.run, "camp");
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "c2", text: "A second post about field notes." } }));
    await must(a.run({ action: "campaign", campaign: { id: "letters", channel: "email", name: "Letters" } }));
    await must(a.run({ action: "result", result: { campaign: "camp", date: date(-1), spend: 20, clicks: 50 } }));
    await must(a.run({ action: "result", result: { campaign: "camp", creative: "c2", date: date(0), spend: 5 } }));
    return a;
  }

  it("removes one creative, one campaign or the whole plan, and counts what went", async () => {
    const a = await filled();
    const creative = await must(a.run({ action: "clear", project: "main", creative: { campaign: "camp", id: "camp/c2" } }));
    expect(creative).toMatchObject({
      message: "Removed creative camp/c2, and its 1 result row stays in the totals of campaign camp.",
      removed: { projects: 0, campaigns: 0, creatives: 1, results: 0 },
    });
    expect(creative.campaigns?.[0].creatives).toEqual({ live: 1 });
    // The numbers logged for it stay in the totals.
    expect(creative.numbers?.totals.spend).toBe(25);
    await refused(a.run({ action: "clear", project: "main", creative: { campaign: "camp", id: "c2" } }), /No creative "c2" exists in campaign "camp", so there is nothing to remove\./);

    // A new creative never takes an id that old result rows still carry, so the numbers of one text do not pass to another.
    await must(a.run({ action: "creative", creative: { campaign: "camp", id: "post-1", text: "A numbered post about field notes." } }));
    await must(a.run({ action: "result", result: { campaign: "camp", creative: "post-1", date: date(0), clicks: 3 } }));
    expect((await must(a.run({ action: "clear", project: "main", creative: { campaign: "camp", id: "post-1" } }))).message).toBe(
      "Removed creative camp/post-1, and its 1 result row stays in the totals of campaign camp.",
    );
    const next = await must(a.run({ action: "creative", creative: { campaign: "camp", text: "Another post about field notes." } }));
    expect(next.saved?.id).toBe("camp/post-2");
    expect((await must(a.run({ action: "clear", project: "main", creative: { campaign: "camp", id: "post-2" } }))).message).toBe("Removed creative camp/post-2.");

    const campaign = await must(a.run({ action: "clear", project: "main", campaign: { id: "camp" } }));
    expect(campaign).toMatchObject({ message: "Removed campaign camp with its creatives and results.", removed: { projects: 0, campaigns: 1, creatives: 1, results: 3 } });
    expect(campaign.campaigns?.map((item) => item.id)).toEqual(["letters"]);
    expect(campaign.numbers?.totals.spend).toBe(0);

    const plan = await a.run({ action: "clear", project: "main" });
    expect(plan).toEqual({
      status: "cleared",
      project: "main",
      message: "Removed the plan for project main with its campaigns, creatives and results.",
      removed: { projects: 1, campaigns: 1, creatives: 0, results: 0 },
      projects: [],
      rules: [...MARKETING_RULES],
    });
    expect((await a.run({ action: "get" })).status).toBe("empty");
    expect(await marketingBrief(a.store, a.userId, undefined, NOW)).toBeNull();
  });

  it("needs the plan named, so a default never clears the wrong one", async () => {
    const a = await filled();
    await must(a.run({ action: "save", project: "other", plan: { product: "Another plan" } }));
    await refused(a.run({ action: "clear" }), /Action clear needs project/);
    await refused(a.run({ action: "clear", campaign: { id: "camp" } }), /Action clear needs project/);
    const cleared = await a.run({ action: "clear", project: "other" });
    expect(cleared).toMatchObject({ status: "cleared", project: "other", projects: ["main"] });
    expect((await must(a.run({ action: "get" }))).campaigns).toHaveLength(2);
  });

  it("clearMarketing removes every plan of the account and returns how many", async () => {
    const m = memory();
    for (const project of ["main", "tact", "side"]) await must(marketingPlan(m.store, "ana", { action: "save", project, plan: { product: `Plan ${project}` } }, NOW));
    await must(marketingPlan(m.store, "ben", { action: "save", plan: { product: "Ben's plan" } }, NOW));

    expect(await clearMarketing(m.store, "ana")).toBe(3);
    expect((await marketingPlan(m.store, "ana", { action: "get" }, NOW))).toMatchObject({ status: "empty", projects: [] });
    expect(await marketingProject(m.store, "ana", "tact")).toBeNull();
    expect(await marketingBrief(m.store, "ana", "tact", NOW)).toBeNull();
    // Nothing of the plan is left behind in the entry, and it is set to expire at once.
    expect(m.entries.get(keyOf("ana"))?.output).toEqual({ v: 1, projects: [] });
    expect(m.sets.at(-1)).toEqual({ key: keyOf("ana"), tool: "marketing", ttlSeconds: 1 });

    // A second call, or an account that never had a plan, removes nothing and writes nothing.
    const sets = m.sets.length;
    expect(await clearMarketing(m.store, "ana")).toBe(0);
    expect(await clearMarketing(m.store, "nobody")).toBe(0);
    expect(m.sets.length).toBe(sets);
    expect((await must(marketingPlan(m.store, "ben", { action: "get" }, NOW))).plan?.product).toBe("Ben's plan");
    // The account can start again.
    await must(marketingPlan(m.store, "ana", { action: "save", plan: { product: "A fresh start" } }, NOW));
  });
});

// ---------------------------------------------------------------------------

describe("house style", () => {
  function strings(value: unknown, out: string[] = [], seen = new Set<unknown>()): string[] {
    if (typeof value === "string") out.push(value);
    else if (value instanceof z.ZodType || typeof value === "function") return out;
    else if (typeof value === "object" && value !== null && !seen.has(value)) {
      seen.add(value);
      for (const [key, item] of Object.entries(value)) {
        out.push(key);
        strings(item, out, seen);
      }
    }
    return out;
  }

  it("has no dash and no hype word in any exported string", () => {
    const exported = strings({ ...marketingModule });
    const described = strings(z.toJSONSchema(MarketingInput, { io: "input" }));
    expect(exported.length).toBeGreaterThan(60);
    expect(described.filter((text) => text.length > 30).length).toBeGreaterThan(15);
    for (const text of [...exported, ...described]) {
      expect(text, text).not.toMatch(DASHES);
      expect(text, text).not.toMatch(HYPE);
    }
  });

  it("has no dash and no hype word in anything the engine said during these tests", () => {
    expect(said.size).toBeGreaterThan(250);
    for (const text of said) {
      expect(text, text).not.toMatch(DASHES);
      expect(text, text).not.toMatch(HYPE);
    }
  });

  it("never used the network", () => {
    expect(fetchStub).not.toHaveBeenCalled();
  });
});
