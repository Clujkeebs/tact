import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type Stripe from "stripe";
import { afterAll, describe, expect, it } from "vitest";
import {
  CHECKOUT_LOCK_TTL_SECONDS,
  runCheckoutFlow,
  type BillingStripe,
} from "../src/lib/billing/checkout-flow";
import { handleStripeEvent } from "../src/lib/billing/webhook";
import { LocalStore } from "../src/lib/store/local";
import type { Plan, SubscriptionStatus } from "../src/lib/types";

const dirs: string[] = [];

interface FakeSub {
  id: string;
  customer: string;
  status: SubscriptionStatus;
  metadata: Record<string, string>;
  items: { data: Array<{ id: string; price: { id: string }; current_period_end: number }> };
  latest_invoice: {
    status: string;
    hosted_invoice_url?: string | null;
    payment_intent?: { status: string } | null;
  } | null;
}

interface FakeSession {
  id: string;
  customer: string;
  status: "open" | "complete" | "expired";
  metadata: Record<string, string>;
  url: string;
}

class FakeStripe {
  subs: FakeSub[] = [];
  sessions: FakeSession[] = [];
  canceled: string[] = [];
  expired: string[] = [];
  createdSessions = 0;
  private idempotency = new Map<string, FakeSession>();
  private retrieveCounts = new Map<string, number>();
  /** Simulate a payment landing between inspection and cancellation. */
  flipPaidOnSecondRetrieve: string | null = null;
  /** Force pagination in list calls. */
  pageSize = 100;
  /** Total subscription list calls, and a hook to inject a state change mid-flow. */
  listCount = 0;
  onSubscriptionList?: (count: number) => void;

  subscriptions = {
    retrieve: async (id: string) => {
      const sub = this.get(id);
      const count = (this.retrieveCounts.get(id) ?? 0) + 1;
      this.retrieveCounts.set(id, count);
      if (this.flipPaidOnSecondRetrieve === id && count >= 2 && sub.latest_invoice) {
        sub.latest_invoice.status = "paid";
      }
      return sub as never;
    },
    update: async (id: string, params: { items?: Array<{ price?: string }> }) => {
      const sub = this.get(id);
      const price = params.items?.[0]?.price;
      if (price) sub.items.data[0].price.id = price;
      return sub as never;
    },
    cancel: async (id: string) => {
      const sub = this.get(id);
      sub.status = "canceled";
      this.canceled.push(id);
      return sub as never;
    },
    list: async (params: { customer: string; status?: string; starting_after?: string }) => {
      this.listCount += 1;
      this.onSubscriptionList?.(this.listCount);
      const all = this.subs.filter(
        (sub) => sub.customer === params.customer && (params.status === "all" || sub.status === params.status),
      );
      const start = params.starting_after
        ? all.findIndex((sub) => sub.id === params.starting_after) + 1
        : 0;
      const data = all.slice(start, start + this.pageSize);
      return { data, has_more: start + this.pageSize < all.length } as never;
    },
  };

  customers = {
    create: async () => ({ id: "cus_new" }) as never,
  };

  checkout = {
    sessions: {
      create: async (params: { customer: string; metadata?: Record<string, string> }, options?: { idempotencyKey?: string }) => {
        const key = options?.idempotencyKey;
        if (key && this.idempotency.has(key)) {
          const prior = this.idempotency.get(key)!;
          // Stripe rejects a key that comes back with different parameters.
          if (prior.metadata.plan && params.metadata?.plan && prior.metadata.plan !== params.metadata.plan) throw new Error("Keys for idempotent requests can only be used with the same parameters");
          return prior as never;
        }
        this.createdSessions += 1;
        const session: FakeSession = {
          id: `cs_${this.createdSessions}`,
          customer: params.customer,
          status: "open",
          metadata: params.metadata ?? {},
          url: `https://checkout.test/${this.createdSessions}`,
        };
        this.sessions.push(session);
        if (key) this.idempotency.set(key, session);
        return session as never;
      },
      list: async (params: { customer: string; status?: string }) =>
        ({
          data: this.sessions.filter(
            (session) => session.customer === params.customer && session.status === "open",
          ),
          has_more: false,
        }) as never,
      expire: async (id: string) => {
        const session = this.sessions.find((item) => item.id === id)!;
        session.status = "expired";
        this.expired.push(id);
        return session as never;
      },
    },
  };

  billingPortal = {
    sessions: {
      create: async () => ({ url: "https://portal.test" }) as never,
    },
  };

  seedIdempotent(key: string, status: "complete" | "expired", plan: Plan = "builder") {
    this.idempotency.set(key, {
      id: `cs_seed_${status}`,
      customer: "cus_1",
      status,
      metadata: { plan },
      url: `https://checkout.test/seed-${status}`,
    });
  }

  addSub(input: {
    id: string;
    customer?: string;
    status: SubscriptionStatus;
    plan?: Plan;
    invoice?: FakeSub["latest_invoice"];
  }) {
    this.subs.push({
      id: input.id,
      customer: input.customer ?? "cus_1",
      status: input.status,
      metadata: {},
      items: { data: [{ id: `si_${input.id}`, price: { id: input.plan === "builder" ? "price_builder" : "price_pro" }, current_period_end: 1_893_456_000 }] },
      latest_invoice: input.invoice ?? null,
    });
  }

  private get(id: string): FakeSub {
    const sub = this.subs.find((item) => item.id === id);
    if (!sub) throw new Error(`no such subscription: ${id}`);
    return sub;
  }
}

async function setup() {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-checkout-"));
  dirs.push(dir);
  const store = new LocalStore(dir);
  let user = await store.upsertUser({ email: `checkout-${Date.now()}-${Math.random()}@example.com` });
  const fake = new FakeStripe();
  return {
    store,
    fake,
    stripe: fake as unknown as BillingStripe,
    user,
    async withCustomer(customerId = "cus_1") {
      await store.setStripeCustomer(user.id, customerId);
      user = (await store.getUserById(user.id))!;
      return user;
    },
    async addSub(input: {
      id: string;
      status: SubscriptionStatus;
      plan?: Plan;
      invoice?: FakeSub["latest_invoice"];
    }) {
      await store.upsertSubscription({
        user_id: user.id,
        plan: input.plan ?? "pro",
        status: input.status,
        stripe_customer_id: "cus_1",
        stripe_subscription_id: input.id,
        current_period_end: null,
        updated_at: new Date().toISOString(),
      });
      fake.addSub(input);
    },
  };
}

function deps(
  ctx: Awaited<ReturnType<typeof setup>>,
  user: Awaited<ReturnType<typeof setup>>["user"],
  plan: Plan = "builder",
) {
  return {
    store: ctx.store,
    stripe: ctx.stripe,
    user,
    plan,
    priceId: plan === "builder" ? "price_builder" : "price_pro",
    baseUrl: "https://tact.test",
    now: new Date("2026-12-02T00:00:00Z"),
  };
}

afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("checkout flow", () => {
  it("locks for longer than the worst-case Stripe flow", () => {
    expect(CHECKOUT_LOCK_TTL_SECONDS).toBeGreaterThanOrEqual(300);
  });

  it("expires open checkout sessions before a direct upgrade", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();
    await ctx.addSub({ id: "sub_live", status: "active", plan: "pro" });
    ctx.fake.sessions.push({
      id: "cs_old_builder",
      customer: "cus_1",
      status: "open",
      metadata: { plan: "builder" },
      url: "https://checkout.test/old-builder",
    });

    const result = await runCheckoutFlow(deps(ctx, user, "builder"));

    expect(result.mode).toBe("upgraded");
    expect(ctx.fake.expired).toEqual(["cs_old_builder"]);
    expect(ctx.fake.sessions.filter((session) => session.status === "open")).toHaveLength(0);
    expect((await ctx.store.getSubscription(user.id))?.plan).toBe("builder");
  });

  it("never cancels an open invoice without a payment_intent field", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();
    await ctx.addSub({
      id: "sub_open_no_pi",
      status: "incomplete",
      invoice: { status: "open" },
    });

    const result = await runCheckoutFlow(deps(ctx, user));

    expect(result.mode).toBe("portal");
    expect(ctx.fake.canceled).toEqual([]);
    expect(ctx.fake.createdSessions).toBe(0);
  });

  it("advances the watermark so a delayed pre-upgrade event cannot downgrade", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();
    await ctx.addSub({ id: "sub_live", status: "active", plan: "pro" });
    await ctx.store.upsertSubscription({
      user_id: user.id,
      plan: "pro",
      status: "active",
      stripe_customer_id: "cus_1",
      stripe_subscription_id: "sub_live",
      current_period_end: null,
      updated_at: new Date("2026-11-01T00:00:00Z").toISOString(),
      last_event_at: new Date("2026-11-01T00:00:00Z").toISOString(),
    });

    const result = await runCheckoutFlow(deps(ctx, user, "builder"));
    expect(result.mode).toBe("upgraded");
    expect((await ctx.store.getSubscription(user.id))?.plan).toBe("builder");

    const delayed = {
      id: "evt_pre_upgrade",
      object: "event",
      type: "customer.subscription.updated",
      // Created one minute after the flow started but while the upgrade was
      // still in flight. The completion-time watermark must still reject it.
      created: Math.floor(new Date("2026-12-02T00:01:00Z").getTime() / 1000),
      data: {
        object: {
          id: "sub_live",
          object: "subscription",
          customer: "cus_1",
          status: "active",
          metadata: { userId: user.id },
          items: { data: [{ price: { id: "price_pro" }, current_period_end: 1_893_456_000 }] },
        },
      },
    } as unknown as Stripe.Event;

    // The event was created before the upgrade completed; it must not undo the
    // entitlement the customer just paid for.
    expect((await handleStripeEvent(delayed, ctx.store)).action).toBe("subscription_stale");
    expect((await ctx.store.getSubscription(user.id))?.plan).toBe("builder");
  });

  it("creates exactly one session for two concurrent requests", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();

    const outcomes = await Promise.allSettled([
      runCheckoutFlow(deps(ctx, user)),
      runCheckoutFlow(deps(ctx, user)),
    ]);

    const fulfilled = outcomes.filter(
      (outcome): outcome is PromiseFulfilledResult<Awaited<ReturnType<typeof runCheckoutFlow>>> =>
        outcome.status === "fulfilled",
    );
    expect(fulfilled.length).toBeGreaterThanOrEqual(1);
    for (const outcome of fulfilled) {
      expect(outcome.value.mode).toBe("checkout");
    }
    // The per-account lock serialises creation; double-clicking never bills twice.
    expect(ctx.fake.createdSessions).toBe(1);
  });

  it("releases the lock after a checkout so a later request can proceed", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();

    const first = await runCheckoutFlow(deps(ctx, user));
    const second = await runCheckoutFlow(deps(ctx, user));

    expect(first.mode).toBe("checkout");
    expect(second.mode).toBe("checkout");
    expect(second.url).toBe(first.url);
    expect(ctx.fake.createdSessions).toBe(1);
  });

  it("refuses to replay a just-completed checkout session", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();
    const key = `tact-checkout-${user.id}-builder-${Math.floor(new Date("2026-12-02T00:00:00Z").getTime() / 60_000)}`;
    ctx.fake.seedIdempotent(key, "complete");

    await expect(runCheckoutFlow(deps(ctx, user))).rejects.toThrow(/just completed/);
    expect(ctx.fake.createdSessions).toBe(0);
  });

  it("creates a fresh session when the idempotent replay has expired", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();
    const key = `tact-checkout-${user.id}-builder-${Math.floor(new Date("2026-12-02T00:00:00Z").getTime() / 60_000)}`;
    ctx.fake.seedIdempotent(key, "expired");

    const result = await runCheckoutFlow(deps(ctx, user));

    expect(result.mode).toBe("checkout");
    expect(ctx.fake.createdSessions).toBe(1);
  });

  it("recovers an open incomplete invoice instead of starting checkout", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();
    await ctx.addSub({
      id: "sub_open",
      status: "incomplete",
      invoice: { status: "open", hosted_invoice_url: "https://invoice.test/sub_open" },
    });

    const result = await runCheckoutFlow(deps(ctx, user));

    expect(result.mode).toBe("recover");
    expect(result.url).toBe("https://invoice.test/sub_open");
    expect(ctx.fake.createdSessions).toBe(0);
    expect(ctx.fake.canceled).toEqual([]);
  });

  it("never cancels a subscription whose invoice has already been paid", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();
    await ctx.addSub({ id: "sub_paid", status: "incomplete", invoice: { status: "paid" } });

    const result = await runCheckoutFlow(deps(ctx, user));

    expect(result.mode).toBe("portal");
    expect(ctx.fake.canceled).toEqual([]);
    expect(ctx.fake.createdSessions).toBe(0);
  });

  it("treats a processing payment as settling and never cancels it", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();
    await ctx.addSub({
      id: "sub_processing",
      status: "incomplete",
      invoice: {
        status: "open",
        hosted_invoice_url: "https://invoice.test/processing",
        payment_intent: { status: "processing" },
      },
    });

    const result = await runCheckoutFlow(deps(ctx, user));

    expect(result.mode).toBe("portal");
    expect(ctx.fake.canceled).toEqual([]);
    expect(ctx.fake.createdSessions).toBe(0);
  });

  it("does not cancel an extra whose invoice gets paid during the cancel", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();
    await ctx.addSub({
      id: "sub_a",
      status: "incomplete",
      invoice: { status: "open", hosted_invoice_url: "https://invoice.test/a" },
    });
    await ctx.addSub({
      id: "sub_b",
      status: "incomplete",
      invoice: { status: "open", hosted_invoice_url: "https://invoice.test/b" },
    });
    ctx.fake.flipPaidOnSecondRetrieve = "sub_b";

    const result = await runCheckoutFlow(deps(ctx, user));

    expect(result.mode).toBe("portal");
    expect(ctx.fake.canceled).toEqual([]);
    expect(ctx.fake.subs.find((sub) => sub.id === "sub_b")?.latest_invoice?.status).toBe("paid");
  });

  it("cancels extra incomplete subscriptions so only one can be paid", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();
    await ctx.addSub({
      id: "sub_payable",
      status: "incomplete",
      invoice: { status: "open", hosted_invoice_url: "https://invoice.test/sub_payable" },
    });
    await ctx.addSub({ id: "sub_extra", status: "incomplete" });

    const result = await runCheckoutFlow(deps(ctx, user));

    expect(result.mode).toBe("recover");
    expect(result.url).toBe("https://invoice.test/sub_payable");
    expect(ctx.fake.canceled).toEqual(["sub_extra"]);
    expect(ctx.fake.subs.find((sub) => sub.id === "sub_payable")?.status).toBe("incomplete");
  });

  it("blocks checkout for a live subscription that is not in the local store", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();
    ctx.fake.addSub({ id: "sub_orphan", status: "active" });

    const result = await runCheckoutFlow(deps(ctx, user));

    expect(result.mode).toBe("portal");
    expect(ctx.fake.createdSessions).toBe(0);
    expect(ctx.fake.canceled).toEqual([]);
  });

  it("finds a live subscription on a later page", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();
    // A cancelled row first forces the live row onto page two.
    ctx.fake.addSub({ id: "sub_dead", status: "canceled" });
    await ctx.addSub({
      id: "sub_paged",
      status: "incomplete",
      invoice: { status: "open", hosted_invoice_url: "https://invoice.test/sub_paged" },
    });
    ctx.fake.pageSize = 1;

    const result = await runCheckoutFlow(deps(ctx, user));

    expect(result.mode).toBe("recover");
    expect(result.url).toBe("https://invoice.test/sub_paged");
  });

  it("upgrades in place and persists the new plan", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();
    await ctx.addSub({ id: "sub_live", status: "active", plan: "pro" });

    const result = await runCheckoutFlow(deps(ctx, user, "builder"));

    expect(result.mode).toBe("upgraded");
    expect(ctx.fake.createdSessions).toBe(0);
    expect((await ctx.store.getSubscription(user.id))?.plan).toBe("builder");
  });

  it("reuses an open session for the same plan", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();
    ctx.fake.sessions.push({
      id: "cs_existing",
      customer: "cus_1",
      status: "open",
      metadata: { plan: "builder" },
      url: "https://checkout.test/existing",
    });

    const result = await runCheckoutFlow(deps(ctx, user, "builder"));

    expect(result.mode).toBe("checkout");
    expect(result.url).toBe("https://checkout.test/existing");
    expect(ctx.fake.createdSessions).toBe(0);
  });

  it("expires an open session for another plan before creating one", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();
    ctx.fake.sessions.push({
      id: "cs_other",
      customer: "cus_1",
      status: "open",
      metadata: { plan: "pro" },
      url: "https://checkout.test/other",
    });

    const result = await runCheckoutFlow(deps(ctx, user, "builder"));

    expect(result.mode).toBe("checkout");
    expect(ctx.fake.expired).toEqual(["cs_other"]);
    expect(ctx.fake.createdSessions).toBe(1);
  });

  it("lets someone switch plans within the same minute", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();

    const pro = await runCheckoutFlow(deps(ctx, user, "pro"));
    const builder = await runCheckoutFlow(deps(ctx, user, "builder"));

    expect(pro.mode).toBe("checkout");
    expect(builder.mode).toBe("checkout");
    expect(builder.url).not.toBe(pro.url);
    expect(ctx.fake.expired).toEqual(["cs_1"]);
    expect(ctx.fake.createdSessions).toBe(2);
  });

  it("expires open checkout sessions before opening the billing portal", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();
    await ctx.addSub({ id: "sub_live", status: "active", plan: "pro" });
    ctx.fake.sessions.push({
      id: "cs_portal",
      customer: "cus_1",
      status: "open",
      metadata: { plan: "pro" },
      url: "https://checkout.test/portal",
    });

    // Same plan routes to the portal; its open Checkout must be closed first.
    const result = await runCheckoutFlow(deps(ctx, user, "pro"));

    expect(result.mode).toBe("portal");
    expect(ctx.fake.expired).toEqual(["cs_portal"]);
    expect(ctx.fake.createdSessions).toBe(0);
  });

  it("re-checks live subscriptions under the lock before creating a session", async () => {
    const ctx = await setup();
    const user = await ctx.withCustomer();
    let injected = false;
    ctx.fake.onSubscriptionList = (count) => {
      // First list is the pre-lock reconciliation (empty). A payment lands just
      // before the second list, once the checkout lock is already held.
      if (count === 2 && !injected) {
        injected = true;
        ctx.fake.addSub({ id: "sub_race", status: "active" });
      }
    };

    await expect(runCheckoutFlow(deps(ctx, user))).rejects.toThrow(/just became active/);
    expect(ctx.fake.createdSessions).toBe(0);
    expect(ctx.fake.canceled).toEqual([]);
  });
});
