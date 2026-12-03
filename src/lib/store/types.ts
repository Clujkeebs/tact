import type {
  AnalyticsEventName,
  ApiKeyRecord,
  CacheRecord,
  SubscriptionRecord,
  UsageDay,
  UsageRecord,
  UsageSummary,
  UserRecord,
} from "../types";

/**
 * Storage contract. Two adapters implement it:
 *  - `SupabaseStore` (production: Postgres + RLS)
 *  - `LocalStore` (local development and tests: a JSON file under .data/)
 *
 * The interface is deliberately small and JSON-shaped so both adapters stay in
 * sync, and so the whole API can be tested without a database.
 */
export interface Store {
  upsertUser(input: { email: string; id?: string }): Promise<UserRecord>;
  getUserById(id: string): Promise<UserRecord | null>;
  getUserByEmail(email: string): Promise<UserRecord | null>;
  setStripeCustomer(userId: string, customerId: string | null): Promise<void>;

  createApiKey(input: {
    userId: string;
    name: string;
    hash: string;
    prefix: string;
    lastFour: string;
  }): Promise<ApiKeyRecord>;
  listApiKeys(userId: string): Promise<ApiKeyRecord[]>;
  findApiKeyByHash(hash: string): Promise<ApiKeyRecord | null>;
  revokeApiKeys(userId: string): Promise<number>;
  touchApiKey(id: string): Promise<void>;

  getSubscription(userId: string): Promise<SubscriptionRecord | null>;
  getSubscriptionByCustomer(customerId: string): Promise<SubscriptionRecord | null>;
  upsertSubscription(
    input: Omit<SubscriptionRecord, "id"> & { id?: string },
  ): Promise<SubscriptionRecord>;

  /**
   * Insert a call that is already complete (a cache hit or an unmetered tool).
   * The store stamps `completed_at`; callers cannot claim completion.
   */
  recordUsage(input: Omit<UsageRecord, "id" | "completed_at">): Promise<UsageRecord>;
  /**
   * Atomically count billable rows and, when below `limit`, insert one
   * reservation row. Concurrent callers cannot both take the last unit. The
   * row is a quota hold, not a completed call, until `completeUsage` runs.
   */
  reserveUsage(
    input: Omit<UsageRecord, "id" | "completed_at">,
    limit: number,
  ): Promise<{ id: string | null; allowed: boolean; used: number }>;
  /**
   * Upsert a completed call under its reservation id. Idempotent: a retry after
   * a lost response updates the same row instead of adding a second, and a row
   * missing after an ambiguous write is recreated completed.
   */
  completeUsage(
    record: Omit<UsageRecord, "completed_at">,
    input: { tokensIn: number; tokensOut: number; latencyMs: number },
  ): Promise<void>;
  releaseUsage(id: string): Promise<void>;
  countBillableUsage(userId: string, period: string): Promise<number>;
  usageSummary(userId: string, period: string): Promise<UsageSummary>;
  usageByDay(userId: string, days: number, now?: Date): Promise<UsageDay[]>;
  /** Completed calls only, newest first. A reservation is never returned. */
  recentUsage(userId: string, limit: number): Promise<UsageRecord[]>;

  cacheGet(key: string): Promise<{ output: unknown; hits: number; created_at: string } | null>;
  cacheSet(input: { key: string; tool: string; output: unknown; ttlSeconds: number }): Promise<void>;
  purgeExpiredCache(now?: Date): Promise<number>;

  /**
   * Idempotency for Stripe. `claim` reserves an event id and returns false when
   * it is already processing or done; a `processing` claim older than five
   * minutes is reclaimable so a crashed worker does not lose the event. `complete`
   * marks it done; `release` deletes the claim after a handler failure so the
   * Stripe retry can run.
   */
  claimStripeEvent(eventId: string, type: string): Promise<boolean>;
  completeStripeEvent(eventId: string): Promise<void>;
  releaseStripeEvent(eventId: string): Promise<void>;

  /**
   * Per-account mutex around Checkout creation. Returns false when another
   * request holds the lock. `ttlSeconds` bounds a crashed holder.
   */
  acquireCheckoutLock(userId: string, ttlSeconds: number): Promise<boolean>;
  releaseCheckoutLock(userId: string): Promise<void>;

  /** Persist the account-level analytics choice made in the consent banner. */
  setAnalyticsConsent(userId: string, granted: boolean): Promise<void>;

  /**
   * Append a product event. Returns false when `dedupeKey` was already recorded,
   * so a retry or a second dashboard load cannot double count a conversion.
   */
  recordAnalyticsEvent(input: {
    name: AnalyticsEventName;
    userId: string | null;
    dedupeKey: string | null;
    properties?: Record<string, string | number | boolean>;
  }): Promise<boolean>;
}

export type {
  AnalyticsEventName,
  ApiKeyRecord,
  CacheRecord,
  SubscriptionRecord,
  UsageDay,
  UsageRecord,
  UsageSummary,
  UserRecord,
};
