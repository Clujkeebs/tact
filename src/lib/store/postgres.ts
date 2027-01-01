import { exclusions, internalDomain, type CountRequest } from "../activation-counts";
import { GUEST_LIKE } from "../auth/guest";
import { giftAdmin } from "../gift-admin";
import { isAdmin } from "../leads";
import { pageSize, type AccountQuery, type AccountRow } from "../operator";
import type {
  Acquisition,
  AnalyticsEventName,
  ApiKeyRecord,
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
import type { SchemaContract } from "../db/contract.mjs";
import type { Store } from "./types";

/**
 * Plain Postgres adapter (Neon, RDS, self-hosted) over a direct connection.
 *
 * It runs against the same schema as `SupabaseStore` — `supabase/migrations`,
 * applied by `npm run db:migrate` — and calls the same `reserve_usage` and
 * `claim_checkout_lock` functions, so quota and checkout races are settled by
 * the database exactly as they are on Supabase. Every multi-row change is a
 * single statement, so it is atomic without holding a client across awaits.
 *
 * The executor is injected: production passes a `pg` pool, the test suite
 * passes PGlite, and both run the real SQL below.
 */

type Row = Record<string, unknown>;

export interface SqlExecutor {
  query<T = Row>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Drivers return timestamptz as Date; records carry ISO strings everywhere else. */
function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return new Date(String(value)).toISOString();
}

function isoOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : iso(value);
}

function toUser(row: Row): UserRecord {
  return {
    id: String(row.id),
    email: String(row.email),
    ...(row.pro_gift_until ? { proGiftUntil: iso(row.pro_gift_until) } : {}),
    created_at: iso(row.created_at),
    stripe_customer_id: (row.stripe_customer_id as string | null) ?? null,
    analytics_consent: Boolean(row.analytics_consent),
    acquisition: (row.acquisition as Acquisition | null) ?? null,
    deleted_at: isoOrNull(row.deleted_at),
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
    created_at: iso(row.created_at),
    last_used_at: isoOrNull(row.last_used_at),
    revoked_at: isoOrNull(row.revoked_at),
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
    current_period_end: isoOrNull(row.current_period_end),
    updated_at: iso(row.updated_at),
    last_event_at: isoOrNull(row.last_event_at),
  };
}

function toSavedPrompt(row: Row): SavedPromptRecord {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    name: String(row.name),
    title: String(row.title),
    body: String(row.body),
    base: row.base === null || row.base === undefined ? null : String(row.base),
    created_at: iso(row.created_at),
    updated_at: iso(row.updated_at),
  };
}

const PROJECT_COLUMNS = "id, user_id, name, doc, template, source_url, version, updated_by, activity, created_at, updated_at";
const ACTIVITY_LIMIT = 40;

function toProject(row: Row): ProjectRecord {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    name: String(row.name),
    doc: typeof row.doc === "string" ? JSON.parse(row.doc) : row.doc,
    template: row.template === null || row.template === undefined ? null : String(row.template),
    source_url: row.source_url === null || row.source_url === undefined ? null : String(row.source_url),
    version: Number(row.version),
    updated_by: row.updated_by as ProjectRecord["updated_by"],
    activity: (typeof row.activity === "string" ? JSON.parse(row.activity) : (row.activity ?? [])) as ProjectActivity[],
    created_at: iso(row.created_at),
    updated_at: iso(row.updated_at),
  };
}

const LEAD_COLUMNS = "id, kind, email, name, topic, plan, message, source, status, created_at";

function toLead(row: Row): LeadRecord {
  const text = (value: unknown) => (value === null || value === undefined ? null : String(value));
  return {
    id: String(row.id),
    kind: row.kind as LeadRecord["kind"],
    email: String(row.email),
    name: text(row.name),
    topic: text(row.topic) as LeadRecord["topic"],
    plan: text(row.plan) as LeadRecord["plan"],
    message: text(row.message),
    source: text(row.source),
    status: row.status as LeadRecord["status"],
    created_at: iso(row.created_at),
  };
}

const SAVED_PROMPT_COLUMNS = "id, user_id, name, title, body, base, created_at, updated_at";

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
    created_at: iso(row.created_at),
    completed_at: isoOrNull(row.completed_at),
  };
}

// Never `select *` from users: that would carry password_hash into a record.
const GIFT_END = "((pro_gift_at at time zone 'UTC') + interval '3 months') at time zone 'UTC'";
const USER_COLUMNS =
  `id, email, created_at, stripe_customer_id, analytics_consent, acquisition, deleted_at,
   case when pro_gift_at <= now() and pro_gift_revoked_at is null then ${GIFT_END}
   end as pro_gift_until`;

export class PostgresStore implements Store {
  constructor(private readonly sql: SqlExecutor) {}

  private async one(text: string, params: unknown[] = []): Promise<Row | null> {
    return (await this.sql.query<Row>(text, params)).rows[0] ?? null;
  }

  private async all(text: string, params: unknown[] = []): Promise<Row[]> {
    return (await this.sql.query<Row>(text, params)).rows;
  }

  async upsertUser(input: { email: string; id?: string }): Promise<UserRecord> {
    const email = input.email.trim().toLowerCase();
    // `do nothing` returns no row on conflict, so a concurrent sign-up re-reads.
    const inserted = await this.one(
      `insert into users (id, email) values (coalesce($1::uuid, gen_random_uuid()), $2)
       on conflict (email) do nothing
       returning ${USER_COLUMNS}`,
      [input.id ?? null, email],
    );
    if (inserted) return toUser(inserted);
    const existing = await this.getUserByEmail(email);
    if (!existing) throw new Error(`[tact] Postgres upsertUser failed: no row for ${email}`);
    return existing;
  }

  async getUserById(id: string): Promise<UserRecord | null> {
    // A forged session can carry any string; it is simply not an account.
    if (!UUID_PATTERN.test(id)) return null;
    const row = await this.one(`select ${USER_COLUMNS} from users where id = $1`, [id]);
    return row ? toUser(row) : null;
  }

  async getUserByEmail(email: string): Promise<UserRecord | null> {
    const row = await this.one(`select ${USER_COLUMNS} from users where email = $1`, [
      email.trim().toLowerCase(),
    ]);
    return row ? toUser(row) : null;
  }

  /** One conditional UPDATE. A revoke preserves the grant and cannot reopen eligibility. */
  async proGift(actor: UserRecord, email: string, command:
    | { action: "check" }
    | { action: "grant"; id: string }
    | { action: "revoke"; id: string; ticket: string }) {
    if (!giftAdmin(actor) || isAdmin(email)) return null;
    const target = "u.email = $1 and u.deleted_at is null and u.password_hash is not null";
    const eligible = `u.stripe_customer_id is null and u.pro_gift_at is null
      and not exists (select 1 from public.subscriptions s where s.user_id = u.id)
      and not exists (select 1 from public.checkout_locks l where l.user_id = u.id and l.locked_until >= now())`;
    if (command.action !== "check") {
      const grant = command.action === "grant";
      const updated = await this.one(
        `update public.users u set ${grant
          ? "pro_gift_at = date_trunc('milliseconds', statement_timestamp()), pro_gift_by = $3, pro_gift_ticket = gen_random_uuid()"
          : "pro_gift_revoked_at = statement_timestamp(), pro_gift_revoked_by = $3"}
         where ${target} and u.id = $2 and u.id <> $3 and
         ${grant ? eligible : "u.pro_gift_ticket = $4 and u.pro_gift_revoked_at is null and " + GIFT_END + " > now()"}
         returning u.id`,
        grant ? [email,command.id,actor.id] : [email,command.id,actor.id,command.ticket],
      );
      if (!updated) return null;
    }
    const row = await this.one(
      `select u.id, pro_gift_ticket, pro_gift_at, pro_gift_revoked_at, ${GIFT_END} as expires,
        (${eligible}) as eligible from public.users u where ${target}`, [email]);
    if (!row || (command.action !== "check" && row.id !== command.id)) return null;
    return {
      id: String(row.id), ticket: row.pro_gift_ticket as string | null,
      started: isoOrNull(row.pro_gift_at), expires: isoOrNull(row.expires),
      revoked: isoOrNull(row.pro_gift_revoked_at), eligible: row.eligible === true,
    };
  }

  async setStripeCustomer(userId: string, customerId: string | null): Promise<void> {
    await this.sql.query("update users set stripe_customer_id = $2 where id = $1", [userId, customerId]);
  }

  async getPasswordHash(userId: string): Promise<string | null> {
    if (!UUID_PATTERN.test(userId)) return null;
    const row = await this.one("select password_hash from users where id = $1", [userId]);
    return (row?.password_hash as string | null | undefined) ?? null;
  }

  async setPasswordHashIfUnset(userId: string, hash: string): Promise<boolean> {
    const row = await this.one(
      "update users set password_hash = $2 where id = $1 and password_hash is null returning id",
      [userId, hash],
    );
    return row !== null;
  }

  async claimGuest(userId: string, { email, hash }: { email: string; hash: string | null }): Promise<UserRecord | null> {
    if (!UUID_PATTERN.test(userId)) return null;
    try {
      const row = await this.one(
        `update users set email = $2, password_hash = $3
         where id = $1 and deleted_at is null and password_hash is null and email like $4
         returning ${USER_COLUMNS}`,
        [userId, email.trim().toLowerCase(), hash, GUEST_LIKE],
      );
      return row ? toUser(row) : null;
    } catch (error) {
      if ((error as { code?: string }).code === "23505") return null;
      throw error;
    }
  }

  async replacePasswordHash(userId: string, before: string | null, hash: string): Promise<boolean> {
    if (!UUID_PATTERN.test(userId)) return false;
    const row = await this.one(
      "update users set password_hash = $3 where id = $1 and deleted_at is null and password_hash is not distinct from $2 returning id",
      [userId, before, hash],
    );
    return row !== null;
  }

  async setAnalyticsConsent(userId: string, granted: boolean): Promise<void> {
    await this.sql.query("update users set analytics_consent = $2 where id = $1", [userId, granted]);
  }

  async recordAcquisition(userId: string, acquisition: Acquisition): Promise<void> {
    // The `is null` predicate is the first-touch guarantee: whichever signup
    // writes first wins, and a later campaign cannot take credit.
    await this.sql.query(
      "update users set acquisition = $2::jsonb where id = $1 and acquisition is null",
      [userId, JSON.stringify(acquisition)],
    );
  }

  async listSavedPrompts(userId: string): Promise<SavedPromptRecord[]> {
    if (!UUID_PATTERN.test(userId)) return [];
    const rows = await this.all(
      `select ${SAVED_PROMPT_COLUMNS} from saved_prompts where user_id = $1 order by updated_at desc, name`,
      [userId],
    );
    return rows.map(toSavedPrompt);
  }

  async upsertSavedPrompt(
    input: { userId: string; name: string; title: string; body: string; base: string | null },
    limit: number,
  ): Promise<SavedPromptRecord | null> {
    // One statement: an update of an existing name always succeeds; a new name
    // is inserted only while the account is under its limit.
    const row = await this.one(
      `insert into saved_prompts (user_id, name, title, body, base)
       select $1, $2, $3, $4, $5
       where exists (select 1 from saved_prompts where user_id = $1 and name = $2)
          or (select count(*) from saved_prompts where user_id = $1) < $6
       on conflict (user_id, name) do update
         set title = excluded.title, body = excluded.body, base = excluded.base, updated_at = now()
       returning ${SAVED_PROMPT_COLUMNS}`,
      [input.userId, input.name, input.title, input.body, input.base, limit],
    );
    return row ? toSavedPrompt(row) : null;
  }

  async deleteSavedPrompt(userId: string, id: string): Promise<boolean> {
    if (!UUID_PATTERN.test(id) || !UUID_PATTERN.test(userId)) return false;
    const row = await this.one("delete from saved_prompts where id = $1 and user_id = $2 returning id", [id, userId]);
    return row !== null;
  }

  async listProjects(userId: string): Promise<ProjectRecord[]> {
    if (!UUID_PATTERN.test(userId)) return [];
    const rows = await this.all(`select ${PROJECT_COLUMNS} from projects where user_id = $1 order by updated_at desc`, [userId]);
    return rows.map(toProject);
  }

  async getProject(userId: string, id: string): Promise<ProjectRecord | null> {
    if (!UUID_PATTERN.test(userId) || !UUID_PATTERN.test(id)) return null;
    const row = await this.one(`select ${PROJECT_COLUMNS} from projects where id = $1 and user_id = $2`, [id, userId]);
    return row ? toProject(row) : null;
  }

  async createProject(
    input: { userId: string; name: string; doc: unknown; template: string | null; sourceUrl: string | null; by: ProjectActivity["by"]; summary: string },
    limit: number,
  ): Promise<ProjectRecord | null> {
    const activity = [{ at: new Date().toISOString(), by: input.by, summary: input.summary }];
    const row = await this.one(
      `insert into projects (user_id, name, doc, template, source_url, updated_by, activity)
       select $1, $2, $3::jsonb, $4, $5, $6, $7::jsonb
       where (select count(*) from projects where user_id = $1) < $8
       returning ${PROJECT_COLUMNS}`,
      [input.userId, input.name, JSON.stringify(input.doc), input.template, input.sourceUrl, input.by, JSON.stringify(activity), limit],
    );
    return row ? toProject(row) : null;
  }

  async saveProject(
    userId: string,
    id: string,
    input: { doc: unknown; name?: string; expectedVersion: number; by: ProjectActivity["by"]; summary: string },
  ): Promise<{ project: ProjectRecord } | { conflict: true } | null> {
    if (!UUID_PATTERN.test(userId) || !UUID_PATTERN.test(id)) return null;
    const entry = JSON.stringify([{ at: new Date().toISOString(), by: input.by, summary: input.summary }]);
    // The newest entry first; the array is trimmed to the last ${ACTIVITY_LIMIT}.
    const row = await this.one(
      `update projects set
         doc = $3::jsonb,
         name = coalesce($4, name),
         version = version + 1,
         updated_by = $6,
         updated_at = now(),
         activity = (select coalesce(jsonb_agg(e), '[]'::jsonb) from (
           select e from jsonb_array_elements($7::jsonb || activity) with ordinality as t(e, n) where n <= ${ACTIVITY_LIMIT}
         ) trimmed)
       where id = $1 and user_id = $2 and version = $5
       returning ${PROJECT_COLUMNS}`,
      [id, userId, JSON.stringify(input.doc), input.name ?? null, input.expectedVersion, input.by, entry],
    );
    if (row) return { project: toProject(row) };
    const exists = await this.one("select 1 from projects where id = $1 and user_id = $2", [id, userId]);
    return exists ? { conflict: true } : null;
  }

  async deleteProject(userId: string, id: string): Promise<boolean> {
    if (!UUID_PATTERN.test(userId) || !UUID_PATTERN.test(id)) return false;
    return (await this.one("delete from projects where id = $1 and user_id = $2 returning id", [id, userId])) !== null;
  }

  async createLead(
    input: Omit<LeadRecord, "id" | "status" | "created_at">,
  ): Promise<{ lead: LeadRecord; duplicate: boolean }> {
    const email = input.email.trim().toLowerCase();
    const values = [input.kind, email, input.name, input.topic, input.plan, input.message, input.source];
    if (input.kind === "waitlist") {
      const inserted = await this.one(
        `insert into leads (kind, email, name, topic, plan, message, source)
         values ($1, $2, $3, $4, $5, $6, $7)
         on conflict (email) where kind = 'waitlist' do nothing
         returning ${LEAD_COLUMNS}`,
        values,
      );
      if (inserted) return { lead: toLead(inserted), duplicate: false };
      const existing = await this.one(`select ${LEAD_COLUMNS} from leads where kind = 'waitlist' and email = $1`, [email]);
      if (!existing) throw new Error("[tact] Postgres createLead: waitlist row vanished");
      return { lead: toLead(existing), duplicate: true };
    }
    const row = await this.one(
      `insert into leads (kind, email, name, topic, plan, message, source)
       values ($1, $2, $3, $4, $5, $6, $7) returning ${LEAD_COLUMNS}`,
      values,
    );
    return { lead: toLead(row!), duplicate: false };
  }

  async listLeads(options: { kind?: LeadKind; limit: number }): Promise<LeadRecord[]> {
    // `seq` is monotonic, so two leads that share a timestamp still come back
    // newest first. Ordering by created_at alone left that pair to the planner.
    const rows = options.kind
      ? await this.all(`select ${LEAD_COLUMNS} from leads where kind = $1 order by seq desc limit $2`, [options.kind, options.limit])
      : await this.all(`select ${LEAD_COLUMNS} from leads order by seq desc limit $1`, [options.limit]);
    return rows.map(toLead);
  }

  async activationCounts({ actor, until, tools }: CountRequest) {
    if (!isAdmin(actor)) throw new Error("Administrator required");
    const { addresses, owner } = exclusions();
    // One row per account before grouping. No identifiers, prompts or usage rows leave Postgres.
    const rows = await this.all(`with receipts as (
      select user_id, bool_or(tool = 'start') as started, bool_or(tool = any($2::text[])) as result
      from usage_logs where completed_at < $1::timestamptz and created_at < $1
      group by user_id
    ), accounts as (
      select u.created_at, lower(trim(u.email)) like $6 as guest, r.started, r.result, r.user_id is null as silent,
        lower(trim(u.email)) !~ $3 and not (lower(trim(u.email)) = any($4::text[]))
          and encode(sha256(convert_to(lower(trim(u.email)), 'UTF8')), 'hex') <> $5 as outside,
        s.status = 'active' and s.plan in ('pro', 'builder') and nullif(trim(s.stripe_subscription_id), '') is not null as active
      from users u left join receipts r on r.user_id = u.id left join subscriptions s on s.user_id = u.id
      where u.deleted_at is null and u.created_at < $1
    )
    select days, count(a.created_at)::int as registered, count(*) filter(where outside)::int as outside,
      count(*) filter(where outside and guest)::int as guests,
      count(*) filter(where outside and started)::int as started,
      count(*) filter(where outside and result)::int as result,
      count(*) filter(where outside and silent)::int as silent,
      count(*) filter(where outside and active)::int as active
    from (values (0),(30),(7)) w(days) left join accounts a
      on days = 0 or a.created_at >= $1::timestamptz - days * interval '24 hours'
    group by days order by (days = 0) desc, days desc`, [until, tools, internalDomain, addresses, owner, GUEST_LIKE]);
    return rows.map(r => ({
      days: Number(r.days), registered: Number(r.registered), outside: Number(r.outside), guests: Number(r.guests),
      started: Number(r.started), result: Number(r.result), silent: Number(r.silent), active: Number(r.active),
    }));
  }

  async countRegistrations(since: string, until: string): Promise<number> {
    const row = await this.one("select count(*) as n from users where deleted_at is null and created_at >= $1 and created_at < $2", [since, until]);
    return Number(row?.n);
  }

  async accountPage({ offset, status }: AccountQuery): Promise<AccountRow[]> {
    // Project only a timestamp from the retained run log, only for this page.
    const rows = await this.all(`with page as materialized (
      select u.id, u.email, u.created_at, s.plan, s.status, s.updated_at
      from users u left join subscriptions s on s.user_id = u.id
      where u.deleted_at is null and ($1::text is null or s.status = $1)
      order by u.created_at desc, u.id desc limit $2 offset $3
    )
    select p.email, p.created_at, p.plan, p.status, p.updated_at,
      (select max(r->>'finished_at') from cache c,
        lateral jsonb_array_elements(case when jsonb_typeof(c.output)='array' then c.output else '[]'::jsonb end) r
        where c.key = 'runs:v1:' || p.id::text and c.tool = 'runs' and c.expires_at > now()
          and r->'evidence_reported' = 'true'::jsonb and r->>'outcome' = 'done'
          and r->>'finished_at' like '____-__-__T%Z') as evidence
    from page p order by p.created_at desc, p.id desc`, [status ?? null, pageSize + 1, offset]);
    return rows.map(r => ({
      email: String(r.email), created_at: iso(r.created_at),
      subscription: r.status ? { plan: String(r.plan), status: String(r.status), updated_at: iso(r.updated_at) } : null,
      evidence: r.evidence && Number.isFinite(Date.parse(String(r.evidence))) ? iso(r.evidence) : null,
    }));
  }

  async countLeads(): Promise<Record<LeadKind, number>> {
    const rows = await this.all("select kind, count(*)::int as n from leads group by kind");
    const counts: Record<LeadKind, number> = { waitlist: 0, contact: 0 };
    for (const row of rows) counts[row.kind as LeadKind] = Number(row.n);
    return counts;
  }

  async setLeadStatus(id: string, status: LeadRecord["status"]): Promise<boolean> {
    if (!UUID_PATTERN.test(id)) return false;
    return (await this.one("update leads set status = $2 where id = $1 returning id", [id, status])) !== null;
  }

  async deleteAccount(userId: string): Promise<{ deleted: boolean; revokedKeys: number }> {
    // One statement, so a failure part-way cannot leave keys alive on a
    // tombstoned account. Data-modifying CTEs run even when unreferenced; the
    // active-key count reads the snapshot from before the delete.
    const row = await this.one(
      `with active as (
         select count(*)::int as n from api_keys where user_id = $1 and revoked_at is null
       ),
       keys as (delete from api_keys where user_id = $1),
       usage_rows as (delete from usage_logs where user_id = $1),
       subs as (delete from subscriptions where user_id = $1),
       locks as (delete from checkout_locks where user_id = $1),
       prompts as (delete from saved_prompts where user_id = $1),
       project_rows as (delete from projects where user_id = $1),
       lead_rows as (delete from leads where email = (select email from users where id = $1)),
       events as (update analytics_events set user_id = null where user_id = $1),
       tombstone as (
         update users set deleted_at = now(), password_hash = null, acquisition = null,
           pro_gift_at = null, pro_gift_by = null, pro_gift_ticket = null,
           pro_gift_revoked_at = null, pro_gift_revoked_by = null
         where id = $1 and deleted_at is null
         returning id
       )
       select (select n from active) as revoked, (select count(*)::int from tombstone) as deleted`,
      [userId],
    );
    return { deleted: Number(row?.deleted ?? 0) > 0, revokedKeys: Number(row?.revoked ?? 0) };
  }

  async recordAnalyticsEvent(input: {
    name: AnalyticsEventName;
    userId: string | null;
    dedupeKey: string | null;
    properties?: Record<string, string | number | boolean>;
  }): Promise<boolean> {
    // A duplicate dedupe key is the expected result of a retry, not a failure.
    const row = await this.one(
      `insert into analytics_events (name, user_id, dedupe_key, properties)
       values ($1, $2, $3, $4::jsonb)
       on conflict (dedupe_key) do nothing
       returning id`,
      [input.name, input.userId, input.dedupeKey, JSON.stringify(input.properties ?? {})],
    );
    return row !== null;
  }

  async claimStripeEvent(eventId: string, type: string): Promise<boolean> {
    // New claim, or take over a `processing` claim stale for five minutes after
    // a crash. A `done` or fresh claim returns no row. One statement, so two
    // concurrent retries cannot both win.
    const row = await this.one(
      `insert into stripe_events (id, type, status, claimed_at, processed_at)
       values ($1, $2, 'processing', now(), null)
       on conflict (id) do update
         set status = 'processing', claimed_at = now(), processed_at = null
         where stripe_events.status = 'processing'
           and stripe_events.claimed_at < now() - interval '5 minutes'
       returning id`,
      [eventId, type],
    );
    return row !== null;
  }

  async completeStripeEvent(eventId: string): Promise<void> {
    await this.sql.query(
      "update stripe_events set status = 'done', processed_at = now() where id = $1",
      [eventId],
    );
  }

  async releaseStripeEvent(eventId: string): Promise<void> {
    await this.sql.query("delete from stripe_events where id = $1", [eventId]);
  }

  async acquireCheckoutLock(userId: string, ttlSeconds: number): Promise<boolean> {
    const row = await this.one("select claim_checkout_lock($1::uuid, $2::int) as ok", [
      userId,
      ttlSeconds,
    ]);
    return row?.ok === true;
  }

  async releaseCheckoutLock(userId: string): Promise<void> {
    await this.sql.query("delete from checkout_locks where user_id = $1", [userId]);
  }

  async createApiKey(input: {
    userId: string;
    name: string;
    hash: string;
    prefix: string;
    lastFour: string;
  }): Promise<ApiKeyRecord> {
    const row = await this.one(
      `insert into api_keys (user_id, name, key_hash, key_prefix, last_four)
       values ($1, $2, $3, $4, $5)
       returning *`,
      [input.userId, input.name, input.hash, input.prefix, input.lastFour],
    );
    if (!row) throw new Error("[tact] Postgres createApiKey failed: no row returned");
    return toApiKey(row);
  }

  async listApiKeys(userId: string): Promise<ApiKeyRecord[]> {
    const rows = await this.all(
      "select * from api_keys where user_id = $1 order by created_at desc",
      [userId],
    );
    return rows.map(toApiKey);
  }

  async findApiKeyByHash(hash: string): Promise<ApiKeyRecord | null> {
    const row = await this.one("select * from api_keys where key_hash = $1", [hash]);
    return row ? toApiKey(row) : null;
  }

  async revokeApiKeys(userId: string): Promise<number> {
    const rows = await this.all(
      "update api_keys set revoked_at = now() where user_id = $1 and revoked_at is null returning id",
      [userId],
    );
    return rows.length;
  }

  async touchApiKey(id: string): Promise<void> {
    await this.sql.query("update api_keys set last_used_at = now() where id = $1", [id]);
  }

  async getSubscription(userId: string): Promise<SubscriptionRecord | null> {
    const row = await this.one("select * from subscriptions where user_id = $1", [userId]);
    return row ? toSubscription(row) : null;
  }

  async getSubscriptionByCustomer(customerId: string): Promise<SubscriptionRecord | null> {
    const row = await this.one(
      "select * from subscriptions where stripe_customer_id = $1 order by updated_at desc limit 1",
      [customerId],
    );
    return row ? toSubscription(row) : null;
  }

  async upsertSubscription(
    input: Omit<SubscriptionRecord, "id"> & { id?: string },
  ): Promise<SubscriptionRecord> {
    // `last_event_at` is only written when the caller supplies it, as on Supabase.
    const withEvent = input.last_event_at !== undefined;
    const row = await this.one(
      `insert into subscriptions (
         id, user_id, plan, status, stripe_customer_id, stripe_subscription_id,
         current_period_end, updated_at${withEvent ? ", last_event_at" : ""}
       )
       values (coalesce($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8${withEvent ? ", $9" : ""})
       on conflict (user_id) do update set
         plan = excluded.plan,
         status = excluded.status,
         stripe_customer_id = excluded.stripe_customer_id,
         stripe_subscription_id = excluded.stripe_subscription_id,
         current_period_end = excluded.current_period_end,
         updated_at = excluded.updated_at${withEvent ? ",\n         last_event_at = excluded.last_event_at" : ""}
       returning *`,
      [
        input.id ?? null,
        input.user_id,
        input.plan,
        input.status,
        input.stripe_customer_id,
        input.stripe_subscription_id,
        input.current_period_end,
        input.updated_at,
        ...(withEvent ? [input.last_event_at] : []),
      ],
    );
    if (!row) throw new Error("[tact] Postgres upsertSubscription failed: no row returned");
    return toSubscription(row);
  }

  async recordUsage(input: Omit<UsageRecord, "id" | "completed_at">): Promise<UsageRecord> {
    const row = await this.one(
      `insert into usage_logs (
         user_id, api_key_id, tool, tokens_in, tokens_out, latency_ms,
         cached, billable, period_month, created_at, completed_at
       )
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10)
       returning *`,
      [
        input.user_id,
        input.api_key_id,
        input.tool,
        input.tokens_in,
        input.tokens_out,
        input.latency_ms,
        input.cached,
        input.billable,
        input.period_month,
        input.created_at,
      ],
    );
    if (!row) throw new Error("[tact] Postgres recordUsage failed: no row returned");
    return toUsage(row);
  }

  async reserveUsage(
    input: Omit<UsageRecord, "id" | "completed_at">,
    limit: number,
  ): Promise<{ id: string | null; allowed: boolean; used: number }> {
    const row = await this.one(
      "select * from reserve_usage($1::uuid, $2, $3::int, $4, $5::uuid, $6::timestamptz)",
      [input.user_id, input.period_month, limit, input.tool, input.api_key_id, input.created_at],
    );
    if (!row) throw new Error("[tact] Postgres reserveUsage failed: no reservation row returned");
    return {
      id: row.id ? String(row.id) : null,
      allowed: row.allowed === true,
      used: Number(row.used ?? 0),
    };
  }

  async completeUsage(
    record: Omit<UsageRecord, "completed_at">,
    input: { tokensIn: number; tokensOut: number; latencyMs: number },
  ): Promise<void> {
    // Upsert under the reservation id: a retry updates the same row, and a row
    // lost after an ambiguous write is recreated completed.
    await this.sql.query(
      `insert into usage_logs (
         id, user_id, api_key_id, tool, tokens_in, tokens_out, latency_ms,
         cached, billable, period_month, created_at, completed_at
       )
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now())
       on conflict (id) do update set
         tokens_in = excluded.tokens_in,
         tokens_out = excluded.tokens_out,
         latency_ms = excluded.latency_ms,
         cached = excluded.cached,
         billable = excluded.billable,
         completed_at = excluded.completed_at`,
      [
        record.id,
        record.user_id,
        record.api_key_id,
        record.tool,
        input.tokensIn,
        input.tokensOut,
        input.latencyMs,
        record.cached,
        record.billable,
        record.period_month,
        record.created_at,
      ],
    );
  }

  async releaseUsage(id: string): Promise<void> {
    await this.sql.query("delete from usage_logs where id = $1", [id]);
  }

  async countBillableUsage(userId: string, period: string): Promise<number> {
    const row = await this.one(
      "select count(*)::int as n from usage_logs where user_id = $1 and period_month = $2 and billable",
      [userId, period],
    );
    return Number(row?.n ?? 0);
  }

  async usageSummary(userId: string, period: string): Promise<UsageSummary> {
    const rows = await this.all(
      `select tool,
         count(*)::int as calls,
         (count(*) filter (where billable))::int as billable,
         (count(*) filter (where cached))::int as cached,
         coalesce(sum(tokens_in), 0)::int as tokens_in,
         coalesce(sum(tokens_out), 0)::int as tokens_out
       from usage_logs
       where user_id = $1 and period_month = $2 and completed_at is not null
       group by tool`,
      [userId, period],
    );
    const summary: UsageSummary = {
      period,
      total: 0,
      billable: 0,
      cached: 0,
      tokens_in: 0,
      tokens_out: 0,
      by_tool: {},
    };
    for (const row of rows) {
      const calls = Number(row.calls);
      summary.by_tool[String(row.tool)] = calls;
      summary.total += calls;
      summary.billable += Number(row.billable);
      summary.cached += Number(row.cached);
      summary.tokens_in += Number(row.tokens_in);
      summary.tokens_out += Number(row.tokens_out);
    }
    return summary;
  }

  async usageByDay(userId: string, days: number, now: Date = new Date()): Promise<UsageDay[]> {
    const start = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1)),
    );
    const rows = await this.all(
      `select created_at, billable from usage_logs
       where user_id = $1 and completed_at is not null and created_at >= $2`,
      [userId, start.toISOString()],
    );
    const buckets = new Map<string, UsageDay>();
    for (let i = 0; i < days; i += 1) {
      const key = new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10);
      buckets.set(key, { date: key, calls: 0, billable: 0 });
    }
    for (const row of rows) {
      const bucket = buckets.get(iso(row.created_at).slice(0, 10));
      if (!bucket) continue;
      bucket.calls += 1;
      if (row.billable) bucket.billable += 1;
    }
    return [...buckets.values()];
  }

  async recentUsage(userId: string, limit: number): Promise<UsageRecord[]> {
    const rows = await this.all(
      `select * from usage_logs
       where user_id = $1 and completed_at is not null
       order by created_at desc
       limit $2`,
      [userId, limit],
    );
    return rows.map(toUsage);
  }

  async cacheGet(key: string): Promise<{ output: unknown; hits: number; created_at: string } | null> {
    const row = await this.one(
      `update cache set hits = hits + 1
       where key = $1 and expires_at > now()
       returning output, hits, created_at`,
      [key],
    );
    if (row) return { output: row.output, hits: Number(row.hits), created_at: iso(row.created_at) };
    await this.sql.query("delete from cache where key = $1 and expires_at <= now()", [key]);
    return null;
  }

  async cacheSet(input: {
    key: string;
    tool: string;
    output: unknown;
    ttlSeconds: number;
  }): Promise<void> {
    // Stringify explicitly: node-postgres would send a JS array as a Postgres array.
    await this.sql.query(
      `insert into cache (key, tool, output, created_at, expires_at)
       values ($1, $2, $3::jsonb, now(), now() + make_interval(secs => $4))
       on conflict (key) do update set
         tool = excluded.tool,
         output = excluded.output,
         created_at = excluded.created_at,
         expires_at = excluded.expires_at`,
      [input.key, input.tool, JSON.stringify(input.output), input.ttlSeconds],
    );
  }

  async cacheAdd(input: { key: string; tool: string; output: unknown; ttlSeconds: number }): Promise<boolean> {
    const row = await this.one(
      `insert into cache (key, tool, output, created_at, expires_at)
       values ($1, $2, $3::jsonb, now(), now() + make_interval(secs => $4))
       on conflict (key) do update set
         tool = excluded.tool,
         output = excluded.output,
         created_at = excluded.created_at,
         expires_at = excluded.expires_at
         where cache.expires_at <= now()
       returning key`,
      [input.key, input.tool, JSON.stringify(input.output), input.ttlSeconds],
    );
    return row !== null;
  }

  async cacheDelete(key: string): Promise<void> {
    await this.sql.query("delete from cache where key = $1", [key]);
  }

  async purgeExpiredCache(now: Date = new Date()): Promise<number> {
    const rows = await this.all("delete from cache where expires_at < $1 returning key", [
      now.toISOString(),
    ]);
    return rows.length;
  }
}

/**
 * Compare the live schema with the contract in one catalogue read. Returns the
 * same style of issues `/api/health` reports for Supabase; empty means ready.
 */
export async function inspectPostgresSchema(sql: SqlExecutor, contract: SchemaContract): Promise<string[]> {
  const [columns, functions] = await Promise.all([
    sql.query<{ table_name: string; column_name: string }>(
      `select table_name, column_name from information_schema.columns where table_schema = 'public'`,
    ),
    sql.query<{ name: string }>(
      `select p.proname as name from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`,
    ),
  ]);
  const present = new Set(columns.rows.map((row) => `${row.table_name}.${row.column_name}`));
  const tables = new Set(columns.rows.map((row) => row.table_name));
  const fns = new Set(functions.rows.map((row) => row.name));

  if (!tables.has("users")) {
    return ["Database schema is missing. Run npm run db:migrate against DATABASE_URL."];
  }

  const missing: string[] = [];
  for (const table of contract.tables) {
    if (!tables.has(table.name)) {
      missing.push(`${table.name} (apply ${table.migration})`);
      continue;
    }
    for (const column of table.addedColumns) {
      if (!present.has(`${table.name}.${column.name}`)) {
        missing.push(`${table.name}.${column.name} (apply ${column.migration})`);
      }
    }
  }
  for (const fn of contract.functions) {
    if (!fns.has(fn.name)) missing.push(`function ${fn.name} (apply ${fn.migration})`);
  }
  return missing.length > 0 ? [`Database schema is incomplete: missing ${missing.join(", ")}.`] : [];
}
