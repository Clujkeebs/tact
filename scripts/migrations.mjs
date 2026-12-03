import { readdirSync } from "node:fs";

/**
 * One migration discovery rule, shared by `db:print` and `db:verify`.
 *
 * Only numbered `NNNN_name.sql` files are migrations. Anything else (a seed or
 * a scratch file) must never reach Supabase through `db:print`, and must never
 * be silently skipped by the verifier either.
 */
export const MIGRATION_PATTERN = /^\d{4}_.+\.sql$/;

export function listMigrations(directory) {
  const files = readdirSync(directory)
    .filter((file) => MIGRATION_PATTERN.test(file))
    .sort();
  if (files.length === 0) {
    throw new Error(`No numbered migrations (NNNN_name.sql) found in ${directory}`);
  }
  return files;
}
