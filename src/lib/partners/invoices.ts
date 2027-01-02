import { z } from "zod";
import type { SqlExecutor } from "../store/postgres";
import { digest } from "./store";
import type { Program } from "./config";

// One subscription month per settled invoice. The existing upgrade flow can
// include both credit and debit prorations alongside the next renewal.
export const version = "2025-02-24.acacia";
export const events: readonly string[] = [
  "invoice.paid",
  "charge.refunded",
  "charge.dispute.created",
  "charge.dispute.closed",
];
const instant = z.number().int().positive().max(4102444800);
const cents = z.number().int().min(0).max(100000000);
const charge = z.string().regex(/^ch_[a-zA-Z0-9]+$/);
const invoice = z.object({
  id: z.string().regex(/^in_[a-zA-Z0-9]+$/),
  charge,
  currency: z.literal("usd"),
  customer: z.string().regex(/^cus_[a-zA-Z0-9]+$/),
  subscription: z.string().regex(/^sub_[a-zA-Z0-9]+$/),
  status: z.literal("paid"),
  paid: z.literal(true),
  paid_out_of_band: z.literal(false),
  billing_reason: z.enum(["subscription_create", "subscription_cycle"]),
  collection_method: z.literal("charge_automatically"),
  amount_paid: cents,
  total: cents,
  starting_balance: z.literal(0),
  ending_balance: z.literal(0),
  total_excluding_tax: cents,
  status_transitions: z.object({ paid_at: instant }),
  lines: z.object({
    has_more: z.literal(false),
    data: z
      .array(
        z.object({
          type: z.enum(["subscription", "invoiceitem"]),
          subscription: z.string(),
          period: z.object({ start: instant, end: instant }),
          proration: z.boolean(),
          price: z.object({
            id: z.string(),
            recurring: z.object({ interval: z.literal("month"), interval_count: z.literal(1) }),
          }),
        }),
      )
      .min(1)
      .max(10),
  }),
});

export async function captureInvoice(
  sql: SqlExecutor,
  policy: Program,
  event: {
    api_version?: string | null;
    type: string;
    livemode: boolean;
    data: { object: unknown };
  },
) {
  if (event.livemode !== (policy.mode !== "fixture") || !events.includes(event.type)) return;
  if (event.api_version !== version) throw new Error("Unexpected partner event version");
  const raw = event.data.object;
  if (event.type === "invoice.paid") {
    // Do not collect other customers' invoices. Fail closed on unrecognized
    // subscription charges for an attributed buyer so delivery can be retried.
    const envelope = z
      .object({ customer: z.string(), amount_paid: cents, billing_reason: z.string().nullable() })
      .safeParse(raw);
    if (
      !envelope.success ||
      !envelope.data.amount_paid ||
      !envelope.data.billing_reason?.startsWith("subscription")
    )
      return;
    const matched = await sql.query(
      "select 1 from users u join partner_visits v on v.buyer_id=u.id where u.stripe_customer_id=$1 and u.deleted_at is null",
      [envelope.data.customer],
    );
    if (!matched.rows.length) return;
    const result = invoice.safeParse(raw);
    if (!result.success) throw new Error("Reconcile unsupported partner invoice");
    const i = result.data;
    const recurring = i.lines.data.filter((l) => !l.proration);
    const month = recurring[0];
    if (
      recurring.length !== 1 ||
      month.type !== "subscription" ||
      month.period.end <= month.period.start ||
      i.lines.data.some(
        (l) => l.subscription !== i.subscription || ![policy.pro, policy.builder].includes(l.price.id),
      ) ||
      i.amount_paid !== i.total ||
      i.total_excluding_tax <= 0 ||
      i.total_excluding_tax > i.amount_paid
    )
      throw new Error("Reconcile ambiguous partner payment");
    await sql.query(
      `insert into partner_sales(invoice_hash,charge_hash,visit_id,paid_at,net_cents,period_start,gross_cents)
      select $1,$2,v.id,to_timestamp($3),$4,to_timestamp($6),$7 from users u
      join partner_visits v on v.buyer_id=u.id
      join creator_partners p on p.id=v.partner_id and p.owner_id<>u.id
      where u.deleted_at is null and u.stripe_customer_id=$5
      and date_trunc('second',v.joined_at) <= to_timestamp($3) and to_timestamp($3) <= now()
      on conflict do nothing`,
      [
        digest(i.id),
        digest(i.charge),
        i.status_transitions.paid_at,
        i.total_excluding_tax,
        i.customer,
        month.period.start,
        i.amount_paid,
      ],
    );
    return;
  }
  // Cumulative refund snapshots cannot decrease. A terminal dispute wins
  // over a late open event. Hold the entire invoice while a dispute is open.
  // Only a digest can be matched before a dispute's invoice arrives.
  // Bound unmatched delivery data. Never persist raw Stripe objects.
  await sql.query(`delete from partner_adjustments a where updated_at<now()-interval '30 days'
    and not exists(select 1 from partner_sales s where s.charge_hash=a.charge_hash)`);
  if (event.type === "charge.refunded") {
    const r = z
      .object({
        id: charge,
        customer: z.string().nullable().optional(),
        amount_refunded: cents,
        currency: z.literal("usd"),
      })
      .safeParse(raw);
    if (!r.success || !r.data.amount_refunded) return;
    if (
      r.data.customer &&
      !(
        await sql.query(
          `select 1 from partner_sales where charge_hash=$1
      union all select 1 from users u join partner_visits v on v.buyer_id=u.id where u.stripe_customer_id=$2 limit 1`,
          [digest(r.data.id), r.data.customer],
        )
      ).rows.length
    )
      return;
    await sql.query(
      `insert into partner_adjustments(charge_hash,refunded) values ($1,$2)
      on conflict(charge_hash) do update set refunded=greatest(partner_adjustments.refunded,excluded.refunded),
      updated_at=now()`,
      [digest(r.data.id), r.data.amount_refunded],
    );
  }
  if (event.type === "charge.dispute.created" || event.type === "charge.dispute.closed") {
    const d = z
      .object({ charge, amount: cents.optional(), currency: z.literal("usd"), status: z.string() })
      .safeParse(raw);
    if (!d.success) return;
    const state =
      event.type === "charge.dispute.created"
        ? "open"
        : d.data.status === "won"
          ? "won"
          : d.data.status === "lost"
            ? "lost"
            : "open";
    await sql.query(
      `insert into partner_adjustments(charge_hash,dispute,disputed_cents) values ($1,$2,$3)
      on conflict(charge_hash) do update set dispute=excluded.dispute,disputed_cents=excluded.disputed_cents,updated_at=now()
      where partner_adjustments.dispute is null or partner_adjustments.dispute='open'`,
      [digest(d.data.charge), state, d.data.amount ?? null],
    );
  }
}
