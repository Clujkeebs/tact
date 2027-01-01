import { isInternal, type CountRequest } from "../activation-counts";
import { isGuest } from "../auth/guest";
import { isAdmin } from "../leads";
import { pageSize, type AccountQuery, type AccountRow } from "../operator";
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import type {
  Acquisition,
  AnalyticsEventName,
  AnalyticsEventRecord,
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
import type { Store } from "./types";

/**
 * JSON-file store for local development and tests.
 *
 * Not intended for multi-instance production: writes are serialised per process
 * and the whole dataset lives in memory. Use one instance per directory (the
 * resolver caches it); two instances over the same directory would not share the
 * mutation lock. It exists so `git clone && npm run dev` works with zero external
 * services, and so the test suite can exercise real quota and cache behaviour
 * without a Postgres instance.
 */

interface LocalDb {
  version: number;
  users: UserRecord[];
  api_keys: ApiKeyRecord[];
  subscriptions: SubscriptionRecord[];
  usage_logs: UsageRecord[];
  cache: CacheRecord[];
  analytics_events: AnalyticsEventRecord[];
  saved_prompts: SavedPromptRecord[];
  leads: LeadRecord[];
  projects: ProjectRecord[];
  /** scrypt digests by user id, kept apart from `users` so a record never carries one. */
  passwords: Record<string, string>;
  stripe_events: {
    id: string;
    type: string;
    status: "processing" | "done";
    claimed_at: string;
    processed_at: string | null;
  }[];
}

function emptyDb(): LocalDb {
  return {
    version: 2,
    users: [],
    api_keys: [],
    subscriptions: [],
    usage_logs: [],
    cache: [],
    analytics_events: [],
    saved_prompts: [],
    leads: [],
    projects: [],
    passwords: {},
    stripe_events: [],
  };
}

export function localDataDir(): string {
  return process.env.LOCAL_DATA_DIR
    ? path.resolve(process.env.LOCAL_DATA_DIR)
    : path.join(process.cwd(), ".data");
}

const globalForLocal = globalThis as unknown as { __tactLocalStores?: Map<string, LocalStore> };

/** One instance per directory per process, so writes never interleave. */
export function localStore(dir: string = localDataDir()): LocalStore {
  const map = (globalForLocal.__tactLocalStores ??= new Map());
  const existing = map.get(dir);
  if (existing) return existing;
  const store = new LocalStore(dir);
  map.set(dir, store);
  return store;
}

export class LocalStore implements Store {
  private db: LocalDb = emptyDb();
  private loaded = false;
  private loadPromise: Promise<void> | null = null;
  private writeChain: Promise<void> = Promise.resolve();
  private readonly checkoutLocks = new Map<string, number>();
  private readonly file: string;

  constructor(private readonly dir: string) {
    this.file = path.join(dir, "store.json");
  }

  private async load(): Promise<void> {
    if (this.loaded) return;
    if (this.loadPromise) return this.loadPromise;
    this.loadPromise = (async () => {
      await fs.mkdir(this.dir, { recursive: true });
      let version = 1;
      try {
        const raw = await fs.readFile(this.file, "utf8");
        const parsed = JSON.parse(raw) as Partial<LocalDb>;
        version = parsed.version ?? 1;
        this.db = {
          version,
          users: parsed.users ?? [],
          api_keys: parsed.api_keys ?? [],
          subscriptions: parsed.subscriptions ?? [],
          usage_logs: parsed.usage_logs ?? [],
          cache: parsed.cache ?? [],
          analytics_events: parsed.analytics_events ?? [],
          saved_prompts: parsed.saved_prompts ?? [],
          leads: parsed.leads ?? [],
          projects: parsed.projects ?? [],
          passwords: parsed.passwords ?? {},
          stripe_events: parsed.stripe_events ?? [],
        };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        this.db = emptyDb();
      }
      // One-time migration from the pre-completed_at schema. Only a row that
      // lacks the field is pre-marker; a row with an explicit null is a hold
      // written after the marker and must stay a hold (G8).
      let migrated = false;
      if (version < 2) {
        this.db.usage_logs = this.db.usage_logs.map((row) => {
          const stored = row as Omit<UsageRecord, "completed_at"> & {
            completed_at?: string | null;
          };
          return "completed_at" in stored ? row : { ...row, completed_at: row.created_at };
        });
        this.db.version = 2;
        migrated = true;
      }

      // Drop expired cache entries on boot.
      const now = Date.now();
      this.db.cache = this.db.cache.filter((entry) => Date.parse(entry.expires_at) > now);
      this.loaded = true;
      if (migrated) await this.persist();
    })();
    return this.loadPromise;
  }

  private persist(): Promise<void> {
    const snapshot = JSON.stringify(this.db);
    const tmp = `${this.file}.tmp`;
    this.writeChain = this.writeChain
      .then(async () => {
        await fs.writeFile(tmp, snapshot, "utf8");
        await fs.rename(tmp, this.file);
      })
      .catch((error) => {
        // Surface write failures in dev logs without breaking the request.
        console.error("[tact] local store write failed", error);
      });
    return this.writeChain;
  }

  private async read<T>(fn: () => T): Promise<T> {
    await this.load();
    return fn();
  }

  private async mutate<T>(fn: () => T): Promise<T> {
    await this.load();
    const result = fn();
    await this.persist();
    return result;
  }

  async upsertUser(input: { email: string; id?: string }): Promise<UserRecord> {
    const email = input.email.trim().toLowerCase();
    return this.mutate(() => {
      const existing = this.db.users.find((u) => u.email === email);
      if (existing) return existing;
      const user: UserRecord = {
        id: input.id ?? randomUUID(),
        email,
        created_at: new Date().toISOString(),
        stripe_customer_id: null,
        analytics_consent: false,
      };
      this.db.users.push(user);
      return user;
    });
  }

  async getUserById(id: string): Promise<UserRecord | null> {
    return this.read(() => this.db.users.find((u) => u.id === id) ?? null);
  }

  async getUserByEmail(email: string): Promise<UserRecord | null> {
    const normalized = email.trim().toLowerCase();
    return this.read(() => this.db.users.find((u) => u.email === normalized) ?? null);
  }

  async setStripeCustomer(userId: string, customerId: string | null): Promise<void> {
    await this.mutate(() => {
      const user = this.db.users.find((u) => u.id === userId);
      if (user) user.stripe_customer_id = customerId;
    });
  }

  async getPasswordHash(userId: string): Promise<string | null> {
    return this.read(() => this.db.passwords[userId] ?? null);
  }

  async setPasswordHashIfUnset(userId: string, hash: string): Promise<boolean> {
    return this.mutate(() => {
      if (this.db.passwords[userId]) return false;
      this.db.passwords[userId] = hash;
      return true;
    });
  }

  async claimGuest(userId: string, { email, hash }: { email: string; hash: string | null }): Promise<UserRecord | null> {
    const address = email.trim().toLowerCase();
    return this.mutate(() => {
      const user = this.db.users.find((u) => u.id === userId && !u.deleted_at && isGuest(u.email));
      if (!user || this.db.passwords[userId] || this.db.users.some((u) => u.email === address)) return null;
      user.email = address;
      if (hash) this.db.passwords[userId] = hash;
      return user;
    });
  }

  async replacePasswordHash(userId: string, before: string | null, hash: string): Promise<boolean> {
    return this.mutate(() => {
      if (!this.db.users.some((u) => u.id === userId && !u.deleted_at) || (this.db.passwords[userId] ?? null) !== before) return false;
      this.db.passwords[userId] = hash;
      return true;
    });
  }

  async setAnalyticsConsent(userId: string, granted: boolean): Promise<void> {
    await this.mutate(() => {
      const user = this.db.users.find((u) => u.id === userId);
      if (user) user.analytics_consent = granted;
    });
  }

  async recordAcquisition(userId: string, acquisition: Acquisition): Promise<void> {
    await this.mutate(() => {
      const user = this.db.users.find((u) => u.id === userId);
      // First touch wins: never overwrite an existing snapshot.
      if (user && !user.acquisition) user.acquisition = acquisition;
    });
  }

  async listSavedPrompts(userId: string): Promise<SavedPromptRecord[]> {
    return this.read(() =>
      this.db.saved_prompts
        .filter((row) => row.user_id === userId)
        .sort((a, b) => (a.updated_at === b.updated_at ? a.name.localeCompare(b.name) : a.updated_at < b.updated_at ? 1 : -1))
        .map((row) => ({ ...row })),
    );
  }

  async upsertSavedPrompt(
    input: { userId: string; name: string; title: string; body: string; base: string | null },
    limit: number,
  ): Promise<SavedPromptRecord | null> {
    return this.mutate(() => {
      const now = new Date().toISOString();
      const mine = this.db.saved_prompts.filter((row) => row.user_id === input.userId);
      const existing = mine.find((row) => row.name === input.name);
      if (existing) {
        Object.assign(existing, { title: input.title, body: input.body, base: input.base, updated_at: now });
        return { ...existing };
      }
      if (mine.length >= limit) return null;
      const record: SavedPromptRecord = {
        id: randomUUID(),
        user_id: input.userId,
        name: input.name,
        title: input.title,
        body: input.body,
        base: input.base,
        created_at: now,
        updated_at: now,
      };
      this.db.saved_prompts.push(record);
      return { ...record };
    });
  }

  async deleteSavedPrompt(userId: string, id: string): Promise<boolean> {
    return this.mutate(() => {
      const before = this.db.saved_prompts.length;
      this.db.saved_prompts = this.db.saved_prompts.filter((row) => !(row.id === id && row.user_id === userId));
      return this.db.saved_prompts.length < before;
    });
  }

  async listProjects(userId: string): Promise<ProjectRecord[]> {
    return this.read(() =>
      this.db.projects
        .filter((row) => row.user_id === userId)
        .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1))
        .map((row) => structuredClone(row)),
    );
  }

  async getProject(userId: string, id: string): Promise<ProjectRecord | null> {
    return this.read(() => {
      const row = this.db.projects.find((item) => item.id === id && item.user_id === userId);
      return row ? structuredClone(row) : null;
    });
  }

  async createProject(
    input: { userId: string; name: string; doc: unknown; template: string | null; sourceUrl: string | null; by: ProjectActivity["by"]; summary: string },
    limit: number,
  ): Promise<ProjectRecord | null> {
    return this.mutate(() => {
      if (this.db.projects.filter((row) => row.user_id === input.userId).length >= limit) return null;
      const now = new Date().toISOString();
      const record: ProjectRecord = {
        id: randomUUID(),
        user_id: input.userId,
        name: input.name,
        doc: structuredClone(input.doc),
        template: input.template,
        source_url: input.sourceUrl,
        version: 1,
        updated_by: input.by,
        activity: [{ at: now, by: input.by, summary: input.summary }],
        created_at: now,
        updated_at: now,
      };
      this.db.projects.push(record);
      return structuredClone(record);
    });
  }

  async saveProject(
    userId: string,
    id: string,
    input: { doc: unknown; name?: string; expectedVersion: number; by: ProjectActivity["by"]; summary: string },
  ): Promise<{ project: ProjectRecord } | { conflict: true } | null> {
    return this.mutate(() => {
      const row = this.db.projects.find((item) => item.id === id && item.user_id === userId);
      if (!row) return null;
      if (row.version !== input.expectedVersion) return { conflict: true as const };
      const now = new Date().toISOString();
      row.doc = structuredClone(input.doc);
      if (input.name) row.name = input.name;
      row.version += 1;
      row.updated_by = input.by;
      row.updated_at = now;
      row.activity = [{ at: now, by: input.by, summary: input.summary }, ...row.activity].slice(0, 40);
      return { project: structuredClone(row) };
    });
  }

  async deleteProject(userId: string, id: string): Promise<boolean> {
    return this.mutate(() => {
      const before = this.db.projects.length;
      this.db.projects = this.db.projects.filter((row) => !(row.id === id && row.user_id === userId));
      return this.db.projects.length < before;
    });
  }

  async createLead(
    input: Omit<LeadRecord, "id" | "status" | "created_at">,
  ): Promise<{ lead: LeadRecord; duplicate: boolean }> {
    return this.mutate(() => {
      const email = input.email.trim().toLowerCase();
      if (input.kind === "waitlist") {
        const existing = this.db.leads.find((row) => row.kind === "waitlist" && row.email === email);
        if (existing) return { lead: { ...existing }, duplicate: true };
      }
      const lead: LeadRecord = { ...input, email, id: randomUUID(), status: "new", created_at: new Date().toISOString() };
      this.db.leads.push(lead);
      return { lead: { ...lead }, duplicate: false };
    });
  }

  async listLeads(options: { kind?: LeadKind; limit: number }): Promise<LeadRecord[]> {
    return this.read(() =>
      this.db.leads
        .map((row, index) => ({ row, index }))
        .filter(({ row }) => !options.kind || row.kind === options.kind)
        // Insertion order breaks a same-millisecond tie, newest first.
        .sort((a, b) =>
          a.row.created_at === b.row.created_at
            ? b.index - a.index
            : a.row.created_at < b.row.created_at
              ? 1
              : -1,
        )
        .slice(0, options.limit)
        .map(({ row }) => ({ ...row })),
    );
  }

  async activationCounts({ actor, until, tools }: CountRequest) {
    if (!isAdmin(actor)) throw new Error("Administrator required");
    return this.read(() => {
      const receipts = new Map<string, Set<string>>();
      for (const row of this.db.usage_logs) {
        if (!row.completed_at || row.completed_at >= until || row.created_at >= until) continue;
        const used = receipts.get(row.user_id) ?? new Set<string>();
        used.add(row.tool);
        receipts.set(row.user_id, used);
      }
      const plans = new Map(this.db.subscriptions.map(s => [s.user_id, s]));
      return [0, 30, 7].map(days => {
        const since = new Date(Date.parse(until) - days * 86400000).toISOString();
        const counts = { days, registered: 0, outside: 0, guests: 0, started: 0, result: 0, silent: 0, active: 0 };
        for (const user of this.db.users) {
          if (user.deleted_at || user.created_at >= until || (days && user.created_at < since)) continue;
          counts.registered++;
          if (isInternal(user.email)) continue;
          counts.outside++;
          if (isGuest(user.email)) counts.guests++;
          const used = receipts.get(user.id);
          if (!used) counts.silent++;
          if (used?.has("start")) counts.started++;
          if (tools.some(tool => used?.has(tool))) counts.result++;
          const sub = plans.get(user.id);
          if (sub?.status === "active" && sub.plan !== "free" && sub.stripe_subscription_id?.trim()) counts.active++;
        }
        return counts;
      });
    });
  }

  async countRegistrations(since: string, until: string): Promise<number> {
    return this.read(() => this.db.users.filter(u => !u.deleted_at && u.created_at >= since && u.created_at < until).length);
  }

  async accountPage({ offset, status }: AccountQuery): Promise<AccountRow[]> {
    return this.read(() => {
      const plans = new Map(this.db.subscriptions.map(s => [s.user_id, s]));
      return this.db.users.filter(u => !u.deleted_at && (!status || plans.get(u.id)?.status === status))
        .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
        .slice(offset, offset + pageSize + 1).map(({ id, email, created_at }) => {
          const s = plans.get(id);
          return { email, created_at, subscription: s ? { plan: s.plan, status: s.status, updated_at: s.updated_at } : null };
        });
    });
  }

  async countLeads(): Promise<Record<LeadKind, number>> {
    return this.read(() => ({
      waitlist: this.db.leads.filter((row) => row.kind === "waitlist").length,
      contact: this.db.leads.filter((row) => row.kind === "contact").length,
    }));
  }

  async setLeadStatus(id: string, status: LeadRecord["status"]): Promise<boolean> {
    return this.mutate(() => {
      const lead = this.db.leads.find((row) => row.id === id);
      if (!lead) return false;
      lead.status = status;
      return true;
    });
  }

  async deleteAccount(userId: string): Promise<{ deleted: boolean; revokedKeys: number }> {
    return this.mutate(() => {
      const now = new Date().toISOString();
      let revokedKeys = 0;
      for (const key of this.db.api_keys) {
        if (key.user_id === userId && !key.revoked_at) {
          key.revoked_at = now;
          revokedKeys += 1;
        }
      }
      this.db.api_keys = this.db.api_keys.filter((key) => key.user_id !== userId);
      this.db.usage_logs = this.db.usage_logs.filter((row) => row.user_id !== userId);
      this.db.subscriptions = this.db.subscriptions.filter((row) => row.user_id !== userId);
      this.checkoutLocks.delete(userId);
      this.db.saved_prompts = this.db.saved_prompts.filter((row) => row.user_id !== userId);
      this.db.projects = this.db.projects.filter((row) => row.user_id !== userId);
      const owner = this.db.users.find((row) => row.id === userId);
      if (owner) this.db.leads = this.db.leads.filter((row) => row.email !== owner.email.toLowerCase());
      delete this.db.passwords[userId];
      // Analytics counters survive without the account link, as /privacy says.
      for (const event of this.db.analytics_events) {
        if (event.user_id === userId) event.user_id = null;
      }
      const user = this.db.users.find((row) => row.id === userId);
      const alreadyDeleted = Boolean(user?.deleted_at);
      if (user) user.acquisition = null;
      if (user && !alreadyDeleted) user.deleted_at = now;
      // A retry reports the account as already deleted instead of pretending it
      // transitioned twice.
      return { deleted: Boolean(user) && !alreadyDeleted, revokedKeys };
    });
  }

  async recordAnalyticsEvent(input: {
    name: AnalyticsEventName;
    userId: string | null;
    dedupeKey: string | null;
    properties?: Record<string, string | number | boolean>;
  }): Promise<boolean> {
    return this.mutate(() => {
      if (input.dedupeKey && this.db.analytics_events.some((e) => e.dedupe_key === input.dedupeKey)) {
        return false;
      }
      const record: AnalyticsEventRecord = {
        id: randomUUID(),
        name: input.name,
        user_id: input.userId,
        dedupe_key: input.dedupeKey,
        properties: input.properties ?? {},
        created_at: new Date().toISOString(),
      };
      this.db.analytics_events.push(record);
      if (this.db.analytics_events.length > 20_000) {
        this.db.analytics_events = this.db.analytics_events.slice(-15_000);
      }
      return true;
    });
  }

  async claimStripeEvent(eventId: string, type: string): Promise<boolean> {
    return this.mutate(() => {
      const now = Date.now();
      const existing = this.db.stripe_events.find((event) => event.id === eventId);
      if (existing) {
        if ((existing.status ?? "done") === "done") return false;
        const claimedAt = Date.parse(existing.claimed_at ?? "");
        if (Number.isFinite(claimedAt) && now - claimedAt < 5 * 60_000) return false;
        existing.status = "processing";
        existing.claimed_at = new Date(now).toISOString();
        existing.processed_at = null;
        return true;
      }
      this.db.stripe_events.push({
        id: eventId,
        type,
        status: "processing",
        claimed_at: new Date(now).toISOString(),
        processed_at: null,
      });
      if (this.db.stripe_events.length > 5_000) {
        this.db.stripe_events = this.db.stripe_events.slice(-5_000);
      }
      return true;
    });
  }

  async completeStripeEvent(eventId: string): Promise<void> {
    await this.mutate(() => {
      const event = this.db.stripe_events.find((item) => item.id === eventId);
      if (event) {
        event.status = "done";
        event.processed_at = new Date().toISOString();
      }
    });
  }

  async releaseStripeEvent(eventId: string): Promise<void> {
    await this.mutate(() => {
      this.db.stripe_events = this.db.stripe_events.filter((event) => event.id !== eventId);
    });
  }

  async acquireCheckoutLock(userId: string, ttlSeconds: number): Promise<boolean> {
    const now = Date.now();
    const until = this.checkoutLocks.get(userId) ?? 0;
    if (until > now) return false;
    this.checkoutLocks.set(userId, now + ttlSeconds * 1000);
    return true;
  }

  async releaseCheckoutLock(userId: string): Promise<void> {
    this.checkoutLocks.delete(userId);
  }

  async createApiKey(input: {
    userId: string;
    name: string;
    hash: string;
    prefix: string;
    lastFour: string;
  }): Promise<ApiKeyRecord> {
    return this.mutate(() => {
      const record: ApiKeyRecord = {
        id: randomUUID(),
        user_id: input.userId,
        name: input.name,
        key_hash: input.hash,
        key_prefix: input.prefix,
        last_four: input.lastFour,
        created_at: new Date().toISOString(),
        last_used_at: null,
        revoked_at: null,
      };
      this.db.api_keys.push(record);
      return record;
    });
  }

  async listApiKeys(userId: string): Promise<ApiKeyRecord[]> {
    return this.read(() =>
      this.db.api_keys
        .filter((k) => k.user_id === userId)
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
    );
  }

  async findApiKeyByHash(hash: string): Promise<ApiKeyRecord | null> {
    return this.read(() => this.db.api_keys.find((k) => k.key_hash === hash) ?? null);
  }

  async revokeApiKeys(userId: string): Promise<number> {
    return this.mutate(() => {
      const now = new Date().toISOString();
      let count = 0;
      for (const key of this.db.api_keys) {
        if (key.user_id === userId && !key.revoked_at) {
          key.revoked_at = now;
          count += 1;
        }
      }
      return count;
    });
  }

  async touchApiKey(id: string): Promise<void> {
    await this.mutate(() => {
      const key = this.db.api_keys.find((k) => k.id === id);
      if (key) key.last_used_at = new Date().toISOString();
    });
  }

  async getSubscription(userId: string): Promise<SubscriptionRecord | null> {
    return this.read(() => this.db.subscriptions.find((s) => s.user_id === userId) ?? null);
  }

  async getSubscriptionByCustomer(customerId: string): Promise<SubscriptionRecord | null> {
    return this.read(
      () => this.db.subscriptions.find((s) => s.stripe_customer_id === customerId) ?? null,
    );
  }

  async upsertSubscription(
    input: Omit<SubscriptionRecord, "id"> & { id?: string },
  ): Promise<SubscriptionRecord> {
    return this.mutate(() => {
      const existing = this.db.subscriptions.find((s) => s.user_id === input.user_id);
      if (existing) {
        const { last_event_at, ...rest } = input;
        Object.assign(existing, rest, {
          id: existing.id,
          last_event_at: last_event_at ?? existing.last_event_at ?? null,
        });
        return existing;
      }
      const record: SubscriptionRecord = {
        ...input,
        last_event_at: input.last_event_at ?? null,
        id: input.id ?? randomUUID(),
      };
      this.db.subscriptions.push(record);
      return record;
    });
  }

  async recordUsage(input: Omit<UsageRecord, "id" | "completed_at">): Promise<UsageRecord> {
    return this.mutate(() => {
      const record: UsageRecord = { ...input, id: randomUUID(), completed_at: input.created_at };
      this.db.usage_logs.push(record);
      // Guard against unbounded growth in local mode.
      if (this.db.usage_logs.length > 50_000) {
        this.db.usage_logs = this.db.usage_logs.slice(-40_000);
      }
      return record;
    });
  }

  async reserveUsage(
    input: Omit<UsageRecord, "id" | "completed_at">,
    limit: number,
  ): Promise<{ id: string | null; allowed: boolean; used: number }> {
    // `mutate` runs its callback synchronously, so count + insert cannot
    // interleave with another reservation in this process.
    return this.mutate(() => {
      const used = this.db.usage_logs.filter(
        (u) => u.user_id === input.user_id && u.period_month === input.period_month && u.billable,
      ).length;
      if (used >= limit) return { id: null, allowed: false, used };
      const record: UsageRecord = { ...input, id: randomUUID(), completed_at: null };
      this.db.usage_logs.push(record);
      if (this.db.usage_logs.length > 50_000) {
        this.db.usage_logs = this.db.usage_logs.slice(-40_000);
      }
      return { id: record.id, allowed: true, used: used + 1 };
    });
  }

  async completeUsage(
    record: Omit<UsageRecord, "completed_at">,
    input: { tokensIn: number; tokensOut: number; latencyMs: number },
  ): Promise<void> {
    await this.mutate(() => {
      const completed: UsageRecord = {
        ...record,
        tokens_in: input.tokensIn,
        tokens_out: input.tokensOut,
        latency_ms: input.latencyMs,
        completed_at: new Date().toISOString(),
      };
      const index = this.db.usage_logs.findIndex((u) => u.id === record.id);
      if (index === -1) {
        this.db.usage_logs.push(completed);
        if (this.db.usage_logs.length > 50_000) {
          this.db.usage_logs = this.db.usage_logs.slice(-40_000);
        }
      } else {
        this.db.usage_logs[index] = completed;
      }
    });
  }

  async releaseUsage(id: string): Promise<void> {
    await this.mutate(() => {
      this.db.usage_logs = this.db.usage_logs.filter((u) => u.id !== id);
    });
  }

  async countBillableUsage(userId: string, period: string): Promise<number> {
    return this.read(
      () =>
        this.db.usage_logs.filter(
          (u) => u.user_id === userId && u.period_month === period && u.billable,
        ).length,
    );
  }

  /** One definition of a completed call; every usage read goes through this. */
  private completedUsage(userId: string): UsageRecord[] {
    return this.db.usage_logs.filter(
      (u) => u.user_id === userId && typeof u.completed_at === "string" && u.completed_at.length > 0,
    );
  }

  async usageSummary(userId: string, period: string): Promise<UsageSummary> {
    return this.read(() => {
      const rows = this.completedUsage(userId).filter((u) => u.period_month === period);
      const byTool: Record<string, number> = {};
      let billable = 0;
      let cached = 0;
      let tokensIn = 0;
      let tokensOut = 0;
      for (const row of rows) {
        byTool[row.tool] = (byTool[row.tool] ?? 0) + 1;
        if (row.billable) billable += 1;
        if (row.cached) cached += 1;
        tokensIn += row.tokens_in;
        tokensOut += row.tokens_out;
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
    });
  }

  async usageByDay(userId: string, days: number, now: Date = new Date()): Promise<UsageDay[]> {
    return this.read(() => {
      const start = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1)),
      );
      const buckets = new Map<string, UsageDay>();
      for (let i = 0; i < days; i += 1) {
        const d = new Date(start.getTime() + i * 86_400_000);
        const key = d.toISOString().slice(0, 10);
        buckets.set(key, { date: key, calls: 0, billable: 0 });
      }
      for (const row of this.completedUsage(userId)) {
        const key = row.created_at.slice(0, 10);
        const bucket = buckets.get(key);
        if (!bucket) continue;
        bucket.calls += 1;
        if (row.billable) bucket.billable += 1;
      }
      return [...buckets.values()];
    });
  }

  async recentUsage(userId: string, limit: number): Promise<UsageRecord[]> {
    return this.read(() =>
      this.completedUsage(userId)
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
        .slice(0, limit),
    );
  }

  async cacheGet(key: string): Promise<{ output: unknown; hits: number; created_at: string } | null> {
    await this.load();
    const entry = this.db.cache.find((c) => c.key === key);
    if (!entry) return null;
    if (Date.parse(entry.expires_at) <= Date.now()) {
      await this.mutate(() => {
        this.db.cache = this.db.cache.filter((c) => c.key !== key);
      });
      return null;
    }
    entry.hits += 1;
    await this.persist();
    return { output: entry.output, hits: entry.hits, created_at: entry.created_at };
  }

  async cacheSet(input: {
    key: string;
    tool: string;
    output: unknown;
    ttlSeconds: number;
  }): Promise<void> {
    await this.mutate(() => {
      const now = Date.now();
      const existing = this.db.cache.find((c) => c.key === input.key);
      const record: CacheRecord = {
        key: input.key,
        tool: input.tool,
        output: input.output,
        created_at: new Date(now).toISOString(),
        expires_at: new Date(now + input.ttlSeconds * 1000).toISOString(),
        hits: existing?.hits ?? 0,
      };
      this.db.cache = this.db.cache.filter((c) => c.key !== input.key);
      this.db.cache.push(record);
      if (this.db.cache.length > 10_000) this.db.cache = this.db.cache.slice(-8_000);
    });
  }

  async cacheAdd(input: { key: string; tool: string; output: unknown; ttlSeconds: number }): Promise<boolean> {
    return this.mutate(() => {
      const now = Date.now();
      if (this.db.cache.some((c) => c.key === input.key && Date.parse(c.expires_at) > now)) return false;
      this.db.cache = this.db.cache.filter((c) => c.key !== input.key);
      this.db.cache.push({
        key: input.key,
        tool: input.tool,
        output: input.output,
        created_at: new Date(now).toISOString(),
        expires_at: new Date(now + input.ttlSeconds * 1000).toISOString(),
        hits: 0,
      });
      return true;
    });
  }

  async cacheDelete(key: string): Promise<void> {
    await this.mutate(() => {
      this.db.cache = this.db.cache.filter((c) => c.key !== key);
    });
  }

  async purgeExpiredCache(now: Date = new Date()): Promise<number> {
    return this.mutate(() => {
      const before = this.db.cache.length;
      this.db.cache = this.db.cache.filter((c) => Date.parse(c.expires_at) > now.getTime());
      return before - this.db.cache.length;
    });
  }
}
