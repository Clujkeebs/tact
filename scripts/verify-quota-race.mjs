#!/usr/bin/env node
/**
 * Opt-in real-PostgreSQL proof of the monthly quota race.
 *
 * CI has no PostgreSQL server, so this is not part of `npm test`. Point it at a
 * disposable database with migrations 0001-0006 applied:
 *
 *   TEST_DATABASE_URL=postgres://... npm run quota:race
 *
 * It creates one throwaway user and removes it (cascading usage rows) at the end.
 * Two independent sessions are used: the first holds the transaction open so the
 * second must block on reserve_usage's advisory lock.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";

const url = process.env.TEST_DATABASE_URL;
if (!url) {
  console.error("quota:race requires TEST_DATABASE_URL (a disposable, migrated database).");
  process.exit(2);
}

const PERIOD = new Date().toISOString().slice(0, 7);
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const warn = (message, error) => console.warn(`[quota:race] ${message}`, error);
const userId = randomUUID();
const email = `quota-race-${userId}@example.test`;

const connect = async () => {
  const client = new Client({ connectionString: url });
  client.on("error", (error) => warn("client error", error));
  await client.connect();
  return client;
};

const setup = await connect();
const count = async () =>
  Number(
    (
      await setup.query(
        "select count(*)::int as n from public.usage_logs where user_id = $1 and period_month = $2 and billable",
        [userId, PERIOD],
      )
    ).rows[0].n,
  );

const seed = async (n) => {
  await setup.query("delete from public.usage_logs where user_id = $1", [userId]);
  await setup.query(
    `insert into public.usage_logs (user_id, tool, period_month, billable)
     select $1, 'pick_fonts', $2, true from generate_series(1, $3)`,
    [userId, PERIOD, n],
  );
};

const reserve = (client, tool = "pick_fonts") =>
  client.query("select id, allowed, used from public.reserve_usage($1, $2, 50, $3, null, now())", [
    userId,
    PERIOD,
    tool,
  ]);

/** Wait until Postgres reports B waiting on the advisory lock, not a timer. */
async function waitForAdvisoryLock(pid) {
  assert.equal(typeof pid, "number", "second session must expose a backend pid");
  let last = "no pg_stat_activity row";
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const row = (
      await setup.query("select state, wait_event_type, wait_event from pg_stat_activity where pid = $1", [pid])
    ).rows[0];
    if (row) {
      last = `state=${row.state} wait=${row.wait_event_type}/${row.wait_event}`;
      if (row.wait_event_type === "Lock" && row.wait_event === "advisory") return;
    }
    await delay(20);
  }
  assert.fail(`second reservation never waited on the advisory lock (${last})`);
}

/** Hold A's reservation open; B must block until A commits. */
async function racingPair(before, toolA = "pick_fonts", toolB = "pick_colors") {
  await seed(before);
  const a = await connect();
  const b = await connect();
  try {
    await a.query("begin");
    const first = (await reserve(a, toolA)).rows[0];
    await b.query("begin");
    let outcome;
    const pending = reserve(b, toolB).then(
      (result) => (outcome = { result }),
      (error) => (outcome = { error }),
    );
    await waitForAdvisoryLock(b.processID);
    await a.query("commit");
    await pending;
    if (outcome.error) throw outcome.error;
    await b.query("commit");
    return { first, second: outcome.result.rows[0], count: await count() };
  } finally {
    await a.end().catch((error) => warn("session A close failed", error));
    await b.end().catch((error) => warn("session B close failed", error));
  }
}

try {
  const fn = await setup.query("select 1 from pg_proc where proname = 'reserve_usage'");
  assert.equal(fn.rowCount, 1, "reserve_usage is missing; apply migrations 0001-0006 first");
  await setup.query("insert into public.users (id, email) values ($1, $2)", [userId, email]);

  let result = await racingPair(49);
  console.log("49/50 race:", result);
  assert.equal(result.first.allowed, true);
  assert.equal(result.second.allowed, false);
  assert.equal(result.first.used, 50);
  assert.equal(result.second.used, 50);
  assert.equal(result.count, 50);

  result = await racingPair(48);
  console.log("48/50 race:", result);
  assert.equal(result.first.allowed, true);
  assert.equal(result.second.allowed, true);
  assert.equal(result.count, 50);

  result = await racingPair(49, "pick_fonts", "pick_fonts");
  console.log("49/50 identical-tool race:", result);
  assert.equal(result.first.allowed, true);
  assert.equal(result.second.allowed, false);
  assert.equal(result.count, 50);

  // Releasing twice must not remove another row or restore more than one unit.
  const winner = result.first.id;
  await setup.query("delete from public.usage_logs where id = $1 and user_id = $2", [winner, userId]);
  await setup.query("delete from public.usage_logs where id = $1 and user_id = $2", [winner, userId]);
  assert.equal(await count(), 49, "double release must leave exactly one unit restored");

  const replacement = (await reserve(setup)).rows[0];
  assert.equal(replacement.allowed, true);
  assert.equal(replacement.used, 50);
  assert.equal(await count(), 50);

  console.log("POSTGRES QUOTA RACE: PASS");
} finally {
  await setup
    .query("delete from public.users where id = $1", [userId])
    .catch((error) => warn("test-user cleanup failed", error));
  await setup.end().catch((error) => warn("setup session close failed", error));
}
