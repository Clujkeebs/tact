#!/usr/bin/env node
/**
 * Verify every Supabase migration against a real PostgreSQL engine.
 *
 * Runs `supabase/migrations/NNNN_*.sql` in filename order against PGlite
 * (PostgreSQL compiled to WASM), with Supabase's `auth` schema, `auth.uid()`,
 * roles and default grants stubbed. No Supabase project, credentials or Docker
 * are required, so this is safe to run in CI.
 *
 * The expected objects come from `src/lib/db/schema-contract.json`, the same
 * file `/api/health` probes. Drift is checked in both directions:
 *   - every contract table, column and function must exist after the migrations
 *     (and name the migration that should have created it), and
 *   - every public table, column and function created by the migrations must be
 *     declared in the contract.
 *
 * A missing or broken migration is reported as a clean, named FAIL with a
 * summary and a non-zero exit code; every check that can still run does run.
 *
 * Usage: npm run db:verify
 */

import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { functionKey, inspectContract, normalizeArgs } from "../src/lib/db/contract.mjs";
import { listMigrations } from "./migrations.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const migrationsDir = join(root, "supabase/migrations");
const contractPath = join(root, "src/lib/db/schema-contract.json");
const USER_A = "11111111-1111-1111-1111-111111111111";
const USER_B = "22222222-2222-2222-2222-222222222222";

let passes = 0;
const failures = [];

function pass(name) {
  passes += 1;
  console.log(`  ok  ${name}`);
}

function fail(name, detail = "") {
  failures.push(name);
  const message = detail ? `  <- ${String(detail).split("\n")[0]}` : "";
  console.log(`FAIL  ${name}${message}`);
}

function check(name, condition, detail = "") {
  if (condition) pass(name);
  else fail(name, detail);
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

// Argument types only: `pg_get_function_identity_arguments` includes parameter
// names ("p_user_id uuid"), which would make the contract impossible to match.
const FUNCTION_SIGNATURES = `select p.proname as name,
    coalesce((
      select string_agg(format_type(p.proargtypes[i], null), ', ' order by i)
      from generate_subscripts(p.proargtypes, 1) as i
    ), '') as args
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'`;

/** Run a group of checks; one thrown query never aborts the remaining groups. */
async function group(name, fn) {
  try {
    await fn();
  } catch (error) {
    fail(name, messageOf(error));
  }
}

async function expectError(name, sql, code, params) {
  try {
    await db.query(sql, params);
    fail(name, "expected an error, none was raised");
  } catch (error) {
    const actual = String(error.code ?? "");
    if (!code || actual === code) pass(`${name} [${actual || "error"}]`);
    else fail(name, `expected ${code}, got ${actual}: ${messageOf(error)}`);
  }
}

let migrationFiles;
try {
  migrationFiles = listMigrations(migrationsDir);
} catch (error) {
  console.error(messageOf(error));
  process.exit(1);
}

let contract;
try {
  contract = JSON.parse(readFileSync(contractPath, "utf8"));
} catch (error) {
  console.error(`Cannot read the schema contract at ${contractPath}: ${messageOf(error)}`);
  process.exit(1);
}
// The same validator health executes: one rule set, one set of named issues.
const inspection = inspectContract(contract);
if (!inspection.valid) {
  console.error(`Schema contract is invalid:\n- ${inspection.issues.join("\n- ")}`);
  process.exit(1);
}
contract = inspection.contract;

const expectedTables = new Map(contract.tables.map((table) => [table.name, table]));
const expectedColumns = new Map();
for (const table of contract.tables) {
  for (const column of table.columns) {
    expectedColumns.set(`${table.name}.${column}`, table.migration);
  }
  for (const column of table.addedColumns ?? []) {
    expectedColumns.set(`${table.name}.${column.name}`, column.migration);
  }
}
const expectedFunctions = new Map(contract.functions.map((fn) => [functionKey(fn), fn]));

const referencedMigrations = new Set();
for (const table of contract.tables) {
  referencedMigrations.add(table.migration);
  for (const column of table.addedColumns ?? []) referencedMigrations.add(column.migration);
}
for (const fn of contract.functions) referencedMigrations.add(fn.migration);

const db = new PGlite();

/** Objects that currently exist in `public`, used to attribute each migration. */
async function snapshot() {
  const tables = await db.query("select tablename from pg_tables where schemaname = 'public'");
  const columns = await db.query(
    "select table_name, column_name from information_schema.columns where table_schema = 'public'",
  );
  const functions = await db.query(FUNCTION_SIGNATURES);
  return {
    tables: new Set(tables.rows.map((row) => row.tablename)),
    columns: new Set(columns.rows.map((row) => `${row.table_name}.${row.column_name}`)),
    functions: new Set(functions.rows.map((row) => `${row.name}(${normalizeArgs(row.args)})`)),
  };
}

try {
  const version = (await db.query("select version()")).rows[0].version;
  console.log(`PostgreSQL engine: ${version}`);
  console.log(`Migrations: ${migrationFiles.join(", ")}`);
  console.log(`Contract: ${expectedTables.size} tables, ${expectedColumns.size} columns, ${expectedFunctions.size} functions\n`);

  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema public to anon, authenticated;
    -- Supabase's default privileges give clients ALL on new public tables. Set
    -- them before the migrations so the REVOKE in 0001 is what denies UPDATE.
    alter default privileges in schema public grant all on tables to anon, authenticated;
  `);

  // PGlite's bundled build has no pgcrypto. On Supabase the extension exists and
  // gen_random_uuid() is core since PostgreSQL 13, so skipping only that line does
  // not change the schema under test.
  const hasPgcrypto =
    (await db.query("select 1 from pg_available_extensions where name = 'pgcrypto'")).rows.length > 0;
  if (!hasPgcrypto) {
    console.log("note  pgcrypto is unavailable in this engine; skipping only its create-extension line\n");
  }

  // Attribution: record which file first introduced each object, so a manifest
  // entry cannot name a migration that merely exists.
  const origins = { tables: new Map(), columns: new Map(), functions: new Map() };
  let previous = await snapshot();

  for (const file of migrationFiles) {
    let sql = readFileSync(join(migrationsDir, file), "utf8");
    if (!hasPgcrypto) sql = sql.replace(/create extension[^;]+;/i, "-- pgcrypto: provided by Supabase");
    const started = Date.now();
    try {
      await db.exec(sql);
      pass(`${file} applied (${Date.now() - started}ms)`);
    } catch (error) {
      fail(`${file} applied`, messageOf(error));
      console.log(`\n${passes} passed, ${failures.length} failed`);
      console.log(`Failed: ${failures.join("; ")}`);
      process.exit(1);
    }

    const current = await snapshot();
    for (const name of current.tables) {
      if (!previous.tables.has(name) && !origins.tables.has(name)) origins.tables.set(name, file);
    }
    for (const name of current.columns) {
      if (!previous.columns.has(name) && !origins.columns.has(name)) origins.columns.set(name, file);
    }
    for (const name of current.functions) {
      if (!previous.functions.has(name) && !origins.functions.has(name)) origins.functions.set(name, file);
    }
    previous = current;
  }

  // Contract -> migration files: a typo in the manifest must not become a
  // confusing "object missing" later.
  await group("schema contract references", async () => {
    const missing = [...referencedMigrations].filter((file) => !migrationFiles.includes(file));
    check(
      "every schema-contract entry names an existing migration file",
      missing.length === 0,
      `missing ${missing.join(", ")}`,
    );
  });

  // Contract -> database: every declared table and column must exist.
  for (const table of contract.tables) {
    await group(`table ${table.name}`, async () => {
      const { rows } = await db.query("select to_regclass($1) as oid", [`public.${table.name}`]);
      const exists = rows[0].oid !== null;
      check(`table public.${table.name} exists (${table.migration})`, exists);
      if (!exists) return;

      const columns = await db.query(
        `select column_name from information_schema.columns
         where table_schema = 'public' and table_name = $1`,
        [table.name],
      );
      const present = new Set(columns.rows.map((row) => row.column_name));
      const missing = [];
      for (const column of table.columns) {
        if (!present.has(column)) missing.push(`${column} (${table.migration})`);
      }
      for (const column of table.addedColumns ?? []) {
        if (!present.has(column.name)) missing.push(`${column.name} (${column.migration})`);
      }
      check(
        `public.${table.name} has every declared column`,
        missing.length === 0,
        `missing ${missing.join(", ")}`,
      );
    });
  }

  // Contract -> database: functions, including the non-probed trigger helper.
  for (const fn of contract.functions) {
    await group(`function ${fn.name}`, async () => {
      const signature = fn.args.length
        ? `public.${fn.name}(${fn.args.join(",")})`
        : `public.${fn.name}()`;
      const { rows } = await db.query("select to_regprocedure($1) as oid", [signature]);
      check(`function ${signature} exists (${fn.migration})`, rows[0].oid !== null);
    });
  }

  // Database -> contract: nothing in public may exist outside the manifest. A
  // migration that adds an undeclared object fails here by name.
  await group("schema drift", async () => {
    const tables = await db.query("select tablename from pg_tables where schemaname = 'public'");
    const extraTables = tables.rows
      .map((row) => row.tablename)
      .filter((name) => !expectedTables.has(name));
    check(
      "no public table exists outside schema-contract.json",
      extraTables.length === 0,
      `undeclared ${extraTables.join(", ")}`,
    );

    const columns = await db.query(
      "select table_name, column_name from information_schema.columns where table_schema = 'public'",
    );
    const extraColumns = columns.rows
      .filter((row) => !expectedColumns.has(`${row.table_name}.${row.column_name}`))
      .map((row) => `${row.table_name}.${row.column_name}`);
    check(
      "no public column exists outside schema-contract.json",
      extraColumns.length === 0,
      `undeclared ${extraColumns.join(", ")}`,
    );

    const functions = await db.query(FUNCTION_SIGNATURES);
    const extraFunctions = functions.rows
      .filter((row) => !expectedFunctions.has(`${row.name}(${normalizeArgs(row.args)})`))
      .map((row) => `${row.name}(${row.args})`);
    check(
      "no public function exists outside schema-contract.json",
      extraFunctions.length === 0,
      `undeclared ${extraFunctions.join(", ")}`,
    );
  });

  // The `migration` field must name the file that first created the object, not
  // merely a file that exists: pointing users at 0003 must fail here by name.
  await group("migration attribution", async () => {
    const tableMismatches = contract.tables
      .filter(
        (table) => origins.tables.has(table.name) && origins.tables.get(table.name) !== table.migration,
      )
      .map(
        (table) =>
          `public.${table.name}: declared ${table.migration}, created by ${origins.tables.get(table.name)}`,
      );
    check(
      "every table names the migration that created it",
      tableMismatches.length === 0,
      tableMismatches.join("; "),
    );

    const columnMismatches = [];
    for (const table of contract.tables) {
      for (const column of table.columns) {
        const key = `${table.name}.${column}`;
        if (origins.columns.has(key) && origins.columns.get(key) !== table.migration) {
          columnMismatches.push(
            `${key}: declared ${table.migration}, created by ${origins.columns.get(key)}`,
          );
        }
      }
      for (const column of table.addedColumns ?? []) {
        const key = `${table.name}.${column.name}`;
        if (origins.columns.has(key) && origins.columns.get(key) !== column.migration) {
          columnMismatches.push(
            `${key}: declared ${column.migration}, created by ${origins.columns.get(key)}`,
          );
        }
      }
    }
    check(
      "every column names the migration that created it",
      columnMismatches.length === 0,
      columnMismatches.join("; "),
    );

    const functionMismatches = contract.functions
      .filter((fn) => {
        const key = functionKey(fn);
        return origins.functions.has(key) && origins.functions.get(key) !== fn.migration;
      })
      .map(
        (fn) =>
          `${functionKey(fn)}: declared ${fn.migration}, created by ${origins.functions.get(functionKey(fn))}`,
      );
    check(
      "every function names the migration that created it",
      functionMismatches.length === 0,
      functionMismatches.join("; "),
    );
  });

  // A declared column can exist yet still be wrong; this is the one semantic
  // property the app depends on for consent gating.
  await group("column semantics", async () => {
    const consent = await db.query(
      `select is_nullable, column_default from information_schema.columns
       where table_schema = 'public' and table_name = 'users' and column_name = 'analytics_consent'`,
    );
    check(
      "users.analytics_consent is NOT NULL and defaults to false",
      consent.rows.length === 1 &&
        consent.rows[0].is_nullable === "NO" &&
        /false/.test(consent.rows[0].column_default ?? ""),
      JSON.stringify(consent.rows),
    );
  });

  let fixturesLoaded = false;
  await group("fixture data", async () => {
    await db.exec(`
      insert into public.users (id, email) values ('${USER_A}', 'a@example.com');
      insert into public.users (id, email) values ('${USER_B}', 'b@example.com');
      insert into public.api_keys (user_id, key_hash, key_prefix, last_four) values
        ('${USER_A}', 'hash-a', 'tk_live_a', 'aaaa'),
        ('${USER_B}', 'hash-b', 'tk_live_b', 'bbbb');
      insert into public.subscriptions (user_id, plan, status) values
        ('${USER_A}', 'pro', 'active'),
        ('${USER_B}', 'free', 'active');
      insert into public.usage_logs (user_id, api_key_id, tool, tokens_in, tokens_out, period_month)
        select '${USER_A}', id, 'extract', 10, 20, '2026-12' from public.api_keys where key_hash = 'hash-a';
      insert into public.cache (key, tool, output, expires_at) values
        ('live', 'extract', '{"ok":true}'::jsonb, now() + interval '10 minutes'),
        ('dead', 'extract', '{"ok":false}'::jsonb, now() - interval '10 minutes');
      insert into public.analytics_events (name, user_id, dedupe_key)
        values ('signup', '${USER_A}', '${USER_A}:signup');
    `);
    fixturesLoaded = true;
    console.log("note  fixture rows inserted");
  });

  await group("defaults", async () => {
    if (!fixturesLoaded) {
      console.log("skip  inserted-user defaults (fixtures unavailable)");
      return;
    }
    const inserted = await db.query(
      "select analytics_consent, created_at from public.users where id = $1",
      [USER_A],
    );
    check(
      "inserted user gets analytics_consent=false and created_at",
      inserted.rows[0].analytics_consent === false && Boolean(inserted.rows[0].created_at),
    );
    const keyName = await db.query("select name from public.api_keys where key_hash = 'hash-a'");
    check("api_keys.name defaults to 'default'", keyName.rows[0]?.name === "default");
  });

  await group("updated_at trigger", async () => {
    if (!fixturesLoaded) {
      console.log("skip  updated_at trigger (fixtures unavailable)");
      return;
    }
    await db.exec(
      `update public.subscriptions set status = 'past_due', updated_at = now() - interval '10 days'
       where user_id = '${USER_A}'`,
    );
    const touched = await db.query(
      "select updated_at > now() - interval '1 minute' as fresh from public.subscriptions where user_id = $1",
      [USER_A],
    );
    check("subscriptions_touch_updated_at rewrites updated_at", touched.rows[0].fresh === true);
  });

  await group("checkout lock", async () => {
    if (!fixturesLoaded) {
      console.log("skip  checkout lock (fixtures unavailable)");
      return;
    }
    const first = await db.query("select public.claim_checkout_lock($1, 60) as locked", [USER_A]);
    const concurrent = await db.query("select public.claim_checkout_lock($1, 60) as locked", [USER_A]);
    await db.exec(
      `update public.checkout_locks set locked_until = now() - interval '1 second' where user_id = '${USER_A}'`,
    );
    const reclaimed = await db.query("select public.claim_checkout_lock($1, 60) as locked", [USER_A]);
    check(
      "claim_checkout_lock: fresh=true, concurrent=false, expired reclaimable",
      first.rows[0].locked === true &&
        concurrent.rows[0].locked === false &&
        reclaimed.rows[0].locked === true,
      JSON.stringify([first.rows[0].locked, concurrent.rows[0].locked, reclaimed.rows[0].locked]),
    );
  });

  await group("constraints", async () => {
    await expectError(
      "subscriptions rejects an unknown plan",
      `insert into public.subscriptions (user_id, plan) values ('${USER_B}', 'platinum')`,
      "23514",
    );
    await expectError(
      "subscriptions rejects an unknown status",
      `insert into public.subscriptions (user_id, status) values ('${USER_B}', 'weird')`,
      "23514",
    );
    await expectError(
      "analytics rejects an unknown event name",
      "insert into public.analytics_events (name) values ('pageview')",
      "23514",
    );
    await expectError(
      "analytics dedupe_key is unique",
      `insert into public.analytics_events (name, dedupe_key) values ('signup', '${USER_A}:signup')`,
      "23505",
    );
    const generated = await db.query("select id from public.analytics_events limit 1");
    check(
      "gen_random_uuid() default works without pgcrypto",
      Boolean(generated.rows[0]) && /^[0-9a-f-]{36}$/.test(String(generated.rows[0].id)),
    );
  });

  await group("RLS", async () => {
    // The bootstrap set Supabase's default grants before the migrations, so these
    // checks measure the policies and the 0001 REVOKE, not a missing privilege.
    await db.exec("set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [USER_A]);

    const ownUser = await db.query("select id from public.users");
    check(
      "RLS: a signed-in user sees only their own users row",
      ownUser.rows.length === 1 && ownUser.rows[0].id === USER_A,
      JSON.stringify(ownUser.rows),
    );
    const ownKeys = await db.query("select user_id from public.api_keys");
    check(
      "RLS: api_keys filtered to the owner",
      ownKeys.rows.length >= 1 && ownKeys.rows.every((row) => row.user_id === USER_A),
    );
    const ownSub = await db.query("select user_id from public.subscriptions");
    check(
      "RLS: subscriptions filtered to the owner",
      ownSub.rows.length === 1 && ownSub.rows[0].user_id === USER_A,
    );
    const ownUsage = await db.query("select user_id from public.usage_logs");
    check(
      "RLS: usage_logs filtered to the owner",
      ownUsage.rows.length === 1 && ownUsage.rows[0].user_id === USER_A,
    );
    const cacheRows = await db.query("select key from public.cache");
    check("RLS: cache is unreadable by clients (no policy)", cacheRows.rows.length === 0);
    const analyticsRows = await db.query("select id from public.analytics_events");
    check("RLS: analytics_events is unreadable by clients (no policy)", analyticsRows.rows.length === 0);
    const lockRows = await db.query("select user_id from public.checkout_locks");
    check("RLS: checkout_locks is unreadable by clients (no policy)", lockRows.rows.length === 0);
    await expectError(
      "privileges: clients cannot insert users",
      "insert into public.users (email) values ('evil@example.com')",
      "42501",
    );
    await expectError(
      "privileges: clients cannot update users",
      "update public.users set email = 'evil@example.com'",
      "42501",
    );
    const userPrivileges = await db.query(
      `select has_table_privilege('authenticated', 'public.users', 'insert') as can_insert,
              has_table_privilege('authenticated', 'public.users', 'update') as can_update`,
    );
    check(
      "users privileges: clients keep INSERT but the REVOKE removes UPDATE",
      userPrivileges.rows[0].can_insert === true && userPrivileges.rows[0].can_update === false,
      JSON.stringify(userPrivileges.rows[0]),
    );
  });

  // The RLS group may have thrown before restoring the session; never let one
  // failure make every later check run as `authenticated`.
  await db.exec("reset role").catch((error) => {
    console.warn(`[taste] cleanup: could not reset the database role — ${error instanceof Error ? error.message : error}`);
  });
  await db.query("select set_config('request.jwt.claim.sub', '', false)").catch((error) => {
    console.warn(`[taste] cleanup: could not clear the JWT claim — ${error instanceof Error ? error.message : error}`);
  });

  await group("cache", async () => {
    if (!fixturesLoaded) {
      console.log("skip  cache purge and jsonb (fixtures unavailable)");
      return;
    }
    const purged = await db.query("delete from public.cache where expires_at < now() returning key");
    check(
      "expired cache rows are the only ones purged",
      purged.rows.length === 1 && purged.rows[0].key === "dead",
      JSON.stringify(purged.rows),
    );
    const liveCache = await db.query("select output from public.cache where key = 'live'");
    check("cache jsonb round-trips as an object", liveCache.rows[0]?.output?.ok === true);
  });

  await group("cascade", async () => {
    if (!fixturesLoaded) {
      console.log("skip  user cascade (fixtures unavailable)");
      return;
    }
    await db.exec(`delete from public.users where id = '${USER_B}'`);
    const cascaded = await db.query(
      `select (select count(*) from public.api_keys where user_id = $1) as keys,
              (select count(*) from public.subscriptions where user_id = $1) as subscriptions`,
      [USER_B],
    );
    check(
      "deleting a user cascades api_keys and subscriptions",
      Number(cascaded.rows[0].keys) === 0 && Number(cascaded.rows[0].subscriptions) === 0,
    );
  });

  await group("usage reservation", async () => {
    if (!fixturesLoaded) {
      console.log("skip  usage reservation (fixtures unavailable)");
      return;
    }
    // USER_A already has one billable row for 2026-12. A limit of 2 allows the
    // next call and refuses the one after it.
    const allowed = await db.query(
      `select id, allowed, used from public.reserve_usage($1, '2026-12', 2, 'extract', null, now())`,
      [USER_A],
    );
    const denied = await db.query(
      `select id, allowed, used from public.reserve_usage($1, '2026-12', 2, 'extract', null, now())`,
      [USER_A],
    );
    const count = await db.query(
      "select count(*)::int as n from public.usage_logs where user_id = $1 and period_month = '2026-12' and billable",
      [USER_A],
    );
    check(
      "reserve_usage allows up to the limit and refuses the next unit",
      allowed.rows[0]?.allowed === true &&
        allowed.rows[0]?.used === 2 &&
        denied.rows[0]?.allowed === false &&
        denied.rows[0]?.used === 2 &&
        count.rows[0]?.n === 2,
      JSON.stringify({ allowed: allowed.rows[0], denied: denied.rows[0], count: count.rows[0] }),
    );
    await db.query("delete from public.usage_logs where id = $1", [allowed.rows[0]?.id]);
  });

  await group("function privileges", async () => {
    const rpcs = contract.functions.filter((fn) => fn.kind === "rpc");
    if (rpcs.length === 0) {
      console.log("skip  function privileges (no RPC in the contract)");
      return;
    }
    for (const rpc of rpcs) {
      const signature = `public.${rpc.name}(${rpc.args.join(",")})`;
      const serviceExecute = await db.query(
        "select has_function_privilege('service_role', $1, 'execute') as allowed",
        [signature],
      );
      check(`service_role can execute ${rpc.name}`, serviceExecute.rows[0].allowed === true);
      const anonExecute = await db.query(
        "select has_function_privilege('anon', $1, 'execute') as allowed",
        [signature],
      );
      check(`anon cannot execute ${rpc.name}`, anonExecute.rows[0].allowed === false);
    }
  });
} catch (error) {
  // Last resort: a setup failure must not dump a bundled-engine stack trace.
  fail("verification harness", messageOf(error));
}

console.log(`\n${passes} passed, ${failures.length} failed`);
if (failures.length > 0) {
  console.log(`Failed: ${failures.join("; ")}`);
  process.exitCode = 1;
}
