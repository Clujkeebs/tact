/**
 * Production environment audit: are the values on the host complete and safe?
 *
 * Split from `preflight.mjs` so each module stays reviewable; the facade
 * re-exports the public functions the tests and CLI use.
 */
import {
  DEV_SESSION_SECRET,
  describeOrigin,
  fail,
  isLocalHost,
  pass,
  text,
  truncate,
  warn,
} from "./preflight-util.mjs";

/**
 * A plain-Postgres connection string. Only the scheme and host are reported:
 * the URL carries the password.
 */
function inspectPostgresUrl(raw) {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return fail("database", "Database", "DATABASE_URL is not a valid URL.");
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    return fail("database", "Database", `DATABASE_URL must be postgres:// (found ${parsed.protocol}//).`);
  }
  if (isLocalHost(parsed.hostname)) {
    return fail("database", "Database", `DATABASE_URL points at ${parsed.hostname}; production needs a reachable database.`);
  }
  return pass(
    "database",
    "Database",
    `Postgres at ${parsed.hostname} with password sign-in; the build applies migrations (npm run db:migrate).`,
  );
}

/**
 * Audit the values that will be present on the host. This is intentionally
 * stricter than "does the process start": a predictable secret, a localhost
 * origin or a half-configured Stripe account all produce a deployment that
 * responds but cannot be launched.
 */
export function inspectEnv(env = process.env) {
  const get = (name) => text(env[name]);
  const checks = [];

  // 1. Public origin. Baked into canonicals, sitemap, OG URLs and Stripe
  // redirects at build time, so it must be correct before `next build`.
  const primaryOrigin = get("NEXT_PUBLIC_APP_URL");
  const fallbackOrigin = get("APP_URL") ?? get("APP_ORIGIN");
  const rawOrigin = primaryOrigin ?? fallbackOrigin;
  if (!rawOrigin) {
    checks.push(
      fail(
        "app_url",
        "NEXT_PUBLIC_APP_URL",
        "missing. Set the final HTTPS origin (no trailing slash) before the build.",
      ),
    );
  } else {
    const parsed = describeOrigin(rawOrigin);
    const parsedUrl = parsed ? new URL(rawOrigin) : null;
    if (!parsed || !parsedUrl) {
      checks.push(fail("app_url", "NEXT_PUBLIC_APP_URL", `not a valid URL: ${truncate(rawOrigin, 80)}`));
    } else if (parsedUrl.protocol !== "https:") {
      checks.push(fail("app_url", "NEXT_PUBLIC_APP_URL", `must be https (found ${parsedUrl.protocol}//).`));
    } else if (isLocalHost(parsedUrl.hostname)) {
      checks.push(
        fail(
          "app_url",
          "NEXT_PUBLIC_APP_URL",
          "points at localhost, so canonicals, the sitemap and OG URLs would ship the wrong origin.",
        ),
      );
    } else if (parsedUrl.pathname !== "/" || parsedUrl.search || parsedUrl.hash) {
      checks.push(
        fail(
          "app_url",
          "NEXT_PUBLIC_APP_URL",
          `must be an origin only — found ${parsed}${parsedUrl.pathname === "/" ? "" : parsedUrl.pathname}${parsedUrl.search}${parsedUrl.hash}. Docs links, Stripe redirects and canonicals would carry it.`,
        ),
      );
    } else if (!primaryOrigin && fallbackOrigin) {
      checks.push(
        warn("app_url", "NEXT_PUBLIC_APP_URL", `only the fallback is set (${parsed}). Set NEXT_PUBLIC_APP_URL too.`),
      );
    } else if (rawOrigin.endsWith("/")) {
      checks.push(
        warn("app_url", "NEXT_PUBLIC_APP_URL", `${parsed} — the trailing slash is stripped at runtime; omit it.`),
      );
    } else {
      checks.push(pass("app_url", "NEXT_PUBLIC_APP_URL", parsed));
    }
  }

  // 2. Session signing secret. /api/health fails production below 16 chars.
  const authSecret = get("AUTH_SECRET");
  if (!authSecret) {
    checks.push(fail("auth_secret", "AUTH_SECRET", "missing. Health returns 503 and sign-in fails."));
  } else if (authSecret === DEV_SESSION_SECRET) {
    checks.push(fail("auth_secret", "AUTH_SECRET", "still the development value; anyone could forge a session."));
  } else if (authSecret.length < 16) {
    checks.push(
      fail("auth_secret", "AUTH_SECRET", `only ${authSecret.length} characters; health requires at least 16.`),
    );
  } else if (authSecret.length < 32) {
    checks.push(warn("auth_secret", "AUTH_SECRET", `${authSecret.length} characters; the checklist expects 32+.`));
  } else {
    checks.push(pass("auth_secret", "AUTH_SECRET", `set (${authSecret.length} characters).`));
  }

  // 3. Key pepper. Optional by design, but a shared value couples two rotations.
  const pepper = get("API_KEY_PEPPER");
  if (!pepper) {
    checks.push(
      warn(
        "key_pepper",
        "API_KEY_PEPPER",
        "missing; key hashes fall back to AUTH_SECRET, so rotating sessions also revokes every API key.",
      ),
    );
  } else if (authSecret && pepper === authSecret) {
    checks.push(
      warn("key_pepper", "API_KEY_PEPPER", "equals AUTH_SECRET; use a separate value so the two rotate independently."),
    );
  } else if (pepper.length < 16) {
    checks.push(warn("key_pepper", "API_KEY_PEPPER", `only ${pepper.length} characters; use 32+.`));
  } else {
    checks.push(pass("key_pepper", "API_KEY_PEPPER", `set (${pepper.length} characters).`));
  }

  // 4. Database: Supabase (store + email-code sign-in, all three values needed)
  // or, with no Supabase keys at all, plain Postgres (store + password sign-in).
  const supabaseUrl = get("NEXT_PUBLIC_SUPABASE_URL") ?? get("SUPABASE_URL");
  const anonKey = get("NEXT_PUBLIC_SUPABASE_ANON_KEY") ?? get("SUPABASE_ANON_KEY");
  const serviceKey = get("SUPABASE_SERVICE_ROLE_KEY");
  const postgresUrl = get("DATABASE_URL") ?? get("POSTGRES_URL");
  const supabaseProblems = [];
  const supabaseNotes = [];
  if (!supabaseUrl && !anonKey && !serviceKey && postgresUrl) {
    checks.push(inspectPostgresUrl(postgresUrl));
  } else if (!supabaseUrl) {
    supabaseProblems.push("NEXT_PUBLIC_SUPABASE_URL missing");
  } else {
    const parsed = describeOrigin(supabaseUrl);
    if (!parsed) {
      supabaseProblems.push("NEXT_PUBLIC_SUPABASE_URL is not a valid URL");
    } else {
      if (new URL(supabaseUrl).protocol !== "https:") {
        supabaseProblems.push("NEXT_PUBLIC_SUPABASE_URL must be https");
      }
      if (!new URL(supabaseUrl).hostname.endsWith(".supabase.co")) {
        supabaseNotes.push("URL is not a *.supabase.co host");
      }
    }
  }
  if (!anonKey) supabaseProblems.push("NEXT_PUBLIC_SUPABASE_ANON_KEY missing");
  if (!serviceKey) supabaseProblems.push("SUPABASE_SERVICE_ROLE_KEY missing");
  if (anonKey && serviceKey && anonKey === serviceKey) {
    supabaseProblems.push("the anon and service-role keys are identical");
  }
  if (anonKey && anonKey.startsWith("sb_secret_")) {
    supabaseProblems.push("NEXT_PUBLIC_SUPABASE_ANON_KEY looks like a secret key");
  }
  if (serviceKey && serviceKey.startsWith("sb_publishable_")) {
    supabaseProblems.push("SUPABASE_SERVICE_ROLE_KEY looks like a publishable key");
  }
  if (anonKey && !anonKey.startsWith("eyJ") && !anonKey.startsWith("sb_publishable_")) {
    supabaseNotes.push("anon key is not a JWT or sb_publishable_ value");
  }
  if (checks.some((entry) => entry.id === "database")) {
    // Plain Postgres was inspected above.
  } else if (supabaseProblems.length > 0) {
    const none = !supabaseUrl && !anonKey && !serviceKey;
    const detail = supabaseProblems.join("; ");
    checks.push(
      fail("database", "Database", none ? `set DATABASE_URL (Postgres), or Supabase: ${detail}` : `Supabase: ${detail}`),
    );
  } else if (supabaseNotes.length > 0) {
    checks.push(warn("database", "Database", `Supabase: ${supabaseNotes.join("; ")}.`));
  } else {
    checks.push(
      pass("database", "Database", `Supabase at ${describeOrigin(supabaseUrl)}, anon and service-role keys set.`),
    );
  }

  // 5. Stripe. Optional, but a partial configuration makes health 503.
  const stripeNames = ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "STRIPE_PRICE_PRO", "STRIPE_PRICE_BUILDER"];
  const stripeMissing = stripeNames.filter((name) => !get(name));
  const stripeAny = stripeMissing.length < stripeNames.length;
  if (!stripeAny) {
    checks.push(
      pass("stripe", "Stripe", "not configured (optional before charging; pricing shows the unconfigured state)."),
    );
  } else if (stripeMissing.length > 0) {
    checks.push(
      fail(
        "stripe",
        "Stripe",
        `partial configuration — missing ${stripeMissing.join(", ")}. Health returns 503 for a partial setup.`,
      ),
    );
  } else if (get("STRIPE_SECRET_KEY").startsWith("sk_live_")) {
    checks.push(
      warn(
        "stripe",
        "Stripe",
        "live key set — keep test mode until a reviewed Terms page and a monitored privacy mailbox exist.",
      ),
    );
  } else {
    checks.push(pass("stripe", "Stripe", "all four values set."));
  }

  // 6. Anthropic. Optional; the formula fallback keeps optimize_copy working.
  const anthropicKey = get("ANTHROPIC_API_KEY");
  const anthropicModel = get("ANTHROPIC_MODEL") ?? "claude-sonnet-5-5";
  if (!anthropicKey) {
    checks.push(pass("anthropic", "Anthropic", "not configured (optional; optimize_copy uses curated formulas)."));
  } else if (!get("ANTHROPIC_MODEL")) {
    checks.push(
      warn(
        "anthropic",
        "Anthropic",
        `key set but ANTHROPIC_MODEL is unset; the app will call ${anthropicModel}. Confirm that model is enabled.`,
      ),
    );
  } else {
    checks.push(pass("anthropic", "Anthropic", `key set (model ${anthropicModel}).`));
  }

  // 7. Flags that are safe locally and dangerous in production.
  if (get("ALLOW_DEV_AUTH") === "true") {
    checks.push(fail("dev_auth", "ALLOW_DEV_AUTH", "true — anyone could sign in as any email. Unset it."));
  } else {
    checks.push(pass("dev_auth", "ALLOW_DEV_AUTH", "unset."));
  }
  if (get("ALLOW_LOCAL_STORE") === "true") {
    checks.push(
      fail(
        "local_store",
        "ALLOW_LOCAL_STORE",
        "true on a serverless host — signups and usage reset on every deploy. Unset it.",
      ),
    );
  } else {
    checks.push(pass("local_store", "ALLOW_LOCAL_STORE", "unset."));
  }

  return {
    ok: checks.every((check) => check.status !== "fail"),
    checks,
  };
}
