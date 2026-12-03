import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AnalyticsEventName,
  ApiKeyRecord,
  SubscriptionRecord,
  UsageDay,
  UsageRecord,
  UsageSummary,
  UserRecord,
} from "../types";
import type { Store } from "./types";

/**
 * Supabase/Postgres adapter.
 *
 * Uses the service-role key because all writes happen in trusted server code
 * (API routes, webhooks). RLS is still enabled on every table with
 * `auth.uid() = user_id` policies, so a leaked anon key cannot read other
 * users' rows if the app ever queries directly from the browser.
 */

type Row = Record<string, unknown>;

const globalForSupabase = globalThis as unknown as { __tasteSupabase?: SupabaseClient };

function client(url: string, serviceKey: string): SupabaseClient {
  if (!globalForSupabase.__tasteSupabase) {
    globalForSupabase.__tasteSupabase = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { "x-application-name": "taste-api" } },
    });
  }
  return globalForSupabase.__tasteSupabase;
}

function fail(operation: string, error: { message: string } | null): never {
  throw new Error(`[taste] Supabase ${operation} failed: ${error?.message ?? "unknown error"}`);
}

function toUser(row: Row): UserRecord {
  return {
    id: String(row.id),
    email: String(row.email),
    created_at: String(row.created_at),
    stripe_customer_id: (row.stripe_customer_id as string | null) ?? null,
    analytics_consent: Boolean(row.analytics_consent),
  };
}

function toApiKey(row: Row): ApiKeyRecord {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    name: String(row.name ?? "default"),
    key_hash: String(row.key_hash),
    key_prefix: String(row.key_prefix),
    last_four: String(row.last_four),
    created_at: String(row.created_at),
    last_used_at: (row.last_used_at as string | null) ?? null,
    revoked_at: (row.revoked_at as string | null) ?? null,
  };
}

function toSubscription(row: Row): SubscriptionRecord {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    plan: row.plan as SubscriptionRecord["plan"],
    status: row.status as SubscriptionRecord["status"],
    stripe_customer_id: (row.stripe_customer_id as string | null) ?? null,
    stripe_subscription_id: (row.stripe_subscription_id as string | null) ?? null,
    current_period_end: (row.current_period_end as string | null) ?? null,
    updated_at: String(row.updated_at),
    last_event_at: (row.last_event_at as string | null) ?? null,
  };
}

function toUsage(row: Row): UsageRecord {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    api_key_id: (row.api_key_id as string | null) ?? null,
    tool: String(row.tool),
    tokens_in: Number(row.tokens_in ?? 0),
    tokens_out: Number(row.tokens_out ?? 0),
    latency_ms: Number(row.latency_ms ?? 0),
    cached: Boolean(row.cached),
    billable: Boolean(row.billable),
    period_month: String(row.period_month),
    created_at: String(row.created_at),
    completed_at: row.completed_at ? String(row.completed_at) : null,
  };
}

export class SupabaseStore implements Store {
  private db: SupabaseClient;

  constructor(url: string, serviceKey: string) {
    this.db = client(url, serviceKey);
  }

  async upsertUser(input: { email: string; id?: string }): Promise<UserRecord> {
    const email = input.email.trim().toLowerCase();
    const existing = await this.getUserByEmail(email);
    if (existing) return existing;
    const { data, error } = await this.db
      .from("users")
      .insert({ ...(input.id ? { id: input.id } : {}), email })
      .select("*")
      .single();
    if (error) {
      // Unique violation from a concurrent login: re-read.
      if (error.code === "23505") {
        const raced = await this.getUserByEmail(email);
        if (raced) return raced;
      }
      fail("upsertUser", error);
    }
    return toUser(data as Row);
  }

  async getUserById(id: string): Promise<UserRecord | null> {
    const { data, error } = await this.db.from("users").select("*").eq("id", id).maybeSingle();
    if (error) fail("getUserById", error);
    return data ? toUser(data as Row) : null;
  }

  async getUserByEmail(email: string): Promise<UserRecord | null> {
    const { data, error } = await this.db
      .from("users")
      .select("*")
      .eq("email", email.trim().toLowerCase())
      .maybeSingle();
    if (error) fail("getUserByEmail", error);
    return data ? toUser(data as Row) : null;
  }

  async setStripeCustomer(userId: string, customerId: string | null): Promise<void> {
    const { error } = await this.db
      .from("users")
      .update({ stripe_customer_id: customerId })
      .eq("id", userId);
    if (error) fail("setStripeCustomer", error);
  }

  async setAnalyticsConsent(userId: string, granted: boolean): Promise<void> {
    const { error } = await this.db.from("users").update({ analytics_consent: granted }).eq("id", userId);
    if (error) fail("setAnalyticsConsent", error);
  }

  async recordAnalyticsEvent(input: {
    name: AnalyticsEventName;
    userId: string | null;
    dedupeKey: string | null;
    properties?: Record<string, string | number | boolean>;
  }): Promise<boolean> {
    const { data, error } = await this.db
      .from("analytics_events")
      .insert({
        name: input.name,
        user_id: input.userId,
        dedupe_key: input.dedupeKey,
        properties: input.properties ?? {},
      })
      .select("id");
    if (!error) return (data ?? []).length > 0;
    // A duplicate dedupe key is the expected result of a retry, not a failure.
    if (error.code === "23505") return false;
    fail("recordAnalyticsEvent", error);
  }

  async claimStripeEvent(eventId: string, type: string): Promise<boolean> {
    const now = new Date();
    const { data, error } = await this.db
      .from("stripe_events")
      .insert({
        id: eventId,
        type,
        status: "processing",
        claimed_at: now.toISOString(),
        processed_at: null,
      })
      .select("id");

    if (!error && (data ?? []).length > 0) return true;
    if (error && error.code !== "23505") fail("claimStripeEvent", error);

    // Already claimed. It may be done, in progress, or stale after a crash.
    const { data: row, error: readError } = await this.db
      .from("stripe_events")
      .select("status,claimed_at")
      .eq("id", eventId)
      .maybeSingle();
    if (readError) fail("claimStripeEvent/read", readError);
    if (!row) return true;
    if (String(row.status) === "done") return false;

    const claimedAt = Date.parse(String(row.claimed_at ?? ""));
    if (Number.isFinite(claimedAt) && Date.now() - claimedAt < 5 * 60_000) return false;

    // Take over a stale processing claim; the claimed_at guard keeps two
    // concurrent retries from both winning.
    const { data: updated, error: updateError } = await this.db
      .from("stripe_events")
      .update({ status: "processing", claimed_at: now.toISOString(), processed_at: null })
      .eq("id", eventId)
      .eq("claimed_at", row.claimed_at)
      .select("id");
    if (updateError) fail("claimStripeEvent/update", updateError);
    return (updated ?? []).length > 0;
  }

  async completeStripeEvent(eventId: string): Promise<void> {
    const { error } = await this.db
      .from("stripe_events")
      .update({ status: "done", processed_at: new Date().toISOString() })
      .eq("id", eventId);
    if (error) fail("completeStripeEvent", error);
  }

  async releaseStripeEvent(eventId: string): Promise<void> {
    const { error } = await this.db.from("stripe_events").delete().eq("id", eventId);
    if (error) fail("releaseStripeEvent", error);
  }

  async acquireCheckoutLock(userId: string, ttlSeconds: number): Promise<boolean> {
    const { data, error } = await this.db.rpc("claim_checkout_lock", {
      p_user_id: userId,
      p_ttl_seconds: ttlSeconds,
    });
    if (error) fail("acquireCheckoutLock", error);
    return data === true;
  }

  async releaseCheckoutLock(userId: string): Promise<void> {
    const { error } = await this.db.from("checkout_locks").delete().eq("user_id", userId);
    if (error) fail("releaseCheckoutLock", error);
  }

  async createApiKey(input: {
    userId: string;
    name: string;
    hash: string;
    prefix: string;
    lastFour: string;
  }): Promise<ApiKeyRecord> {
    const { data, error } = await this.db
      .from("api_keys")
      .insert({
        user_id: input.userId,
        name: input.name,
        key_hash: input.hash,
        key_prefix: input.prefix,
        last_four: input.lastFour,
      })
      .select("*")
      .single();
    if (error) fail("createApiKey", error);
    return toApiKey(data as Row);
  }

  async listApiKeys(userId: string): Promise<ApiKeyRecord[]> {
    const { data, error } = await this.db
      .from("api_keys")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) fail("listApiKeys", error);
    return (data ?? []).map((row) => toApiKey(row as Row));
  }

  async findApiKeyByHash(hash: string): Promise<ApiKeyRecord | null> {
    const { data, error } = await this.db
      .from("api_keys")
      .select("*")
      .eq("key_hash", hash)
      .maybeSingle();
    if (error) fail("findApiKeyByHash", error);
    return data ? toApiKey(data as Row) : null;
  }

  async revokeApiKeys(userId: string): Promise<number> {
    const { data, error } = await this.db
      .from("api_keys")
      .update({ revoked_at: new Date().toISOString() })
      .eq("user_id", userId)
      .is("revoked_at", null)
      .select("id");
    if (error) fail("revokeApiKeys", error);
    return data?.length ?? 0;
  }

  async touchApiKey(id: string): Promise<void> {
    const { error } = await this.db
      .from("api_keys")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", id);
    if (error) fail("touchApiKey", error);
  }

  async getSubscription(userId: string): Promise<SubscriptionRecord | null> {
    const { data, error } = await this.db
      .from("subscriptions")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) fail("getSubscription", error);
    return data ? toSubscription(data as Row) : null;
  }

  async getSubscriptionByCustomer(customerId: string): Promise<SubscriptionRecord | null> {
    const { data, error } = await this.db
      .from("subscriptions")
      .select("*")
      .eq("stripe_customer_id", customerId)
      .maybeSingle();
    if (error) fail("getSubscriptionByCustomer", error);
    return data ? toSubscription(data as Row) : null;
  }

  async upsertSubscription(
    input: Omit<SubscriptionRecord, "id"> & { id?: string },
  ): Promise<SubscriptionRecord> {
    const payload = {
      ...(input.id ? { id: input.id } : {}),
      user_id: input.user_id,
      plan: input.plan,
      status: input.status,
      stripe_customer_id: input.stripe_customer_id,
      stripe_subscription_id: input.stripe_subscription_id,
      current_period_end: input.current_period_end,
      updated_at: input.updated_at,
      ...(input.last_event_at !== undefined ? { last_event_at: input.last_event_at } : {}),
    };
    const { data, error } = await this.db
      .from("subscriptions")
      .upsert(payload, { onConflict: "user_id" })
      .select("*")
      .single();
    if (error) fail("upsertSubscription", error);
    return toSubscription(data as Row);
  }

  async recordUsage(input: Omit<UsageRecord, "id" | "completed_at">): Promise<UsageRecord> {
    const { data, error } = await this.db
      .from("usage_logs")
      .insert({
        user_id: input.user_id,
        api_key_id: input.api_key_id,
        tool: input.tool,
        tokens_in: input.tokens_in,
        tokens_out: input.tokens_out,
        latency_ms: input.latency_ms,
        cached: input.cached,
        billable: input.billable,
        period_month: input.period_month,
        created_at: input.created_at,
        completed_at: input.created_at,
      })
      .select("*")
      .single();
    if (error) fail("recordUsage", error);
    return toUsage(data as Row);
  }

  async reserveUsage(
    input: Omit<UsageRecord, "id" | "completed_at">,
    limit: number,
  ): Promise<{ id: string | null; allowed: boolean; used: number }> {
    const { data, error } = await this.db.rpc("reserve_usage", {
      p_user_id: input.user_id,
      p_period: input.period_month,
      p_limit: limit,
      p_tool: input.tool,
      p_api_key_id: input.api_key_id,
      p_created_at: input.created_at,
    });
    if (error) fail("reserveUsage", error);
    const row = (Array.isArray(data) ? data[0] : data) as Row | null;
    if (!row) fail("reserveUsage", { message: "no reservation row returned" });
    return {
      id: row.id ? String(row.id) : null,
      allowed: row.allowed === true,
      used: Number(row.used ?? 0),
    };
  }

  async completeUsage(
    id: string,
    input: { tokensIn: number; tokensOut: number; latencyMs: number },
  ): Promise<void> {
    const { error } = await this.db
      .from("usage_logs")
      .update({
        tokens_in: input.tokensIn,
        tokens_out: input.tokensOut,
        latency_ms: input.latencyMs,
        completed_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) fail("completeUsage", error);
  }

  async releaseUsage(id: string): Promise<void> {
    const { error } = await this.db.from("usage_logs").delete().eq("id", id);
    if (error) fail("releaseUsage", error);
  }

  async countBillableUsage(userId: string, period: string): Promise<number> {
    const { count, error } = await this.db
      .from("usage_logs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("period_month", period)
      .eq("billable", true);
    if (error) fail("countBillableUsage", error);
    return count ?? 0;
  }

  async usageSummary(userId: string, period: string): Promise<UsageSummary> {
    const { data, error } = await this.db
      .from("usage_logs")
      .select("tool,tokens_in,tokens_out,billable,cached")
      .eq("user_id", userId)
      .eq("period_month", period)
      .not("completed_at", "is", null);
    if (error) fail("usageSummary", error);
    const rows = (data ?? []) as Row[];
    const byTool: Record<string, number> = {};
    let billable = 0;
    let cached = 0;
    let tokensIn = 0;
    let tokensOut = 0;
    for (const row of rows) {
      const tool = String(row.tool);
      byTool[tool] = (byTool[tool] ?? 0) + 1;
      if (row.billable) billable += 1;
      if (row.cached) cached += 1;
      tokensIn += Number(row.tokens_in ?? 0);
      tokensOut += Number(row.tokens_out ?? 0);
    }
    return {
      period,
      total: rows.length,
      billable,
      cached,
      tokens_in: tokensIn,
      tokens_out: tokensOut,
      by_tool: byTool,
    };
  }

  async usageByDay(userId: string, days: number, now: Date = new Date()): Promise<UsageDay[]> {
    const start = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1)),
    );
    const { data, error } = await this.db
      .from("usage_logs")
      .select("created_at,billable")
      .eq("user_id", userId)
      .not("completed_at", "is", null)
      .gte("created_at", start.toISOString());
    if (error) fail("usageByDay", error);
    const buckets = new Map<string, UsageDay>();
    for (let i = 0; i < days; i += 1) {
      const d = new Date(start.getTime() + i * 86_400_000);
      const key = d.toISOString().slice(0, 10);
      buckets.set(key, { date: key, calls: 0, billable: 0 });
    }
    for (const row of (data ?? []) as Row[]) {
      const key = String(row.created_at).slice(0, 10);
      const bucket = buckets.get(key);
      if (!bucket) continue;
      bucket.calls += 1;
      if (row.billable) bucket.billable += 1;
    }
    return [...buckets.values()];
  }

  async recentUsage(userId: string, limit: number): Promise<UsageRecord[]> {
    const { data, error } = await this.db
      .from("usage_logs")
      .select("*")
      .eq("user_id", userId)
      .not("completed_at", "is", null)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) fail("recentUsage", error);
    return (data ?? []).map((row) => toUsage(row as Row));
  }

  async cacheGet(key: string): Promise<{ output: unknown; hits: number; created_at: string } | null> {
    const { data, error } = await this.db
      .from("cache")
      .select("output,expires_at,hits,created_at")
      .eq("key", key)
      .maybeSingle();
    if (error) fail("cacheGet", error);
    if (!data) return null;
    const row = data as Row;
    if (Date.parse(String(row.expires_at)) <= Date.now()) {
      await this.db.from("cache").delete().eq("key", key);
      return null;
    }
    const hits = Number(row.hits ?? 0) + 1;
    await this.db.from("cache").update({ hits }).eq("key", key);
    return { output: row.output, hits, created_at: String(row.created_at) };
  }

  async cacheSet(input: {
    key: string;
    tool: string;
    output: unknown;
    ttlSeconds: number;
  }): Promise<void> {
    const now = Date.now();
    const { error } = await this.db.from("cache").upsert(
      {
        key: input.key,
        tool: input.tool,
        output: input.output,
        created_at: new Date(now).toISOString(),
        expires_at: new Date(now + input.ttlSeconds * 1000).toISOString(),
      },
      { onConflict: "key" },
    );
    if (error) fail("cacheSet", error);
  }

  async purgeExpiredCache(now: Date = new Date()): Promise<number> {
    const { data, error } = await this.db
      .from("cache")
      .delete()
      .lt("expires_at", now.toISOString())
      .select("key");
    if (error) fail("purgeExpiredCache", error);
    return data?.length ?? 0;
  }
}
