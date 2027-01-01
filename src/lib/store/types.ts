import type { ActivationCounts, CountRequest } from "../activation-counts";
import type { AccountQuery, AccountRow } from "../operator";
import type {
  Acquisition,
  AnalyticsEventName,
  ApiKeyRecord,
  CacheRecord,
  LeadKind,
  LeadRecord,
  ProjectActivity,
  ProjectRecord,
  SavedPromptRecord,
  SubscriptionRecord,
  UsageDay,
  UsageRecord,
  UsageSummary,
  UserRecord,
} from "../types";

/**
 * Storage contract. Three adapters implement it:
 *  - `SupabaseStore` (production: Postgres + RLS through PostgREST)
 *  - `PostgresStore` (production: any Postgres, e.g. Neon, over a direct connection)
 *  - `LocalStore` (local development and tests: a JSON file under .data/)
 *
 * The interface is deliberately small and JSON-shaped so both adapters stay in
 * sync, and so the whole API can be tested without a database.
 */
export interface Store {
  /** Server-only operator view. Authorize before reading either projection. */
  countRegistrations(since: string, until: string): Promise<number>;
  activationCounts?(request: CountRequest): Promise<ActivationCounts[]>;
  accountPage(query: AccountQuery): Promise<AccountRow[]>;
  upsertUser(input: { email: string; id?: string }): Promise<UserRecord>;
  getUserById(id: string): Promise<UserRecord | null>;
  getUserByEmail(email: string): Promise<UserRecord | null>;
  setStripeCustomer(userId: string, customerId: string | null): Promise<void>;

  /**
   * Password sign-in (plain Postgres deployments). Only the scrypt digest is
   * stored, and it is kept off `UserRecord` so it never reaches a page or log.
   */
  getPasswordHash(userId: string): Promise<string | null>;
  /**
   * Set the digest only if the account has none, and report whether this call
   * set it. Two simultaneous sign-ups for one new address cannot overwrite each
   * other: the loser must verify against the winner's password.
   */
  setPasswordHashIfUnset(userId: string, hash: string): Promise<boolean>;
  /**
   * Give a guest account its email and password in one write (see auth/guest). Null when the account is not a
   * guest any more, was deleted, or the address is taken: nothing is changed then.
   */
  claimGuest(userId: string, input: { email: string; hash: string | null }): Promise<UserRecord | null>;
  /** Swap the digest only while it is still `before`, so a reset link works once even when opened twice at the same time. */
  replacePasswordHash(userId: string, before: string | null, hash: string): Promise<boolean>;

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
  /** Write only if the key is free or expired, and report whether this call wrote it. Two callers cannot both win. */
  cacheAdd(input: { key: string; tool: string; output: unknown; ttlSeconds: number }): Promise<boolean>;
  cacheDelete(key: string): Promise<void>;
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
   * Store the first-touch campaign snapshot. Only the first call has an effect:
   * a later visit with different labels must not rewrite acquisition history.
   * Best-effort at the call site — attribution never fails a sign-in.
   */
  recordAcquisition(userId: string, acquisition: Acquisition): Promise<void>;

  /** Saved prompts, most recently updated first. */
  listSavedPrompts(userId: string): Promise<SavedPromptRecord[]>;
  /**
   * Create or update (by `name`) one of the account's saved prompts. Returns
   * null when the name is new and the account already holds `limit` prompts.
   */
  upsertSavedPrompt(
    input: { userId: string; name: string; title: string; body: string; base: string | null },
    limit: number,
  ): Promise<SavedPromptRecord | null>;
  /** Delete one of the account's prompts; false when it was not theirs or is gone. */
  deleteSavedPrompt(userId: string, id: string): Promise<boolean>;

  /**
   * Store a public-form lead. Waitlist rows are unique per (lowercased) email:
   * a repeat sign-up returns the existing row with `duplicate: true`.
   */
  createLead(
    input: Omit<LeadRecord, "id" | "status" | "created_at">,
  ): Promise<{ lead: LeadRecord; duplicate: boolean }>;
  /** Newest first, optionally one kind only. Operator view. */
  listLeads(options: { kind?: LeadKind; limit: number }): Promise<LeadRecord[]>;
  countLeads(): Promise<Record<LeadKind, number>>;
  /** Mark a lead handled (or new again); false when it does not exist. */
  setLeadStatus(id: string, status: LeadRecord["status"]): Promise<boolean>;

  /** The account's projects, newest edit first, without their documents' history. */
  listProjects(userId: string): Promise<ProjectRecord[]>;
  getProject(userId: string, id: string): Promise<ProjectRecord | null>;
  /** Null when the account already holds `limit` projects. */
  createProject(
    input: { userId: string; name: string; doc: unknown; template: string | null; sourceUrl: string | null; by: ProjectActivity["by"]; summary: string },
    limit: number,
  ): Promise<ProjectRecord | null>;
  /**
   * Save a new document if the stored version still equals `expectedVersion`.
   * `conflict` means someone else saved first: re-read, re-apply, retry.
   */
  saveProject(
    userId: string,
    id: string,
    input: { doc: unknown; name?: string; expectedVersion: number; by: ProjectActivity["by"]; summary: string },
  ): Promise<{ project: ProjectRecord } | { conflict: true } | null>;
  deleteProject(userId: string, id: string): Promise<boolean>;

  /**
   * Self-serve account deletion. Revokes and removes every API key, deletes the
   * account's usage, subscription, saved-prompt, project and lead rows, unlinks (but keeps) analytics
   * counters, and leaves a tombstone row so the same address cannot silently
   * register again. Returns how many keys were revoked so the caller can report
   * it; `deleted` is false when the account was already gone.
   */
  deleteAccount(userId: string): Promise<{ deleted: boolean; revokedKeys: number }>;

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
  SavedPromptRecord,
  SubscriptionRecord,
  UsageDay,
  UsageRecord,
  UsageSummary,
  UserRecord,
};
