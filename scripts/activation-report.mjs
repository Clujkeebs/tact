#!/usr/bin/env node
/**
 * Activation: of the accounts created in each week, how many made a first call, and how fast.
 * This is the number that decides whether Tact sells: an account that never calls never pays.
 *
 *   DATABASE_URL=postgres://... node scripts/activation-report.mjs [--weeks 8] [--json]
 *
 * Read only. Prints counts and rates, never emails or ids. On Railway the database has no public
 * address, so run it inside the app: railway ssh --service tact -- node scripts/activation-report.mjs
 */
import pg from "pg";

const args = process.argv.slice(2);
const weeksArg = args.indexOf("--weeks");
const weeks = Math.min(52, Math.max(1, Number(weeksArg >= 0 ? args[weeksArg + 1] : 8) || 8));
const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url) {
  console.error("Set DATABASE_URL to the Tact Postgres database.");
  process.exit(2);
}

// Smoke, gate and e2e runs create accounts against production. They are not people, so they are left out.
const TEST_EMAIL = "(example\\.(com|org|net)|\\.test$|\\.invalid$|smoke|gate|e2e|probe|funnel)";

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  const { rows } = await client.query(
    `with first_call as (
       select user_id, min(created_at) as at, min(completed_at) filter (where tool = 'start') as started_at from usage_logs group by user_id
     )
     select to_char(date_trunc('week', u.created_at), 'YYYY-MM-DD') as week,
            count(*)::int as signups,
            count(f.at)::int as activated, count(f.started_at)::int as started,
            count(*) filter (where f.at <= u.created_at + interval '1 day')::int as within_day,
            percentile_cont(0.5) within group (order by extract(epoch from f.at - u.created_at) / 60)
              filter (where f.at is not null) as median_minutes
       from users u left join first_call f on f.user_id = u.id
      where u.created_at > now() - make_interval(weeks => $1)
        and u.email !~* $2
      group by 1 order by 1 desc`,
    [weeks, TEST_EMAIL],
  );
  const skipped = (
    await client.query(
      "select count(*)::int as n from users where created_at > now() - make_interval(weeks => $1) and email ~* $2",
      [weeks, TEST_EMAIL],
    )
  ).rows[0].n;
  const total = rows.reduce((t, r) => ({ signups: t.signups + r.signups, activated: t.activated + r.activated }), {
    signups: 0,
    activated: 0,
  });
  const rate = total.signups ? Math.round((100 * total.activated) / total.signups) : 0;
  if (args.includes("--json")) {
    console.log(JSON.stringify({ weeks, test_accounts_skipped: skipped, ...total, activation_rate_pct: rate, by_week: rows }));
  } else {
    console.log("week        signups  first call  within a day  median minutes to first call  completed start");
    for (const r of rows) {
      const median = r.median_minutes == null ? "-" : Math.round(r.median_minutes).toString();
      console.log(
        `${r.week}  ${String(r.signups).padStart(7)}  ${String(r.activated).padStart(10)}  ${String(r.within_day).padStart(12)}  ${median.padStart(28)}  ${String(r.started).padStart(15)}`,
      );
    }
    console.log(`\nLast ${weeks} weeks: ${total.activated} of ${total.signups} accounts made a first call (${rate}%). ${skipped} test accounts left out.`);
  }
} finally {
  await client.end();
}
