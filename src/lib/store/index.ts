import { pgExecutor } from "../db/pg";
import { databaseUrl, driver, isProduction, supabaseConfig } from "../env";
import { LocalStore, localStore } from "./local";
import { PostgresStore } from "./postgres";
import { SupabaseStore } from "./supabase";
import type { Store } from "./types";

export type { Store } from "./types";

/**
 * Resolve the active store: Supabase when configured, then a plain Postgres
 * `DATABASE_URL`, otherwise the local JSON driver so the project runs with no
 * external services.
 */
export function getStore(): Store {
  const active = driver();
  if (active === "supabase") {
    const config = supabaseConfig();
    if (config) return new SupabaseStore(config.url, config.serviceRoleKey);
  }
  if (active === "postgres") {
    const url = databaseUrl();
    if (url) return new PostgresStore(pgExecutor(url));
  }

  // A serverless filesystem is read-only and ephemeral. Failing loudly at the
  // first request beats a mysterious 500 on signup or a quota that resets on
  // every deploy. Self-hosters with a persistent volume can opt in explicitly.
  if (isProduction && process.env.ALLOW_LOCAL_STORE !== "true") {
    throw new Error(
      "No database configured. Set DATABASE_URL (Postgres; npm run db:migrate), or NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (apply every migration in supabase/migrations; npm run db:print), or set ALLOW_LOCAL_STORE=true on a host with a writable persistent disk.",
    );
  }

  return localStore();
}

export { LocalStore, localStore };
