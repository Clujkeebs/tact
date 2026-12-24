import { expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { applyMigrations } from "../scripts/db-migrate.mjs";
import { PostgresStore, type SqlExecutor } from "../src/lib/store/postgres";
import { claim, consented, visit } from "../src/lib/partners/attribution";
import { program, settings } from "../src/lib/partners/config";
import { captureInvoice, version } from "../src/lib/partners/invoices";
import { mutate, request, summaries } from "../src/lib/partners/store";
import { POST } from "../src/app/api/partners/route";

it("has no implicit commercial terms or operational endpoint and rejects invented authority", async () => {
  vi.stubEnv("TACT_PARTNER_PREVIEW", "enabled");
  try {
    expect(program()).toBeNull();
    expect((await POST(new Request("https://example.test/api/partners", { method: "POST" }))).status).toBe(404);
    expect(settings.safeParse({}).success).toBe(false);
    const apply = { action: "apply", channel: "https://example.test/channel", disclose: true };
    expect(request.safeParse(apply).success).toBe(true);
    for (const change of [
      { owner: "someone" },
      { disclose: false },
      { channel: "javascript:alert(1)" },
      { channel: "https://example.test/?key=1" },
    ])
      expect(request.safeParse({ ...apply, ...change }).success).toBe(false);
  } finally {
    vi.unstubAllEnvs();
  }
});

it("requires consent and defers to friend links and existing referral markers", () => {
  const yes = "tact_analytics_consent=granted";
  expect(consented(yes)).toBe(true);
  for (const cookie of [null, "tact_analytics_consent=denied", yes + "; tact_ref=used", "tact_ref=abc; " + yes])
    expect(consented(cookie)).toBe(false);
});

it("isolates creators, credits a new account once, reconciles invoice replays, holds and post-payment reversals", async () => {
  const db = new PGlite();
  vi.stubEnv("ADMIN_EMAILS", "operator@example.test");
  try {
    await applyMigrations(db);
    expect((await applyMigrations(db)).applied).toEqual([]);
    const sql = db as unknown as SqlExecutor;
    const store = new PostgresStore(sql);
    const operator = await store.upsertUser({ email: "operator@example.test" });
    const creator = await store.upsertUser({ email: "creator@example.test" });
    const policy = {
      reviewer: operator.id,
      mode: "fixture" as const,
      pro: "price_demo",
      builder: "price_builder",
    };
    const read = async () => (await summaries(sql, creator, policy))[0];
    const apply = { action: "apply", channel: "https://example.test/channel", disclose: true } as const;
    expect(await mutate(sql, creator, policy, apply)).toBe(true);
    expect(await mutate(sql, creator, policy, apply)).toBe(false);
    const { code, id } = await read();
    const approve = { action: "review", id, revision: 0, state: "approved" } as const;
    expect(await visit(sql, code)).toBeUndefined();
    await expect(summaries(sql, creator, policy, true)).rejects.toThrow();
    expect(await mutate(sql, creator, policy, approve)).toBe(false);
    expect(await mutate(sql, operator, policy, approve)).toBe(true);
    expect(await mutate(sql, operator, policy, approve)).toBe(false);
    const ticket = (await visit(sql, code))!;
    const expired = (await visit(sql, code))!;
    await sql.query("update partner_visits set expires_at=now() where id=$1", [expired]);
    const buyer = await store.upsertUser({ email: "buyer@example.test" });
    expect(await summaries(sql, buyer, policy)).toEqual([]);
    expect(await claim(sql, policy, ticket, creator.id)).toBe(false);
    expect(await claim(sql, policy, expired, buyer.id)).toBe(false);
    expect(await claim(sql, policy, ticket, buyer.id)).toBe(true);
    expect(await claim(sql, policy, ticket, buyer.id)).toBe(false);
    await store.setStripeCustomer(buyer.id, "cus_fixture");
    await sql.query("update partner_visits set joined_at=now()-interval '900 days' where buyer_id=$1", [buyer.id]);
    const now = Math.floor(Date.now() / 1000) - 1;
    const day = 86400;
    function paid(n: number, amount: number, ago: number, plan = policy.pro) {
      const start = now - ago * day;
      return {
        id: "in_" + n,
        charge: "ch_" + n,
        customer: "cus_fixture",
        subscription: "sub_a",
        currency: "usd",
        status: "paid",
        paid: true,
        paid_out_of_band: false,
        billing_reason: n === 1 ? "subscription_create" : "subscription_cycle",
        collection_method: "charge_automatically",
        amount_paid: amount,
        total: amount,
        total_excluding_tax: amount,
        starting_balance: 0,
        ending_balance: 0,
        status_transitions: { paid_at: start },
        lines: {
          has_more: false,
          data: [
            {
              type: "subscription",
              proration: false,
              subscription: "sub_a",
              period: { start, end: start + 30 * day },
              price: { id: plan, recurring: { interval: "month", interval_count: 1 } },
            },
          ],
        },
      };
    }
    const event = (type: string, object: unknown, livemode = false, api_version = version) =>
      captureInvoice(sql, policy, { type, api_version, livemode, data: { object } });
    const pay = (object: unknown) => event("invoice.paid", object);
    const invoice = paid(1, 700, 750);
    await event("invoice.paid", invoice, true);
    await expect(event("invoice.paid", invoice, false, "other")).rejects.toThrow();
    await pay({ ...invoice, customer: "cus_other" });
    await pay(paid(0, 0, 800));
    await event("invoice.payment_failed", invoice);
    const line = invoice.lines.data[0];
    for (const patch of [
      { currency: "cad" },
      { starting_balance: 100 },
      { amount_paid: 600 },
      { lines: { has_more: true } },
      { paid_out_of_band: true },
      {
        lines: {
          has_more: false,
          data: [{ ...line, price: { ...line.price, recurring: { interval: "year", interval_count: 1 } } }],
        },
      },
      { lines: { has_more: false, data: [{ ...line, subscription: "sub_other" }] } },
      { lines: { has_more: false, data: [{ ...line, price: { ...line.price, id: "price_unknown" } }] } },
      { lines: { has_more: false, data: [{ ...line, proration: true }] } },
    ]) {
      await expect(pay({ ...invoice, ...patch })).rejects.toThrow();
    }
    expect(await read()).toMatchObject({ signups: 1, customers: 0, accrued: 0 });
    const refund = (n: number, amount_refunded: number) =>
      event("charge.refunded", { id: "ch_" + n, currency: "usd", amount_refunded });
    await refund(1, 100);
    await refund(1, 50);
    for (const patch of [{}, {}, { charge: "ch_new" }, { id: "in_new" }]) await pay({ ...invoice, ...patch });
    // A discounted amount enters once. The net excludes tax. Both approved
    // upgrade proration lines accompany the regular Builder renewal.
    const renewal = paid(2, 2090, 30, policy.builder);
    renewal.total_excluding_tax = 1900;
    renewal.lines.data.push(
      { ...line, type: "invoiceitem", proration: true },
      { ...renewal.lines.data[0], type: "invoiceitem", proration: true },
    );
    const payout = {
      action: "payout",
      id,
      revision: 1,
      cents: 1000,
      receipt: "synthetic1",
      confirmed: true,
    } as const;
    expect(await mutate(sql, operator, policy, { ...payout, cents: 240 })).toBe(false);
    await pay(renewal);
    await pay(paid(3, 350, 1));
    expect(await read()).toMatchObject({ customers: 1, accrued: 1140, eligible: 1000, held: 140 });
    expect(await mutate(sql, operator, policy, { ...payout, cents: 1140 })).toBe(false);
    expect(await mutate(sql, operator, { ...policy, mode: "drain" }, payout)).toBe(false);
    expect(await mutate(sql, operator, policy, payout)).toBe(true);
    expect(await mutate(sql, operator, policy, payout)).toBe(false);
    const dispute = (n: number, phase: string, status: string) =>
      event("charge.dispute." + phase, {
        charge: "ch_" + n,
        currency: "usd",
        amount: n === 3 ? 350 : 700,
        status,
      });
    await dispute(1, "created", "needs_response");
    expect(await read()).toMatchObject({
      deficit: 240,
      paid: 1000,
      eligible: 0,
      this_month: true,
      unresolved: true,
    });
    await dispute(1, "closed", "won");
    await dispute(1, "created", "needs_response");
    expect((await read()).deficit).toBe(0);
    await dispute(3, "closed", "lost");
    await refund(2, 125);
    expect((await read()).unresolved).toBe(true);
    await refund(2, 2090);
    expect(await read()).toMatchObject({ accrued: 240, unresolved: false, deficit: 760 });
    // More than a year passes. Twelve positive billing periods count, even
    // delivered in reverse. A reversal lets the next paid period qualify.
    for (let n = 15; n >= 4; n--) await pay(paid(n, n === 15 ? 1900 : 700, (16 - n) * 32));
    expect((await read()).accrued).toBe(240 + 11 * 280);
    await refund(1, 700);
    expect((await read()).accrued).toBe(11 * 280 + 760);
    expect(await mutate(sql, operator, policy, { ...payout, revision: 2, cents: 2840, receipt: "second" })).toBe(
      false,
    );
    expect(await mutate(sql, operator, policy, { ...approve, revision: 2, state: "paused" })).toBe(true);
    expect(await visit(sql, code)).toBeUndefined();
    await sql.query("update users set deleted_at=now() where id=$1", [creator.id]);
    expect(await read()).toBeUndefined();
    expect((await sql.query("select channel,code,state from creator_partners")).rows).toEqual([
      { channel: "", code: null, state: "erased" },
    ]);
  } finally {
    vi.unstubAllEnvs();
    await db.close();
  }
}, 30000);

it("requires both live monthly prices and a complete version-matched destination", async () => {
  const { assessDelivery } = await import("../src/lib/partners/readiness");
  const first = {
    id: "price_pro",
    active: true,
    livemode: true,
    currency: "usd",
    recurring: { interval: "month", interval_count: 1, usage_type: "licensed" },
  };
  const second = { ...first, id: "price_builder" };
  const target = {
    url: "https://www.tactmcp.com/api/stripe/webhook",
    status: "enabled",
    livemode: true,
    api_version: version,
    enabled_events: [
      "checkout.session.completed",
      "customer.subscription.created",
      "customer.subscription.updated",
      "customer.subscription.deleted",
      "invoice.payment_failed",
    ],
  };
  expect(assessDelivery([first, second], [target], false).missing).toEqual([
    "invoice.paid",
    "charge.refunded",
    "charge.dispute.created",
    "charge.dispute.closed",
  ]);
  const all = { ...target, enabled_events: ["*"] };
  expect(assessDelivery([first, second], [all], false).ready).toBe(true);
  for (const patch of [
    { status: "disabled" },
    { livemode: false },
    { api_version: null },
    { url: "https://example.test" },
  ]) {
    expect(assessDelivery([first, second], [{ ...all, ...patch }], false).ready).toBe(false);
  }
  expect(assessDelivery([first, second], [all], true).ready).toBe(false);
  for (const patch of [
    { id: first.id },
    { active: false },
    { currency: "eur" },
    { recurring: null },
    { recurring: { ...first.recurring, interval: "year" } },
  ]) {
    expect(assessDelivery([first, { ...second, ...patch }], [all], false).ready).toBe(false);
  }
});
