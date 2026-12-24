import { createHash } from "node:crypto";
import { Client } from "pg";
import { z } from "zod";
import { databaseUrl } from "../env";
import type { SqlExecutor } from "../store/postgres";
import type { UserRecord } from "../types";
import { program, terms, reviewer, type Program } from "./config";

export const digest = (value: string) => createHash("sha256").update(value).digest("hex");

// Small operator pilot. Serialize the read/decide/write sequence across processes,
// including reversals and concurrent operator requests. Never transact on pooled query().
export async function partnerTx<T>(work: (sql: SqlExecutor) => Promise<T>) {
  if (!program()) throw new Error("Partner program unavailable");
  const client = new Client({ connectionString: databaseUrl()!, connectionTimeoutMillis: 3000 });
  await client.connect();
  try {
    await client.query("begin");
    await client.query("set local statement_timeout='4s'");
    await client.query("select pg_advisory_xact_lock(74180371)");
    const result = await work(client as unknown as SqlExecutor);
    await client.query("commit");
    return result;
  } catch {
    await client.query("rollback");
    throw new Error("Partner operation unavailable");
  } finally {
    await client.end();
  }
}

const id = z.string().uuid();
const change = { id, revision: z.number().int().nonnegative().max(2147483646) };
export const request = z.discriminatedUnion("action", [
  z.object({ action: z.literal("decline") }).strict(),
  z
    .object({
      action: z.literal("apply"),
      channel: z
        .string()
        .trim()
        .max(200)
        .regex(/^https:\/\/[\w.-]+\.[a-z]{2,}(?:\/[\w.@/-]*)?$/i)
        .url(),
      disclose: z.literal(true),
    })
    .strict(),
  z.object({ action: z.literal("visit"), code: id, consent: z.literal(true) }).strict(),
  z.object({ action: z.literal("review"), ...change, state: z.enum(["approved", "declined", "paused"]) }).strict(),
  z
    .object({
      action: z.literal("payout"),
      ...change,
      cents: z.number().int().positive().max(2147483647),
      receipt: z
        .string()
        .trim()
        .regex(/^[a-z0-9_-]{6,64}$/i),
      confirmed: z.literal(true),
    })
    .strict(),
]);

export type Summary = {
  id: string;
  channel: string;
  state: string;
  code: string;
  revision: number;
  clicks: number;
  signups: number;
  customers: number;
  accrued: number;
  held: number;
  unresolved: boolean;
  eligible: number;
  paid: number;
  deficit: number;
  this_month: boolean;
  history: { action: string; amount: number | null; recorded: string; revision: number }[];
};

// Always derive from the current invoice facts. A refund after payout creates
// a negative carry, never another transfer. Count paying customers once, even
// if several invoices qualify. Time bounds use UTC, independent of session TZ.
export async function summaries(
  sql: SqlExecutor,
  user: UserRecord,
  policy: Program,
  admin = false,
  page = 0,
  target?: string,
) {
  if (user.deleted_at || (admin && !reviewer(user, policy))) throw new Error("Forbidden");
  return (
    await sql.query<Summary>(
      `
    with selected as (
      select id,channel,state,code,revision from creator_partners
      where owner_id is not null and ($1::boolean or owner_id=$2)
      and ($3::uuid is null or id=$3)
      order by created_at desc,id limit 21 offset $4
    ), visits as (
      select v.* from partner_visits v join selected p on p.id=v.partner_id
    ), invoices as (
      select v.partner_id, v.id as visit, i.paid_at, v.hold_days,
        i.period_start, i.invoice_hash, v.months,
        case when a.dispute in ('open','lost') then 0 else
          greatest(0,i.net_cents::bigint - coalesce(a.refunded,0)::bigint) end as net,
        a.dispute='open' or (a.dispute='lost' and a.disputed_cents is distinct from i.gross_cents)
        or (i.gross_cents<>i.net_cents and coalesce(a.refunded,0) between 1 and i.gross_cents-1) as unresolved,
        v.rate_bps from visits v join partner_sales i on i.visit_id=v.id
        left join partner_adjustments a using(charge_hash)
    ), ranked as (
      select *, count(*) filter(where net>0) over (
        partition by visit order by period_start,invoice_hash rows unbounded preceding
      ) as paid_month from invoices
    ), earned as (
      select *, case when paid_month<=months then net*rate_bps/10000 else 0 end as fee from ranked
    ), totals as (
      select partner_id,count(distinct visit) filter(where net>0)::int customers,
        bool_or(unresolved) unresolved, sum(fee)::int accrued,
        coalesce(sum(fee) filter(where paid_at + hold_days * interval '24 hours' <= now()),0)::int matured
      from earned group by partner_id
    ), ledger as (
      select partner_id,coalesce(sum(amount),0)::int paid,
        bool_or(action='payout' and date_trunc('month',recorded_at at time zone 'UTC') =
          date_trunc('month',now() at time zone 'UTC')) this_month
      from partner_actions join selected on id=partner_id group by partner_id
    )
    select p.*, (select count(*)::int from visits where partner_id=p.id) clicks,
      (select count(joined_at)::int from visits where partner_id=p.id) signups,
      coalesce(t.customers,0) customers,coalesce(t.accrued,0) accrued,
      coalesce(t.accrued-t.matured,0) held,coalesce(l.paid,0) paid,
      coalesce(t.unresolved,false) unresolved,
      case when t.unresolved then 0 else greatest(0,coalesce(t.matured,0)-coalesce(l.paid,0)) end eligible,
      greatest(0,coalesce(l.paid,0)-coalesce(t.matured,0)) deficit,
      coalesce(l.this_month,false) this_month,
      coalesce((select json_agg(x) from (
        select action,amount,recorded_at as recorded,revision from partner_actions where partner_id=p.id
        order by revision desc limit 12) x),'[]') history
    from selected p left join totals t on p.id=t.partner_id left join ledger l on p.id=l.partner_id
    order by (select created_at from creator_partners where id=p.id) desc,p.id`,
      [admin, user.id, target ?? null, 20 * page],
    )
  ).rows;
}

// Call inside partnerTx. Creator identity and reviewer authority come only from the session.
export async function mutate(sql: SqlExecutor, user: UserRecord, policy: Program, body: z.infer<typeof request>) {
  if (policy.mode === "drain" || user.deleted_at || body.action === "visit" || body.action === "decline")
    return false;
  if (body.action === "apply") {
    if (reviewer(user, policy)) return false;
    return !!(
      await sql.query(
        `insert into creator_partners(owner_id,channel)
      select id,$2 from users where id=$1 and deleted_at is null on conflict do nothing returning id`,
        [user.id, body.channel],
      )
    ).rows.length;
  }
  if (!reviewer(user, policy)) return false;
  const [row] = await summaries(sql, user, policy, true, 0, body.id);
  if (!row || row.revision !== body.revision) return false;
  const pay = body.action === "payout";
  if (pay) {
    if (
      row.state !== "approved" ||
      row.unresolved ||
      row.this_month ||
      row.eligible !== body.cents ||
      row.eligible < terms.minimum
    )
      return false;
  } else if (
    !(
      (row.state === "pending" && body.state !== "paused") ||
      (row.state === "approved" && body.state === "paused") ||
      (row.state === "paused" && body.state === "approved")
    )
  )
    return false;
  const action = pay ? "payout" : body.state;
  const result = await sql.query(
    `with changed as (
    update creator_partners set revision=revision+1,state=case when $3='payout' then state else $3 end
    where id=$1 and revision=$2 and owner_id<>$4 returning id,revision)
    insert into partner_actions(partner_id,revision,actor,action,amount,receipt_hash)
    select id,revision,$4,$3,$5,$6 from changed returning revision`,
    [
      row.id,
      row.revision,
      action,
      user.id,
      pay ? body.cents : null,
      pay ? digest(body.receipt.toLowerCase()) : null,
    ],
  );
  return !!result.rows.length;
}
