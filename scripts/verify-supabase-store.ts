#!/usr/bin/env -S npx tsx
/**
 * Opt-in real-HTTP proof of the SupabaseStore quota path.
 *
 * Needs a disposable Postgres with migrations 0001-0006 and a PostgREST binary:
 *
 *   TEST_DATABASE_URL=postgres://... POSTGREST_BIN=/path/to/postgrest npm run quota:http
 *
 * PostgREST serves from `/`; Supabase clients prefix `/rest/v1` (Kong normally
 * strips it), so this starts a small same-process proxy. No Supabase Cloud
 * credentials or project are used; this proves the adapter, not the live RLS.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { Client } from "pg";
import { SupabaseStore } from "../src/lib/store/supabase";
import type { Store } from "../src/lib/store/types";
import { executeTool, type ExecutionResult } from "../src/lib/tools/execute";
import type { UsageRecord } from "../src/lib/types";
import { UsageLimitError } from "../src/lib/usage";

const dbUrl = process.env.TEST_DATABASE_URL;
const postgrestBin = process.env.POSTGREST_BIN;
if (!dbUrl || !postgrestBin) {
  console.error("quota:http requires TEST_DATABASE_URL and POSTGREST_BIN.");
  process.exit(2);
}

const REST_PORT = Number(process.env.POSTGREST_PORT ?? 3102);
const PROXY_PORT = REST_PORT + 1;
const JWT_SECRET = process.env.POSTGREST_JWT_SECRET ?? "taste-quota-http-test-secret-0123456789";
const PERIOD = new Date().toISOString().slice(0, 7);
const runId = randomUUID();
const userId = randomUUID();
const email = `quota-http-${userId}@example.test`;
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const warn = (message: string, error: unknown) => console.warn(`[quota:http] ${message}`, error);

function base64url(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

const unsigned = `${base64url({ alg: "HS256", typ: "JWT" })}.${base64url({
  role: "service_role",
  exp: Math.floor(Date.now() / 1000) + 3600,
})}`;
const jwt = `${unsigned}.${createHmac("sha256", JWT_SECRET).update(unsigned).digest("base64url")}`;

function withCacheBarrier(target: Store): Store {
  let misses = 0;
  let open: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    open = resolve;
  });
  return new Proxy(target, {
    get(source, prop) {
      if (prop === "cacheGet") {
        return async (key: string) => {
          misses += 1;
          if (misses === 2) open();
          await gate;
          return source.cacheGet(key);
        };
      }
      const value = Reflect.get(source, prop) as unknown;
      return typeof value === "function" ? value.bind(source) : value;
    },
  });
}

void (async () => {
const admin = new Client({ connectionString: dbUrl });
await admin.connect();

let rest: ReturnType<typeof spawn> | undefined;
let restError: Error | undefined;
let restLogs = "";
let proxy: ReturnType<typeof createServer> | undefined;

const seed = async (n: number) => {
  await admin.query("delete from public.usage_logs where user_id = $1", [userId]);
  await admin.query(
    `insert into public.usage_logs (user_id, tool, period_month, billable, completed_at)
     select $1, 'pick_fonts', $2, true, now() from generate_series(1, $3)`,
    [userId, PERIOD, n],
  );
};

const usage = (): Omit<UsageRecord, "id" | "completed_at"> => ({
  user_id: userId,
  api_key_id: null,
  tool: "pick_fonts",
  tokens_in: 0,
  tokens_out: 0,
  latency_ms: 0,
  cached: false,
  billable: true,
  period_month: PERIOD,
  created_at: new Date().toISOString(),
});

try {
  const functionCheck = await admin.query("select 1 from pg_proc where proname = 'reserve_usage'");
  assert.equal(functionCheck.rowCount, 1, "reserve_usage is missing; apply migrations 0001-0007 first");

  // A Supabase project supplies these roles and grants; a bare test database does not.
  for (const role of ["anon", "authenticated"]) {
    if ((await admin.query("select 1 from pg_roles where rolname = $1", [role])).rowCount === 0) {
      await admin.query(`create role ${role} nologin`);
    }
  }
  if ((await admin.query("select 1 from pg_roles where rolname = 'service_role'")).rowCount === 0) {
    await admin.query("create role service_role nologin bypassrls");
  }
  await admin.query("alter role service_role bypassrls");
  await admin.query("grant usage on schema public to anon, authenticated");
  await admin.query("grant all on all tables in schema public to service_role");
  await admin.query("grant all on all sequences in schema public to service_role");
  await admin.query("grant execute on all functions in schema public to service_role");
  await admin.query("create schema if not exists auth");
  await admin.query(`
    create or replace function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$`);

  rest = spawn(postgrestBin, [], {
    env: {
      ...process.env,
      PGRST_DB_URI: dbUrl,
      PGRST_DB_SCHEMAS: "public",
      PGRST_DB_ANON_ROLE: "anon",
      PGRST_JWT_SECRET: JWT_SECRET,
      PGRST_SERVER_HOST: "127.0.0.1",
      PGRST_SERVER_PORT: String(REST_PORT),
      PGRST_LOG_LEVEL: "error",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  rest.on("error", (error) => {
    restError = error;
  });
  rest.stderr?.on("data", (chunk: Buffer) => {
    restLogs = (restLogs + chunk.toString()).slice(-4000);
  });

  let lastProbe = "not started";
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (restError) throw restError;
    if (rest.exitCode !== null) throw new Error(`PostgREST exited ${rest.exitCode}: ${restLogs}`);
    try {
      const response = await fetch(`http://127.0.0.1:${REST_PORT}/`);
      if (response.ok) break;
      lastProbe = `HTTP ${response.status}`;
    } catch (error) {
      lastProbe = error instanceof Error ? error.message : String(error);
    }
    await delay(100);
    if (attempt === 99) throw new Error(`PostgREST did not become ready (${lastProbe}): ${restLogs}`);
  }

  proxy = createServer(async (request, response) => {
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const path = (request.url ?? "/").replace(/^\/rest\/v1/, "") || "/";
      const headers: Record<string, string> = {};
      for (const [name, value] of Object.entries(request.headers)) {
        if (typeof value === "string") headers[name] = value;
        else if (Array.isArray(value)) headers[name] = value.join(", ");
      }
      const upstream = await fetch(`http://127.0.0.1:${REST_PORT}${path}`, {
        method: request.method,
        headers,
        body:
          request.method === "GET" || request.method === "HEAD"
            ? undefined
            : new Uint8Array(Buffer.concat(chunks)),
      });
      response.writeHead(upstream.status, Object.fromEntries(upstream.headers));
      response.end(Buffer.from(await upstream.arrayBuffer()));
    } catch (error) {
      response.writeHead(502, { "content-type": "text/plain" });
      response.end(String(error));
    }
  });
  await new Promise<void>((resolve) => proxy?.listen(PROXY_PORT, "127.0.0.1", resolve));

  const store = new SupabaseStore(`http://127.0.0.1:${PROXY_PORT}`, jwt);
  const user = await store.upsertUser({ email, id: userId });
  assert.equal(user.id, userId);
  const inputFor = (label: string) => ({ vibe: `${label} ${runId}`, count: 1 });
  const call = (input: unknown, target: Store = store) =>
    executeTool({
      tool: "pick_fonts",
      input,
      store: target,
      userId,
      apiKeyId: null,
      plan: "free",
      appUrl: "https://taste.dev",
    });

  await seed(49);
  const identical = inputFor("identical HTTP cache race");
  const barrier49 = withCacheBarrier(store);
  const settled = await Promise.allSettled([call(identical, barrier49), call(identical, barrier49)]);
  const fulfilled = settled.filter(
    (result): result is PromiseFulfilledResult<ExecutionResult> => result.status === "fulfilled",
  );
  const rejected = settled.filter((result): result is PromiseRejectedResult => result.status === "rejected");
  assert.equal(fulfilled.length, 1, "49/50 must have exactly one winner");
  assert.equal(rejected.length, 1, "49/50 must have exactly one loser");
  assert(rejected[0].reason instanceof UsageLimitError, "49/50 loser must be usage_limit_exceeded");
  assert.equal(await store.countBillableUsage(userId, PERIOD), 50);
  console.log("HTTP 49/50 identical-cache race: PASS");

  await seed(48);
  const barrier48 = withCacheBarrier(store);
  const both = await Promise.all([
    call(inputFor("quiet editorial"), barrier48),
    call(inputFor("bright technical"), barrier48),
  ]);
  assert.deepEqual(
    both.map((result) => result.quota.used).sort(),
    [49, 50],
    "48/50 must allow both calls",
  );
  assert.equal(await store.countBillableUsage(userId, PERIOD), 50);
  console.log("HTTP 48/50 race: PASS");

  await seed(49);
  await assert.rejects(
    executeTool({
      tool: "audit_page",
      input: { url: "http://127.0.0.1:9/" },
      store,
      userId,
      apiKeyId: null,
      plan: "free",
      appUrl: "https://taste.dev",
    }),
    (error: unknown) => error instanceof Error && "status" in error && error.status === 400,
  );
  assert.equal(await store.countBillableUsage(userId, PERIOD), 49, "failed handler must release its unit");
  const afterFailure = await call(inputFor("after failure"));
  assert.equal(afterFailure.quota.used, 50);
  assert.equal(await store.countBillableUsage(userId, PERIOD), 50);
  console.log("HTTP failed-handler release: PASS");

  await seed(49);
  const reservation = await store.reserveUsage(usage(), 50);
  assert.equal(reservation.allowed, true);
  const reservationId = reservation.id;
  assert.ok(reservationId);
  await store.releaseUsage(reservationId);
  await store.releaseUsage(reservationId);
  assert.equal(await store.countBillableUsage(userId, PERIOD), 49, "double release must restore one unit");
  const replacement = await store.reserveUsage(usage(), 50);
  assert.equal(replacement.allowed, true);
  assert.equal(replacement.used, 50);
  assert.equal(await store.countBillableUsage(userId, PERIOD), 50);
  console.log("HTTP idempotent release: PASS");

  await seed(0);
  const hold = await store.reserveUsage(usage(), 50);
  assert.equal(hold.allowed, true);
  assert.ok(hold.id);
  assert.equal(await store.countBillableUsage(userId, PERIOD), 1);
  assert.equal(
    (await store.recentUsage(userId, 10)).length,
    0,
    "a quota hold must not appear as a completed call",
  );
  assert.equal((await store.usageSummary(userId, PERIOD)).total, 0, "a hold must not be in the call summary");
  await store.completeUsage({ id: hold.id, ...usage() }, { tokensIn: 0, tokensOut: 0, latencyMs: 9 });
  const completed = await store.recentUsage(userId, 10);
  assert.equal(completed.length, 1);
  assert.ok(completed[0].completed_at, "completeUsage must stamp completed_at");
  assert.equal((await store.usageSummary(userId, PERIOD)).total, 1);
  assert.equal((await store.usageByDay(userId, 14)).at(-1)?.calls, 1);
  await admin.query("delete from public.usage_logs where user_id = $1", [userId]);
  console.log("HTTP completed-call marker: PASS");

  console.log("SUPABASE STORE HTTP: PASS");
} finally {
  await admin
    .query("delete from public.users where id = $1", [userId])
    .catch((error) => warn("test-user cleanup failed", error));
  await admin.end().catch((error) => warn("admin session close failed", error));
  if (proxy) {
    await new Promise<void>((resolve) =>
      proxy?.close((error) => {
        if (error) warn("proxy close failed", error);
        resolve();
      }),
    );
  }
  if (rest && rest.exitCode === null) {
    rest.kill("SIGTERM");
    await delay(300);
    if (rest.exitCode === null) rest.kill("SIGKILL");
  }
}
})().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
