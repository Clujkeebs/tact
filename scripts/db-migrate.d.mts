/**
 * Types for `db-migrate.mjs`. The implementation stays plain ESM so it runs with
 * `node scripts/db-migrate.mjs` (no build step); this declaration is what
 * `tsc --noEmit` and the tests see.
 */

export interface MigrationExecutor {
  query(sql: string, params?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
  /** Multi-statement scripts (PGlite). node-postgres runs them through `query`. */
  exec?(sql: string): Promise<unknown>;
}

export const MIGRATIONS_DIR: string;
export const PRELUDE: string;
export function migrationTarget(environment?: Record<string, string | undefined>): string | null;
export function applyMigrations(
  db: MigrationExecutor,
  options?: { files?: string[]; read?: (file: string) => string; log?: (line: string) => void },
): Promise<{ applied: string[]; skipped: string[] }>;
