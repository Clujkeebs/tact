/** Shared domain types. Kept free of runtime imports so tests and scripts can use them. */

export type Plan = "free" | "pro" | "builder";

/**
 * First-touch campaign attribution, stored once on the account at signup.
 * Campaign labels come from utm_* query parameters; `referrer` is a host only,
 * and there is deliberately no per-visitor identifier here.
 */
export interface Acquisition {
  source: string;
  medium?: string;
  campaign?: string;
  content?: string;
  term?: string;
  referrer?: string;
  landing_path?: string;
  captured_at?: string;
}

export type SubscriptionStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "canceled"
  | "incomplete"
  | "incomplete_expired"
  | "unpaid"
  | "paused";

export interface UserRecord {
  /** Derived by the Postgres adapter. Never a Stripe period. */
  proGiftUntil?: string;
  id: string;
  email: string;
  created_at: string;
  stripe_customer_id: string | null;
  /**
   * Analytics consent, stored with the account so server-side events (a tool
   * call from an agent has no browser cookie) can be gated too. Absent on old
   * rows and in local stores created before this field existed; treat as false.
   */
  analytics_consent?: boolean;
  /**
   * Which campaign first produced this account. Written once on creation and
   * cleared on deletion; absent on rows and stores created before it existed.
   */
  acquisition?: Acquisition | null;
  /**
   * Set when the account holder deleted their account. Every row that holds
   * their data is gone; this tombstone survives so the address cannot silently
   * register again. A deleted user is never a session or an API key owner.
   */
  deleted_at?: string | null;
}

export interface ApiKeyRecord {
  id: string;
  user_id: string;
  name: string;
  /** HMAC-SHA256 of the plaintext key. The plaintext is never stored. */
  key_hash: string;
  /** first 12 characters, safe to display */
  key_prefix: string;
  last_four: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export interface SubscriptionRecord {
  id: string;
  user_id: string;
  plan: Plan;
  status: SubscriptionStatus;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  current_period_end: string | null;
  updated_at: string;
  /** Stripe `event.created` of the last applied webhook event, for ordering. */
  last_event_at?: string | null;
}

export interface UsageRecord {
  id: string;
  user_id: string;
  api_key_id: string | null;
  tool: string;
  tokens_in: number;
  tokens_out: number;
  latency_ms: number;
  cached: boolean;
  /** false for cache hits and unlimited tools — these do not consume quota */
  billable: boolean;
  /** YYYY-MM in UTC */
  period_month: string;
  created_at: string;
  /**
   * When the call finished. Null while a billable reservation is still running
   * and for any hold left behind by a crash. Only completed rows are calls.
   */
  completed_at: string | null;
}

export interface CacheRecord {
  key: string;
  tool: string;
  output: unknown;
  created_at: string;
  expires_at: string;
  hits: number;
}

export interface UsageDay {
  date: string;
  calls: number;
  billable: number;
}

export interface UsageSummary {
  period: string;
  total: number;
  billable: number;
  cached: number;
  tokens_in: number;
  tokens_out: number;
  by_tool: Record<string, number>;
}

/** The only four product events we collect, and only after consent. */
export type AnalyticsEventName = "signup" | "first_api_call" | "upgrade_click" | "upgrade_success";

export interface AnalyticsEventRecord {
  id: string;
  name: AnalyticsEventName;
  user_id: string | null;
  /** Unique when set, so "once per account" events cannot double count. */
  dedupe_key: string | null;
  properties: Record<string, string | number | boolean>;
  created_at: string;
}

/** An account's own agent brief, served to its MCP client as `my_<name>`. */
export interface SavedPromptRecord {
  id: string;
  user_id: string;
  name: string;
  title: string;
  body: string;
  /** The library prompt it was started from, if any. */
  base: string | null;
  created_at: string;
  updated_at: string;
}

export type LeadKind = "waitlist" | "contact";
export type LeadTopic = "support" | "sales" | "partnership" | "press" | "security" | "other";

/** A waitlist sign-up or contact message from a public form. */
export interface LeadRecord {
  id: string;
  kind: LeadKind;
  email: string;
  name: string | null;
  topic: LeadTopic | null;
  plan: "pro" | "builder" | null;
  message: string | null;
  source: string | null;
  status: "new" | "done";
  created_at: string;
}

export interface ProjectActivity {
  at: string;
  by: "user" | "agent";
  summary: string;
}

/** A Studio page document shared by a user and their agent. `doc` is a PageDoc. */
export interface ProjectRecord {
  id: string;
  user_id: string;
  name: string;
  doc: unknown;
  template: string | null;
  source_url: string | null;
  version: number;
  updated_by: "user" | "agent";
  activity: ProjectActivity[];
  created_at: string;
  updated_at: string;
}
