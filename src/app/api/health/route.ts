import { configured as githubBranchConfigured } from "@/lib/portable/provider";
import {
  anthropicConfig,
  authMode,
  driver,
  isProduction,
  optionalEnv,
  stripeReadiness,
  supabaseConfig,
  appUrl,
  databaseUrl,
} from "@/lib/env";
import type { SupabaseEnv } from "@/lib/env";
import { json } from "@/lib/api/http";
import { pgExecutor } from "@/lib/db/pg";
import {
  columnChecks as COLUMN_CHECKS,
  contractIssues,
  functionChecks as FUNCTION_CHECKS,
  schemaContract,
  tableChecks as TABLE_CHECKS,
} from "@/lib/db/schema";
import { inspectPostgresSchema } from "@/lib/store/postgres";
import { logSuppressed } from "@/lib/suppressed";
import { TOOL_VERSION } from "@/lib/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface HealthConfiguration {
  issues: string[];
  storageMisconfigured: boolean;
}

interface DatabaseProbe {
  ready: boolean | null;
  issues: string[];
}

// The expected tables, columns and functions come from the single contract in
// `src/lib/db/schema-contract.json`; `npm run db:verify` executes the same one
// against PostgreSQL, so the probe and the check cannot drift apart.

/** New publishable/secret keys belong in apikey, not Authorization. Legacy JWTs need both. */
function supabaseHeaders(key: string): Record<string, string> {
  return {
    apikey: key,
    ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}),
    Accept: "application/json",
  };
}

/**
 * One bounded, read-only Supabase request. Cancel the body so a slow database
 * cannot leave a socket open after the health response is sent.
 */
async function supabaseRequest(
  config: SupabaseEnv,
  path: string,
  key: string,
  init: { method?: string; body?: string } = {},
): Promise<Response> {
  try {
    const response = await fetch(`${config.url.replace(/\/$/, "")}${path}`, {
      method: init.method ?? "GET",
      headers: {
        ...supabaseHeaders(key),
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      ...(init.body ? { body: init.body } : {}),
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    await response.body?.cancel().catch((error) => logSuppressed("health probe body cancel", error));
    return response;
  } catch (error) {
    logSuppressed("health probe request", error);
    return new Response(null, { status: 503 });
  }
}

let cachedProbe: { checkedAt: number; value: DatabaseProbe } | null = null;
const PROBE_CACHE_MS = 30_000;

/**
 * Verify the keys and the complete migration set, not merely that the host is
 * reachable. A valid service key with a missing table, or a publishable key
 * pasted into the anon slot, must fail the launch check before a user hits it.
 *
 * All probes run concurrently, so the worst case is one 2.5s timeout rather
 * than five sequential ones. The result is cached briefly because /api/health
 * is public and unauthenticated: a monitor or attacker must not be able to fan
 * out fourteen Supabase requests on every hit.
 */
async function runDatabaseProbe(): Promise<DatabaseProbe> {
  if (driver() === "postgres") return runPostgresProbe();
  const config = supabaseConfig();
  if (!config) return { ready: null, issues: [] };

  const [serviceAdmin, anonHealth, anonAdmin, tableResults, columnResults, functionResults] =
    await Promise.all([
      supabaseRequest(config, "/auth/v1/admin/users?page=1&per_page=1", config.serviceRoleKey),
      config.anonKeyIsServiceRole
        ? Promise.resolve(new Response(null, { status: 200 }))
        : supabaseRequest(config, "/auth/v1/health", config.anonKey),
      config.anonKeyIsServiceRole
        ? Promise.resolve(new Response(null, { status: 401 }))
        : supabaseRequest(config, "/auth/v1/admin/users?page=1&per_page=1", config.anonKey),
      Promise.all(
        TABLE_CHECKS.map(async (check) => ({
          ...check,
          ok: (await supabaseRequest(config, check.path, config.serviceRoleKey)).ok,
        })),
      ),
      Promise.all(
        COLUMN_CHECKS.map(async (check) => ({
          ...check,
          ok: (await supabaseRequest(config, check.path, config.serviceRoleKey)).ok,
        })),
      ),
      // A present table is not enough for 0003: checkout calls the RPC directly.
      // An empty call returns 400 (bad arguments) when it exists but 404 when it
      // does not, so this cannot create a lock.
      Promise.all(
        FUNCTION_CHECKS.map(async (check) => ({
          ...check,
          status: (
            await supabaseRequest(config, check.path, config.serviceRoleKey, {
              method: "POST",
              body: "{}",
            })
          ).status,
        })),
      ),
    ]);

  const issues: string[] = [];

  if (!serviceAdmin.ok) {
    issues.push(
      "SUPABASE_SERVICE_ROLE_KEY does not have service-role access. Use the secret/service-role key, not the anon key.",
    );
  }
  if (!config.anonKeyIsServiceRole && !anonHealth.ok) {
    issues.push("NEXT_PUBLIC_SUPABASE_ANON_KEY is invalid or rejected by Supabase Auth.");
  }
  if (anonAdmin.ok) {
    issues.push(
      "NEXT_PUBLIC_SUPABASE_ANON_KEY has service-role access. Use the public anon/publishable key instead.",
    );
  }

  // `users` is the app's sentinel table; fall back to the first declared table so
  // the probe never depends on a name the contract does not contain.
  const sentinel = tableResults.find((check) => check.table === "users") ?? tableResults[0];
  if (!sentinel?.ok) {
    issues.push(
      "Database probe failed. Check the Supabase URL and service-role key, then apply every migration (npm run db:print).",
    );
    return { ready: false, issues };
  }

  const missingTables = tableResults.filter((check) => !check.ok);
  if (missingTables.length > 0) {
    issues.push(
      `Database schema is incomplete: missing ${missingTables
        .map((check) => `${check.table} (apply ${check.migration})`)
        .join(", ")}.`,
    );
  }

  const missingColumns = columnResults.filter((check) => !check.ok);
  if (missingColumns.length > 0) {
    issues.push(
      `Database schema is incomplete: missing ${missingColumns
        .map((check) => `${check.column} (apply ${check.migration})`)
        .join(", ")}.`,
    );
  }

  for (const check of functionResults) {
    if (check.status === 404) {
      issues.push(
        `Database schema is incomplete: missing function ${check.name} (apply ${check.migration}).`,
      );
    }
  }

  return { ready: issues.length === 0, issues };
}

/**
 * Plain Postgres: one catalogue read compares the live schema with the same
 * contract. A connection failure is reported, never thrown at the monitor.
 */
async function runPostgresProbe(): Promise<DatabaseProbe> {
  const url = databaseUrl();
  if (!url) return { ready: null, issues: [] };
  try {
    const issues = await Promise.race([
      inspectPostgresSchema(pgExecutor(url), schemaContract),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("timed out after 5s")), 5_000).unref(),
      ),
    ]);
    return { ready: issues.length === 0, issues };
  } catch (error) {
    // The public response stays generic (a driver error can name hosts and
    // users); the server log keeps the cause.
    console.error("[tact] health postgres probe failed:", error);
    return {
      ready: false,
      issues: ["Database probe failed. Check DATABASE_URL and that the database is reachable."],
    };
  }
}

async function probeDatabase(): Promise<DatabaseProbe> {
  if (cachedProbe && Date.now() - cachedProbe.checkedAt < PROBE_CACHE_MS) {
    return cachedProbe.value;
  }
  const value = await runDatabaseProbe();
  cachedProbe = { checkedAt: Date.now(), value };
  return value;
}

/**
 * Configuration probe for launch checks. Never returns secret values.
 *
 * A deployment is not "ok" just because it responds: missing auth secrets,
 * dev auth in production, a serverless local store, an invalid anon key, a
 * partial schema and incomplete Stripe setup all produce a broken or unsafe
 * app. Surface them here rather than letting a green check hide the problem.
 */
function inspectConfiguration(): HealthConfiguration {
  const issues: string[] = [];

  // A malformed manifest silently drops probes, so refuse to report green.
  if (contractIssues.length > 0) {
    issues.push(
      `Schema contract is invalid: ${contractIssues.join("; ")}. Fix src/lib/db/schema-contract.json and run npm run db:verify.`,
    );
  }
  const storageMisconfigured =
    isProduction && driver() === "local" && process.env.ALLOW_LOCAL_STORE !== "true";

  const authSecret = optionalEnv("AUTH_SECRET");
  if (isProduction && (!authSecret || authSecret.length < 16)) {
    issues.push("AUTH_SECRET is missing or shorter than 16 characters; sign-in will fail.");
  }

  if (isProduction && authMode() === "unconfigured") {
    issues.push(
      "Sign-in is not configured. Set DATABASE_URL (password sign-in) or Supabase credentials, or TACT_ACCESS_CODE for a private preview, before exposing this deployment.",
    );
  }

  const accessCodeValue = optionalEnv("TACT_ACCESS_CODE");
  if (accessCodeValue && accessCodeValue.length < 16) {
    issues.push("TACT_ACCESS_CODE is shorter than 16 characters; private-preview sign-in is disabled.");
  }

  if (isProduction && process.env.ALLOW_DEV_AUTH === "true") {
    issues.push("ALLOW_DEV_AUTH is enabled in production; anyone can sign in as any email.");
  }

  if (supabaseConfig()?.anonKeyIsServiceRole) {
    issues.push(
      "NEXT_PUBLIC_SUPABASE_ANON_KEY is missing; auth is falling back to the service-role key.",
    );
  }

  if (storageMisconfigured) {
    issues.push(
      "No database configured. Set DATABASE_URL (Postgres; npm run db:migrate) or NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (apply every migration; npm run db:print), or set ALLOW_LOCAL_STORE=true on a host with a persistent disk.",
    );
  }

  const stripe = stripeReadiness();
  if (stripe.configured && !stripe.ready) {
    issues.push(`Stripe is partially configured; missing ${stripe.missing.join(", ")}.`);
  }

  return { issues, storageMisconfigured };
}

export async function GET() {
  const { issues, storageMisconfigured } = inspectConfiguration();
  const database = await probeDatabase();
  issues.push(...database.issues);
  const auth = authMode();
  const stripe = stripeReadiness();
  const storage = driver();
  // Say whether the local store is a supported choice here, instead of making
  // /status infer it from the absence of warnings (an unrelated Stripe warning
  // must not turn a valid persistent-disk deployment into “database missing”).
  const localStoreAllowed = storage === "local" && (!isProduction || process.env.ALLOW_LOCAL_STORE === "true");

  return json(
    {
      ok: issues.length === 0,
      name: "tact",
      version: TOOL_VERSION,
      app_url: appUrl(),
      storage,
      local_store_allowed: localStoreAllowed,
      auth,
      features: {
        claude: Boolean(anthropicConfig()),
        stripe: stripe.ready,
        demo: !storageMisconfigured && database.ready !== false,
        mcp: true,
        github_branch_configured: githubBranchConfigured(),
      },
      ...(issues.length > 0 ? { warnings: issues } : {}),
      timestamp: new Date().toISOString(),
    },
    issues.length > 0 ? 503 : 200,
  );
}
