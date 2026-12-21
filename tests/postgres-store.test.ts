import { grantGift } from "../scripts/pro-gift";
import { authenticateApiRequest } from "../src/lib/api/http";
import { generateApiKey } from "../src/lib/keys";
import { keyPepper } from "../src/lib/env";
import { loadAccount } from "../src/lib/account";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { applyMigrations, migrationTarget } from "../scripts/db-migrate.mjs";
import { schemaContract } from "../src/lib/db/schema";
import { inspectPostgresSchema, PostgresStore, type SqlExecutor } from "../src/lib/store/postgres";

/**
 * The Postgres adapter against a real PostgreSQL engine (PGlite), with the
 * schema created by the same runner the Vercel build uses. Nothing is mocked:
 * every assertion executes the adapter's SQL and the migrations' functions.
 */

let db: PGlite;
let sql: SqlExecutor;
let store: PostgresStore;

beforeAll(async () => {
  db = new PGlite();
  const first = await applyMigrations(db);
  expect(first.applied.length).toBeGreaterThanOrEqual(9);
  // A second deploy applies nothing.
  const second = await applyMigrations(db);
  expect(second.applied).toEqual([]);
  expect(second.skipped).toEqual(first.applied);
  sql = { query: (text, params) => db.query(text, params) } as SqlExecutor;
  store = new PostgresStore(sql);
}, 60_000);

describe("migration runner", () => {
  it("leaves a schema that satisfies the health contract", async () => {
    expect(await inspectPostgresSchema(sql, schemaContract)).toEqual([]);
  });

  it("names what is missing on a database that was never migrated", async () => {
    const empty = new PGlite();
    const issues = await inspectPostgresSchema(
      { query: (text, params) => empty.query(text, params) } as SqlExecutor,
      schemaContract,
    );
    expect(issues[0]).toMatch(/schema is missing/);
  });

  it("targets plain Postgres only, preferring the direct host", () => {
    expect(migrationTarget({})).toBeNull();
    expect(migrationTarget({ DATABASE_URL: "postgres://pooled" })).toBe("postgres://pooled");
    expect(
      migrationTarget({ DATABASE_URL: "postgres://pooled", DATABASE_URL_UNPOOLED: "postgres://direct" }),
    ).toBe("postgres://direct");
    expect(
      migrationTarget({
        DATABASE_URL: "postgres://pooled",
        NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "service",
      }),
    ).toBeNull();
  });
});

describe("PostgresStore", () => {
  it("creates users idempotently and never returns the password hash on a record", async () => {
    const user = await store.upsertUser({ email: "  Ada@Example.com " });
    expect(user.email).toBe("ada@example.com");
    expect(await store.upsertUser({ email: "ada@example.com" })).toEqual(user);
    expect(await store.setPasswordHashIfUnset(user.id, "scrypt$hash")).toBe(true);
    expect(await store.setPasswordHashIfUnset(user.id, "scrypt$other")).toBe(false);
    expect(await store.getPasswordHash(user.id)).toBe("scrypt$hash");
    const read = await store.getUserByEmail("ADA@example.com");
    expect(read).toEqual(user);
    expect(JSON.stringify(read)).not.toContain("scrypt");
    expect(await store.getUserById("not-a-uuid")).toBeNull();
    expect(user.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);
  });

  it("records first-touch acquisition once and clears it on deletion", async () => {
    const user = await store.upsertUser({ email: "acquisition@example.com" });
    await store.recordAcquisition(user.id, {
      source: "reddit",
      medium: "paid_social",
      campaign: "launch_2026",
    });
    await store.recordAcquisition(user.id, { source: "google", campaign: "later" });
    expect((await store.getUserById(user.id))?.acquisition).toEqual({
      source: "reddit",
      medium: "paid_social",
      campaign: "launch_2026",
    });

    await store.deleteAccount(user.id);
    expect((await store.getUserById(user.id))?.acquisition).toBeNull();
  });

  it("finds, revokes and touches API keys", async () => {
    const user = await store.upsertUser({ email: "keys@example.com" });
    const key = await store.createApiKey({
      userId: user.id,
      name: "default",
      hash: "hash-1",
      prefix: "tact_live_ab",
      lastFour: "wxyz",
    });
    expect((await store.findApiKeyByHash("hash-1"))?.id).toBe(key.id);
    await store.touchApiKey(key.id);
    expect((await store.listApiKeys(user.id))[0].last_used_at).not.toBeNull();
    expect(await store.revokeApiKeys(user.id)).toBe(1);
    expect(await store.revokeApiKeys(user.id)).toBe(0);
    expect((await store.findApiKeyByHash("hash-1"))?.revoked_at).not.toBeNull();
  });

  it("reserves quota atomically and only counts completed calls", async () => {
    const user = await store.upsertUser({ email: "quota@example.com" });
    const base = {
      user_id: user.id,
      api_key_id: null,
      tool: "pick_fonts",
      tokens_in: 0,
      tokens_out: 0,
      latency_ms: 0,
      cached: false,
      billable: true,
      period_month: "2026-12",
      created_at: new Date().toISOString(),
    };
    const results = await Promise.all([1, 2, 3].map(() => store.reserveUsage(base, 2)));
    expect(results.filter((r) => r.allowed)).toHaveLength(2);
    expect(results.find((r) => !r.allowed)?.used).toBe(2);
    expect(await store.countBillableUsage(user.id, "2026-12")).toBe(2);

    // A reservation is a hold, not a call, until it completes.
    expect(await store.recentUsage(user.id, 10)).toEqual([]);
    const [held, released] = results.filter((r) => r.allowed);
    await store.completeUsage({ ...base, id: held.id! }, { tokensIn: 3, tokensOut: 4, latencyMs: 5 });
    await store.completeUsage({ ...base, id: held.id! }, { tokensIn: 3, tokensOut: 4, latencyMs: 5 });
    await store.releaseUsage(released.id!);
    await store.recordUsage({ ...base, tool: "pick_colors", cached: true, billable: false });

    const summary = await store.usageSummary(user.id, "2026-12");
    expect(summary).toMatchObject({
      total: 2,
      billable: 1,
      cached: 1,
      tokens_in: 3,
      tokens_out: 4,
      by_tool: { pick_fonts: 1, pick_colors: 1 },
    });
    const recent = await store.recentUsage(user.id, 10);
    expect(recent).toHaveLength(2);
    expect(recent.every((row) => row.completed_at !== null)).toBe(true);
    const days = await store.usageByDay(user.id, 7);
    expect(days).toHaveLength(7);
    expect(days.at(-1)).toMatchObject({ calls: 2, billable: 1 });
  });

  it("caches JSON (arrays included), counts hits and expires entries", async () => {
    await store.cacheSet({ key: "k1", tool: "pick_fonts", output: [{ a: 1 }], ttlSeconds: 60 });
    expect(await store.cacheGet("k1")).toMatchObject({ output: [{ a: 1 }], hits: 1 });
    expect((await store.cacheGet("k1"))?.hits).toBe(2);
    await store.cacheSet({ key: "k2", tool: "pick_fonts", output: { b: 2 }, ttlSeconds: -1 });
    expect(await store.cacheGet("k2")).toBeNull();
    await store.cacheSet({ key: "k3", tool: "pick_fonts", output: {}, ttlSeconds: -1 });
    expect(await store.purgeExpiredCache()).toBe(1);
    expect(await store.cacheGet("missing")).toBeNull();
  });

  it("claims a Stripe event once, and lets a release be retried", async () => {
    expect(await store.claimStripeEvent("evt_1", "invoice.paid")).toBe(true);
    expect(await store.claimStripeEvent("evt_1", "invoice.paid")).toBe(false);
    await store.releaseStripeEvent("evt_1");
    expect(await store.claimStripeEvent("evt_1", "invoice.paid")).toBe(true);
    await store.completeStripeEvent("evt_1");
    expect(await store.claimStripeEvent("evt_1", "invoice.paid")).toBe(false);

    // A processing claim older than five minutes belongs to a crashed worker.
    await db.query(
      "insert into stripe_events (id, type, claimed_at) values ('evt_stale', 't', now() - interval '6 minutes')",
    );
    expect(await store.claimStripeEvent("evt_stale", "t")).toBe(true);
  });

  it("serialises checkout with a lock and upserts subscriptions by user", async () => {
    const user = await store.upsertUser({ email: "billing@example.com" });
    expect(await store.acquireCheckoutLock(user.id, 60)).toBe(true);
    expect(await store.acquireCheckoutLock(user.id, 60)).toBe(false);
    await store.releaseCheckoutLock(user.id);
    expect(await store.acquireCheckoutLock(user.id, 60)).toBe(true);

    const now = new Date().toISOString();
    const first = await store.upsertSubscription({
      user_id: user.id,
      plan: "pro",
      status: "active",
      stripe_customer_id: "cus_1",
      stripe_subscription_id: "sub_1",
      current_period_end: now,
      updated_at: now,
      last_event_at: now,
    });
    const second = await store.upsertSubscription({ ...first, plan: "builder", last_event_at: undefined });
    expect(second.id).toBe(first.id);
    expect(second.plan).toBe("builder");
    // Omitting the watermark leaves it alone.
    expect(second.last_event_at).toBe(first.last_event_at);
    expect((await store.getSubscriptionByCustomer("cus_1"))?.plan).toBe("builder");
    await store.setStripeCustomer(user.id, "cus_1");
    expect((await store.getUserById(user.id))?.stripe_customer_id).toBe("cus_1");
  });

  it("runs the paid-attribution report with daily grain and active-only revenue", async () => {
    const now = new Date().toISOString();
    const paid = await store.upsertUser({ email: `attribution-paid-${Date.now()}@example.com` });
    const trial = await store.upsertUser({ email: `attribution-trial-${Date.now()}@example.com` });
    for (const user of [paid, trial]) {
      await store.recordAcquisition(user.id, {
        source: "reddit",
        medium: "paid_social",
        campaign: "sql-probe",
        content: "mcp-builders",
      });
    }
    await store.upsertSubscription({
      user_id: paid.id,
      plan: "builder",
      status: "active",
      stripe_customer_id: null,
      stripe_subscription_id: null,
      current_period_end: now,
      updated_at: now,
    });
    await store.upsertSubscription({
      user_id: trial.id,
      plan: "pro",
      status: "trialing",
      stripe_customer_id: null,
      stripe_subscription_id: null,
      current_period_end: now,
      updated_at: now,
    });

    const result = await db.query<{
      date: string;
      source: string;
      campaign: string;
      ad_group: string;
      signups: number;
      paid_accounts: number;
      mrr_usd: string;
    }>(readFileSync("ads/attribution.sql", "utf8"));
    const probe = result.rows.find((row) => row.campaign === "sql-probe");
    expect(probe).toBeDefined();
    expect(probe).toMatchObject({
      source: "reddit",
      ad_group: "mcp-builders",
      signups: 2,
      paid_accounts: 1,
    });
    // A trialing plan is a signup, not revenue.
    expect(Number(probe?.mrr_usd)).toBe(29);
  });

  it("dedupes analytics events by key", async () => {
    const user = await store.upsertUser({ email: "events@example.com" });
    await store.setAnalyticsConsent(user.id, true);
    expect((await store.getUserById(user.id))?.analytics_consent).toBe(true);
    const event = { name: "signup" as const, userId: user.id, dedupeKey: `signup:${user.id}` };
    expect(await store.recordAnalyticsEvent(event)).toBe(true);
    expect(await store.recordAnalyticsEvent(event)).toBe(false);
    expect(await store.recordAnalyticsEvent({ ...event, dedupeKey: null })).toBe(true);
  });

  it("deletes an account in one statement and leaves a tombstone", async () => {
    const user = await store.upsertUser({ email: "leaving@example.com" });
    await store.setPasswordHashIfUnset(user.id, "scrypt$x");
    const key = await store.createApiKey({
      userId: user.id,
      name: "default",
      hash: "hash-leaving",
      prefix: "tact_live_cd",
      lastFour: "abcd",
    });
    await store.recordUsage({
      user_id: user.id,
      api_key_id: key.id,
      tool: "pick_fonts",
      tokens_in: 0,
      tokens_out: 0,
      latency_ms: 0,
      cached: false,
      billable: true,
      period_month: "2026-12",
      created_at: new Date().toISOString(),
    });
    await store.recordAnalyticsEvent({ name: "signup", userId: user.id, dedupeKey: `signup:${user.id}` });
    await store.acquireCheckoutLock(user.id, 60);

    expect(await store.deleteAccount(user.id)).toEqual({ deleted: true, revokedKeys: 1 });
    expect(await store.findApiKeyByHash("hash-leaving")).toBeNull();
    expect(await store.recentUsage(user.id, 10)).toEqual([]);
    expect(await store.getPasswordHash(user.id)).toBeNull();
    expect((await store.getUserById(user.id))?.deleted_at).not.toBeNull();
    const events = await db.query<{ n: number }>(
      "select count(*)::int as n from analytics_events where dedupe_key = $1 and user_id is null",
      [`signup:${user.id}`],
    );
    expect(events.rows[0].n).toBe(1);
    // A retry does not pretend the account transitioned twice.
    expect(await store.deleteAccount(user.id)).toEqual({ deleted: false, revokedKeys: 0 });
  });

  it("keeps saved prompts per account, updates by name, enforces the limit and deletes them with the account", async () => {
    const owner = await store.upsertUser({ email: "prompts-owner@example.com" });
    const other = await store.upsertUser({ email: "prompts-other@example.com" });
    const body = "Audit the pricing page and fix the top finding.";
    const first = await store.upsertSavedPrompt({ userId: owner.id, name: "pricing", title: "Pricing", body, base: null }, 2);
    expect(first).toMatchObject({ user_id: owner.id, name: "pricing", base: null });
    const updated = await store.upsertSavedPrompt(
      { userId: owner.id, name: "pricing", title: "Pricing v2", body: `${body} Twice.`, base: "fix_audit_findings" },
      2,
    );
    expect(updated?.id).toBe(first?.id);
    expect(updated?.base).toBe("fix_audit_findings");
    await store.upsertSavedPrompt({ userId: owner.id, name: "hero", title: "Hero", body, base: null }, 2);
    expect(await store.upsertSavedPrompt({ userId: owner.id, name: "third", title: "Third", body, base: null }, 2)).toBeNull();
    // At the limit, an existing name still updates.
    expect(await store.upsertSavedPrompt({ userId: owner.id, name: "hero", title: "Hero 2", body, base: null }, 2)).not.toBeNull();
    expect((await store.listSavedPrompts(owner.id)).map((p) => p.name).sort()).toEqual(["hero", "pricing"]);

    expect(await store.listSavedPrompts(other.id)).toEqual([]);
    expect(await store.deleteSavedPrompt(other.id, first!.id)).toBe(false);
    expect(await store.deleteSavedPrompt(owner.id, "not-a-uuid")).toBe(false);
    expect(await store.deleteSavedPrompt(owner.id, first!.id)).toBe(true);

    await store.deleteAccount(owner.id);
    expect(await store.listSavedPrompts(owner.id)).toEqual([]);
  });

  it("rejects saved-prompt rows that break the table's checks", async () => {
    const user = await store.upsertUser({ email: "prompts-check@example.com" });
    await expect(
      store.upsertSavedPrompt({ userId: user.id, name: "Bad Name!", title: "x".repeat(3), body: "y".repeat(30), base: null }, 50),
    ).rejects.toThrow();
  });

  it("keeps one waitlist row per address, lists and counts leads, and deletes them with the account", async () => {
    const user = await store.upsertUser({ email: "lead-owner@example.com" });
    const base = { name: null, topic: null, plan: "pro" as const, message: null, source: "pricing" };
    const first = await store.createLead({ kind: "waitlist", email: "Lead-Owner@Example.com", ...base });
    expect(first).toMatchObject({ duplicate: false, lead: { email: "lead-owner@example.com", status: "new" } });
    const again = await store.createLead({ kind: "waitlist", email: "lead-owner@example.com", ...base });
    expect(again).toMatchObject({ duplicate: true, lead: { id: first.lead.id } });
    await store.createLead({ kind: "contact", email: "lead-owner@example.com", name: "Lea", topic: "sales", plan: null, message: "Annual billing?", source: "contact" });
    await store.createLead({ kind: "contact", email: "lead-owner@example.com", name: "Lea", topic: "support", plan: null, message: "Second message", source: "contact" });
    expect(await store.countLeads()).toMatchObject({ waitlist: 1, contact: 2 });
    expect((await store.listLeads({ kind: "contact", limit: 1 }))[0].message).toBe("Second message");
    expect(await store.setLeadStatus(first.lead.id, "done")).toBe(true);
    expect(await store.setLeadStatus("not-a-uuid", "done")).toBe(false);
    await expect(store.createLead({ kind: "contact", email: "x@example.com", name: null, topic: "spam" as never, plan: null, message: null, source: null })).rejects.toThrow();

    await store.deleteAccount(user.id);
    expect(await store.countLeads()).toMatchObject({ waitlist: 0, contact: 0 });
  });
});

describe("operator Pro gift", () => {
  it("applies once through API authentication, clamps UTC month ends and expires without billing", async () => {
    const user = await store.upsertUser({ email: "gift@example.invalid" });
    const input = { id: user.id, email: user.email, ticket: "approval-42" };
    const key = generateApiKey(keyPepper());
    await store.createApiKey({ userId: user.id, name: "gift", hash: key.hash, prefix: key.prefix, lastFour: key.lastFour });
    const auth = () => authenticateApiRequest(new Request("https://example.invalid/api/v1/work", {
      headers: { authorization: `Bearer ${key.plain}` },
    }), store);
    expect(await auth()).toMatchObject({ ok: true, account: { plan: "free" } });
    await expect(grantGift(sql, input)).rejects.toThrow("Gift refused");
    await store.setPasswordHashIfUnset(user.id, "fixture");
    await expect(grantGift(sql, { ...input, email: "other@example.invalid" })).rejects.toThrow("Gift refused");
    const gift = await grantGift(sql, input);
    await expect(grantGift(sql, input)).rejects.toThrow("Gift refused");
    expect(await auth()).toMatchObject({ ok: true, account: {
      plan: "pro", subscription: null, giftUntil: gift.expires.toISOString(),
    } });
    const clock = vi.spyOn(Date, "now");
    try {
      clock.mockReturnValue(gift.expires.getTime() - 1);
      expect((await loadAccount(store, (await store.getUserById(user.id))!)).plan).toBe("pro");
      clock.mockReturnValue(gift.expires.getTime());
      expect((await loadAccount(store, (await store.getUserById(user.id))!)).plan).toBe("free");
    } finally {
      clock.mockRestore();
    }
    const audit = await db.query("select pro_gift_by = session_user as actor, pro_gift_ticket from users where id=$1", [user.id]);
    expect(audit.rows).toEqual([{ actor: true, pro_gift_ticket: input.ticket }]);
    await db.query("update users set pro_gift_at='2023-11-30T15:30:00Z' where id=$1", [user.id]);
    expect((await store.getUserById(user.id))?.proGiftUntil).toBe("2024-02-29T15:30:00.000Z");
    expect(await auth()).toMatchObject({ ok: true, account: { plan: "free", subscription: null } });
    await expect(grantGift(sql, input)).rejects.toThrow("Gift refused");
    await store.deleteAccount(user.id);
    expect((await store.getUserById(user.id))?.proGiftUntil).toBeUndefined();
    await expect(grantGift(sql, input)).rejects.toThrow("Gift refused");
  });

  it("refuses restricted sessions, open checkouts and existing customers", async () => {
    const user = await store.upsertUser({ email: "restricted@example.invalid" });
    await store.setPasswordHashIfUnset(user.id, "fixture");
    const input = { id: user.id, email: user.email, ticket: "approval-44" };
    await db.exec("create role gift_reader; set role gift_reader");
    try {
      await expect(grantGift(sql, input)).rejects.toThrow(/permission denied|Gift refused/);
    } finally {
      await db.exec("reset role");
    }
    expect(await store.acquireCheckoutLock(user.id, 60)).toBe(true);
    await expect(grantGift(sql, input)).rejects.toThrow("Gift refused");
    await store.releaseCheckoutLock(user.id);
    await store.setStripeCustomer(user.id, "cus_fixture");
    await expect(grantGift(sql, input)).rejects.toThrow("Gift refused");
    expect((await store.getUserById(user.id))?.proGiftUntil).toBeUndefined();
  });

  it("rejects billing history, preserves paid access and never replaces a subscription", async () => {
    for (const paidFirst of [true, false]) {
      const user = await store.upsertUser({ email: `paid-${paidFirst}@example.invalid` });
      await store.setPasswordHashIfUnset(user.id, "fixture");
      const input = { id: user.id, email: user.email, ticket: "approval-43" };
      if (!paidFirst) await grantGift(sql, input);
      await db.query("insert into subscriptions (user_id,plan,status) values ($1,'builder','past_due')", [user.id]);
      await expect(grantGift(sql, input)).rejects.toThrow("Gift refused");
      expect((await loadAccount(store, (await store.getUserById(user.id))!)).plan).toBe("builder");
      expect(await store.getSubscription(user.id)).toMatchObject({ plan: "builder", status: "past_due" });
    }
  });
});
