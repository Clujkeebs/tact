/**
 * The /status page's readiness contract, kept pure so both the browser and the
 * unit suite exercise the same rules. `/api/health` owns configuration; this
 * module only decides what the page may claim from that snapshot.
 */

export interface StatusSnapshot {
  ok?: boolean;
  storage?: string;
  auth?: string;
  app_url?: string;
  warnings?: unknown;
}

export interface Readiness {
  /** Production-ready: health is ok, Supabase backs storage and auth, HTTPS origin. */
  operational: boolean;
  requiredReady: boolean;
  originReady: boolean;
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
  const requiredReady = snapshot.storage === "supabase" && snapshot.auth === "supabase" && originReady;
  return {
    operational: snapshot.ok === true && requiredReady,
    requiredReady,
    originReady,
    warnings: cleanWarnings(snapshot.warnings),
  };
}
