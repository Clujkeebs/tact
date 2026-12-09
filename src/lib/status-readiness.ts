/**
 * The /status page's readiness contract, kept pure so both the browser and the
 * unit suite exercise the same rules. `/api/health` owns configuration; this
 * module only decides what the page may claim from that snapshot.
 */

export interface StatusSnapshot {
  ok?: boolean;
  storage?: string;
  /** Health explicitly permits the local store on this host. */
  local_store_allowed?: boolean;
  auth?: string;
  app_url?: string;
  warnings?: unknown;
}

export interface Readiness {
  /** Services are configured: health is ok, storage and auth are real, HTTPS origin. */
  operational: boolean;
  originReady: boolean;
  /** Supabase, plain Postgres, or the documented persistent-disk local store with health otherwise green. */
  databaseReady: boolean;
  authReady: boolean;
  warnings: string[];
}

export function hasHttpsOrigin(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname !== "localhost" &&
      parsed.hostname !== "127.0.0.1" &&
      parsed.hostname !== "[::1]"
    );
  } catch {
    return false;
  }
}

/** Never let a malformed health payload crash the page. */
export function cleanWarnings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

export function assessReadiness(snapshot: StatusSnapshot): Readiness {
  const originReady = hasHttpsOrigin(snapshot.app_url);
  // Public-launch auth is per-user: Supabase email codes, or passwords on plain
  // Postgres. Access-code mode keeps the app usable for a private preview but is
  // one shared secret, so it must not turn "Production database" or "Sign-in"
  // green. Dev auth is never ready either.
  const authReady = snapshot.auth === "supabase" || snapshot.auth === "password";
  // README supports ALLOW_LOCAL_STORE=true on a host with a persistent disk.
  // Health is green there (no warnings), so accept it rather than calling a
  // supported mode broken. A dev server still fails on authReady.
  const localStoreAccepted = snapshot.storage === "local" && snapshot.local_store_allowed === true && authReady;
  const databaseReady = snapshot.storage === "supabase" || snapshot.storage === "postgres" || localStoreAccepted;
  return {
    operational: snapshot.ok === true && databaseReady && authReady && originReady,
    originReady,
    databaseReady,
    authReady,
    warnings: cleanWarnings(snapshot.warnings),
  };
}
