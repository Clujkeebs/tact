#!/usr/bin/env node
/**
 * Apply `supabase/migrations` to a plain Postgres database (Neon, RDS,
 * self-hosted) and record what ran, so every deploy can run it safely.
 *
 * The migrations are written for Supabase. On plain Postgres a short prelude
 * creates what they reference and Supabase would provide: the `anon`,
 * `authenticated` and `service_role` roles and an `auth.uid()` that is always
 * null (no client role ever connects, so RLS policies simply match nothing).
 * The migration files themselves run unchanged.
 *
 * Each migration runs in its own transaction and is recorded in
 * `tact_schema_migrations`; a session advisory lock serialises two deploys that
 * build at the same moment.
 *
 * Usage:
 *   npm run db:migrate                      # needs DATABASE_URL (or POSTGRES_URL)
 *   node scripts/db-migrate.mjs --if-configured
 *       exits 0 without connecting when no plain-Postgres database is configured
 *       (no URL, or Supabase is set and owns the schema) — this is the Vercel
 *       build step.
 */

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { listMigrations } from "./migrations.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const MIGRATIONS_DIR = join(root, "supabase/migrations");
const LOCK_ID = 7_412_031; // arbitrary, fixed: "tact migrations"

export const PRELUDE = `
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end
$$;
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $fn$ select null::uuid $fn$;
create table if not exists public.tact_schema_migrations (
  name text primary key,
  applied_at timestamptz not null default now()
);
`;

/** The URL this runner should use, or null when plain Postgres is not the store. */
export function migrationTarget(environment = process.env) {
  const get = (name) => (environment[name] && environment[name].trim()) || undefined;
  const supabase =
    (get("NEXT_PUBLIC_SUPABASE_URL") ?? get("SUPABASE_URL")) && get("SUPABASE_SERVICE_ROLE_KEY");
  if (supabase) return null;
  // DDL through a transaction-mode pooler can lose session state; prefer the
  // direct host when the integration provides one.
  return (
    get("DATABASE_URL_UNPOOLED") ??
    get("POSTGRES_URL_NON_POOLING") ??
    get("DATABASE_URL") ??
    get("POSTGRES_URL") ??
    null
  );
}

/**
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>, exec?: (sql: string) => Promise<unknown> }} db
 *   `exec` runs a multi-statement script (PGlite); node-postgres runs one with `query`.
 * @param {{ files?: string[], read?: (file: string) => string, log?: (line: string) => void }} [options]
 * @returns {Promise<{ applied: string[], skipped: string[] }>}
 */
export async function applyMigrations(db, options = {}) {
  const files = options.files ?? listMigrations(MIGRATIONS_DIR);
  const read = options.read ?? ((file) => readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  const log = options.log ?? (() => {});
  const run = (sql) => (db.exec ? db.exec(sql) : db.query(sql));

  await run(PRELUDE);
  // PGlite and some managed hosts lack pgcrypto. gen_random_uuid() is core since
  // PostgreSQL 13, so only the create-extension line is skipped, never the schema.
  const hasPgcrypto =
    (await db.query("select 1 from pg_available_extensions where name = 'pgcrypto'")).rows.length > 0;

  const done = new Set(
    (await db.query("select name from public.tact_schema_migrations")).rows.map((row) => row.name),
  );
  const applied = [];
  const skipped = [];
  for (const file of files) {
    if (done.has(file)) {
      skipped.push(file);
      continue;
    }
    let sql = read(file);
    if (!hasPgcrypto) sql = sql.replace(/^create extension if not exists "pgcrypto";$/m, "");
    await run("begin");
    try {
      await run(sql);
      await db.query("insert into public.tact_schema_migrations (name) values ($1)", [file]);
      await run("commit");
    } catch (error) {
      await run("rollback");
      throw new Error(`${file} failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    applied.push(file);
    log(`applied ${file}`);
  }
  return { applied, skipped };
}

async function main() {
  const ifConfigured = process.argv.includes("--if-configured");
  const url = migrationTarget();
  if (!url) {
    const reason = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
      ? "Supabase is configured; apply its migrations with npm run db:print"
      : "no DATABASE_URL";
    if (ifConfigured) {
      console.log(`db:migrate: skipped (${reason}).`);
      return;
    }
    throw new Error(`db:migrate: nothing to migrate (${reason}).`);
  }

  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 15_000 });
  await client.connect();
  try {
    // Session-level: released when the connection closes, even after a failure.
    await client.query("select pg_advisory_lock($1)", [LOCK_ID]);
    const { applied, skipped } = await applyMigrations(client, {
      log: (line) => console.log(`db:migrate: ${line}`),
    });
    console.log(
      `db:migrate: ${applied.length} applied, ${skipped.length} already present (${applied.length + skipped.length} total).`,
    );
  } finally {
    await client.end();
  }
}

const isMain =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
