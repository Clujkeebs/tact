/**
 * Environment access. One place for defaults, validation and feature detection.
 *
 * Nothing here reads a secret into client code: every export is used from server
 * components, route handlers or scripts. The only NEXT_PUBLIC_ values are the app
 * URL and Supabase anon credentials.
 */

export const isProduction = process.env.NODE_ENV === "production";

const DEV_SESSION_SECRET = "dev-only-insecure-session-secret-change-me";
const DEV_KEY_PEPPER = "dev-only-insecure-key-pepper-change-me";

export function optionalEnv(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim().length > 0 ? value.trim() : undefined;
}

export function appUrl(): string {
  const explicit =
    optionalEnv("NEXT_PUBLIC_APP_URL") ??
    optionalEnv("APP_URL") ??
    optionalEnv("APP_ORIGIN");
  if (explicit) return explicit.replace(/\/$/, "");
  const vercel = optionalEnv("VERCEL_URL");
  if (vercel) return `https://${vercel.replace(/\/$/, "")}`;
  return "http://localhost:3001";
}

/**
 * Secret used to sign session cookies. Required in production: a predictable
 * secret would let anyone mint a session.
 */
export function sessionSecret(): string {
  const secret = optionalEnv("AUTH_SECRET");
  if (secret && secret.length >= 16) return secret;
  if (isProduction) {
    throw new Error(
      "AUTH_SECRET is required in production (32+ random characters). Generate one with: openssl rand -base64 32",
    );
  }
  return DEV_SESSION_SECRET;
}

/** Pepper for API key hashes. Falls back to AUTH_SECRET, then a dev constant. */
export function keyPepper(): string {
  const pepper = optionalEnv("API_KEY_PEPPER");
  if (pepper && pepper.length >= 8) return pepper;
  const auth = optionalEnv("AUTH_SECRET");
  if (auth && auth.length >= 8) return auth;
  if (isProduction) {
    throw new Error("API_KEY_PEPPER (or AUTH_SECRET) is required in production.");
  }
  return DEV_KEY_PEPPER;
}

export interface SupabaseEnv {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
  /** True when auth is falling back to the service-role key because no anon key is set. */
  anonKeyIsServiceRole: boolean;
}

export function supabaseConfig(): SupabaseEnv | null {
  const url = optionalEnv("NEXT_PUBLIC_SUPABASE_URL") ?? optionalEnv("SUPABASE_URL");
  const anonKey = optionalEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY") ?? optionalEnv("SUPABASE_ANON_KEY");
  const serviceRoleKey = optionalEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceRoleKey) return null;
  return {
    url,
    anonKey: anonKey ?? serviceRoleKey,
    serviceRoleKey,
    anonKeyIsServiceRole: !anonKey,
  };
}

/**
 * Connection string for a plain Postgres database (Neon, RDS, self-hosted).
 * Vercel's Neon integration injects `DATABASE_URL` (pooled) and `POSTGRES_URL`.
 */
export function databaseUrl(): string | null {
  return optionalEnv("DATABASE_URL") ?? optionalEnv("POSTGRES_URL") ?? null;
}

export type StorageDriver = "supabase" | "postgres" | "local";

/** Supabase wins when both are set: it also provides email sign-in. */
export function driver(): StorageDriver {
  if (supabaseConfig()) return "supabase";
  if (databaseUrl()) return "postgres";
  return "local";
}

export type AuthMode = "supabase" | "access" | "password" | "dev" | "unconfigured";

/**
 * Shared code for a private preview with no external identity provider. This is
 * deliberately not a substitute for per-user email verification: it unlocks
 * account creation for people the operator trusts with the code. Use Supabase
 * for a public launch.
 */
export function accessCode(): string | null {
  const code = optionalEnv("TACT_ACCESS_CODE");
  return code && code.length >= 16 ? code : null;
}

/**
 * Self-hosted copies: TACT_UNMETERED=true lifts the monthly call quota for every account on this
 * deployment, so people running their own server are never sent to the hosted pricing page.
 * Off unless set; the hosted service never sets it.
 */
export function unmeteredDeployment(): boolean {
  return process.env.TACT_UNMETERED === "true";
}

/** Dev login is only available outside production, or with an explicit opt-in. */
export function devAuthAllowed(): boolean {
  return process.env.ALLOW_DEV_AUTH === "true" || !isProduction;
}

/**
 * Supabase signs in with an emailed code. Without it, an access code keeps a
 * deployment private; otherwise a plain Postgres database means public sign-up
 * with a password, since there is no identity provider to send email.
 */
export function authMode(): AuthMode {
  if (supabaseConfig()) return "supabase";
  if (accessCode()) return "access";
  if (databaseUrl()) return "password";
  if (devAuthAllowed()) return "dev";
  return "unconfigured";
}

export interface AnthropicEnv {
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export function anthropicConfig(): AnthropicEnv | null {
  const apiKey = optionalEnv("ANTHROPIC_API_KEY");
  if (!apiKey) return null;
  return {
    apiKey,
    // Sonnet 4.5 was retired on 30 November 2026; 5.5 is the current Sonnet.
    model: optionalEnv("ANTHROPIC_MODEL") ?? "claude-sonnet-5-5",
    baseUrl: optionalEnv("ANTHROPIC_BASE_URL"),
  };
}

export interface StripeEnv {
  secretKey: string;
  webhookSecret: string | null;
  pricePro: string | null;
  priceBuilder: string | null;
}

export function stripeConfig(): StripeEnv | null {
  const secretKey = optionalEnv("STRIPE_SECRET_KEY");
  if (!secretKey) return null;
  return {
    secretKey,
    webhookSecret: optionalEnv("STRIPE_WEBHOOK_SECRET") ?? null,
    pricePro: optionalEnv("STRIPE_PRICE_PRO") ?? null,
    priceBuilder: optionalEnv("STRIPE_PRICE_BUILDER") ?? null,
  };
}

export interface StripeReadiness {
  /** A secret key exists, so the billing SDK can be constructed. */
  configured: boolean;
  /** Everything checkout, webhooks and the customer portal need is present. */
  ready: boolean;
  missing: string[];
}

/**
 * Checkout needs four values. Treating a lone secret key as "billing enabled"
 * puts a working-looking Upgrade button in front of a route that must reject
 * every plan. Health and the pricing page use this stricter contract.
 */
export function stripeReadiness(): StripeReadiness {
  const config = stripeConfig();
  if (!config) return { configured: false, ready: false, missing: ["STRIPE_SECRET_KEY"] };

  const missing: string[] = [];
  if (!config.webhookSecret) missing.push("STRIPE_WEBHOOK_SECRET");
  if (!config.pricePro) missing.push("STRIPE_PRICE_PRO");
  if (!config.priceBuilder) missing.push("STRIPE_PRICE_BUILDER");
  return { configured: true, ready: missing.length === 0, missing };
}

export function demoDailyLimit(): number {
  const raw = Number(optionalEnv("DEMO_CALLS_PER_DAY") ?? "25");
  return Number.isFinite(raw) && raw > 0 && raw <= 500 ? Math.floor(raw) : 25;
}

/** TTLs in seconds for deterministic tool output. */
export const CACHE_TTL_SECONDS = {
  pick_fonts: 60 * 60 * 24 * 30,
  pick_colors: 60 * 60 * 24 * 30,
  get_layout_patterns: 60 * 60 * 24 * 30,
  choose_images: 60 * 60 * 24 * 14,
  optimize_copy: 60 * 60 * 24 * 7,
  audit_page: 60 * 60,
  verify_fix: 60 * 60,
  design_page: 60 * 60 * 24 * 30,
  design_logo: 60 * 60 * 24 * 30,
  make_creatives: 60 * 60 * 24 * 30,
  design_cli: 60 * 60 * 24 * 30,
  map_code: 60 * 60 * 24 * 30,
  plan_site: 60 * 60 * 24 * 30,
  // Short: an agent fixes the page and grades it again.
  audit_seo: 60 * 5,
  make_seo_files: 60 * 60 * 24,
  plan_post: 60 * 60 * 24 * 30,
  grade_post: 60 * 60 * 24,
  make_image_prompt: 60 * 60 * 24 * 30,
  plan_game: 60 * 60 * 24 * 30,
  // Never cached: the reply quotes private code, private writing or what a person is about to buy.
  review_diff: 0,
  match_writing_style: 0,
  compare_products: 0,
} as const;
