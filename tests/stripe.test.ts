import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import Stripe from "stripe";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { constructStripeEvent, handleStripeEvent } from "../src/lib/billing/webhook";
import { planForPriceId } from "../src/lib/billing/stripe";
import { LocalStore } from "../src/lib/store/local";

const WEBHOOK_SECRET = "whsec_test_secret_123";
const stripe = new Stripe("sk_test_unit_test_key");
const dirs: string[] = [];

beforeAll(() => {
  process.env.STRIPE_SECRET_KEY = "sk_test_unit_test_key";
  process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
  process.env.STRIPE_PRICE_PRO = "price_pro_test";
  process.env.STRIPE_PRICE_BUILDER = "price_builder_test";
});

afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

async function freshStore(): Promise<{ store: LocalStore; userId: string }> {
  const dir = await mkdtemp(path.join(tmpdir(), "taste-stripe-"));
  dirs.push(dir);
  const store = new LocalStore(dir);
  const user = await store.upsertUser({ email: `stripe-${Date.now()}-${Math.random()}@example.com` });
  return { store, userId: user.id };
}

function signature(payload: string): string {
  return Stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
}

function subscription(overrides: Record<string, unknown> = {}): Stripe.Subscription {
  return {
    id: "sub_test_1",
    object: "subscription",
    customer: "cus_test_1",
    status: "active",
    metadata: {},
    items: {
      data: [{ price: { id: "price_pro_test" }, current_period_end: 1_893_456_000 }],
    },
    ...overrides,
  } as unknown as Stripe.Subscription;
}

let eventSeq = 0;

function event(
  type: string,
  object: unknown,
  created: number = Math.floor(Date.now() / 1000),
): Stripe.Event {
  return {
    id: `evt_test_${(eventSeq += 1)}`,
    object: "event",
    type,
    created,
    data: { object },
  } as unknown as Stripe.Event;
}

describe("stripe signature verification", () => {
  it("accepts a valid signature and rejects tampering", () => {
    const payload = JSON.stringify({ id: "evt_1", type: "customer.subscription.created" });
    const header = signature(payload);

    const parsed = constructStripeEvent(payload, header, { secret: WEBHOOK_SECRET, stripe });
    expect(parsed.id).toBe("evt_1");

    expect(() =>
      constructStripeEvent(`${payload} `, header, { secret: WEBHOOK_SECRET, stripe }),
    ).toThrow(/signature/i);

    expect(() => constructStripeEvent(payload, null, { secret: WEBHOOK_SECRET, stripe })).toThrow(
      /Stripe-Signature/i,
    );

    expect(() =>
      constructStripeEvent(payload, signature(payload), { secret: "whsec_wrong", stripe }),
    ).toThrow(/signature/i);
  });
});

describe("plan mapping", () => {
  it("maps configured price ids and ignores unknown ones", () => {
    expect(planForPriceId("price_pro_test")).toBe("pro");
    expect(planForPriceId("price_builder_test")).toBe("builder");
    expect(planForPriceId("price_unknown")).toBeNull();
    expect(planForPriceId(null)).toBeNull();
  });
});

describe("subscription lifecycle", () => {
  it("activates a subscription from its price id", async () => {
    const { store, userId } = await freshStore();
    const sub = subscription({ metadata: { userId } });

    const outcome = await handleStripeEvent(event("customer.subscription.created", sub), store);
    expect(outcome.action).toBe("subscription_active");
    expect(outcome.plan).toBe("pro");

    const stored = await store.getSubscription(userId);
    expect(stored?.plan).toBe("pro");
    expect(stored?.status).toBe("active");
    expect(stored?.stripe_subscription_id).toBe("sub_test_1");
    expect(stored?.current_period_end).toBe(new Date(1_893_456_000 * 1000).toISOString());

    const user = await store.getUserById(userId);
    expect(user?.stripe_customer_id).toBe("cus_test_1");
  });

  it("trusts the price id over stale subscription metadata (portal plan changes)", async () => {
    const { store, userId } = await freshStore();
    await handleStripeEvent(
      event(
        "customer.subscription.updated",
        subscription({
          metadata: { userId, plan: "pro" },
          status: "active",
          items: { data: [{ price: { id: "price_builder_test" } }] },
        }),
      ),
      store,
    );
    expect((await store.getSubscription(userId))?.plan).toBe("builder");

    await handleStripeEvent(
      event("customer.subscription.updated", subscription({ metadata: { userId, plan: "pro" }, status: "past_due" })),
      store,
    );
    const pastDue = await store.getSubscription(userId);
    expect(pastDue?.status).toBe("past_due");
    expect(pastDue?.plan).toBe("pro");
  });

  it("never grants a paid plan from metadata when the price id is unrecognised", async () => {
    const { store, userId } = await freshStore();
    const outcome = await handleStripeEvent(
      event(
        "customer.subscription.created",
        subscription({
          metadata: { userId, plan: "builder" },
          items: { data: [{ price: { id: "price_unknown" } }] },
        }),
      ),
      store,
    );
    expect(outcome.plan).toBe("free");
    expect((await store.getSubscription(userId))?.plan).toBe("free");
  });

  it("never invents a paid plan for an unknown price", async () => {
    const { store, userId } = await freshStore();
    await handleStripeEvent(
      event(
        "customer.subscription.created",
        subscription({ metadata: { userId }, items: { data: [{ price: { id: "price_unknown" } }] } }),
      ),
      store,
    );
    expect((await store.getSubscription(userId))?.plan).toBe("free");
  });

  it("keeps the current plan when an unknown price arrives later", async () => {
    const { store, userId } = await freshStore();
    await handleStripeEvent(event("customer.subscription.created", subscription({ metadata: { userId } })), store);
    await handleStripeEvent(
      event(
        "customer.subscription.updated",
        subscription({ metadata: {}, items: { data: [{ price: { id: "price_unknown" } }] } }),
      ),
      store,
    );
    expect((await store.getSubscription(userId))?.plan).toBe("pro");
  });

  it("does not activate a paid plan from an unpaid async checkout", async () => {
    const { store, userId } = await freshStore();
    const outcome = await handleStripeEvent(
      event("checkout.session.completed", {
        id: "cs_unpaid",
        object: "checkout.session",
        customer: "cus_unpaid",
        subscription: "sub_unpaid",
        payment_status: "unpaid",
        client_reference_id: userId,
        metadata: { userId, plan: "builder" },
      }),
      store,
    );
    expect(outcome.action).toBe("checkout_unpaid");
    expect(await store.getSubscription(userId)).toBeNull();
  });

  it("links checkout sessions and activates the plan", async () => {
    const { store, userId } = await freshStore();
    const session = {
      id: "cs_test_1",
      object: "checkout.session",
      customer: "cus_test_9",
      subscription: "sub_test_9",
      client_reference_id: userId,
      metadata: { userId, plan: "pro" },
    };

    const outcome = await handleStripeEvent(event("checkout.session.completed", session), store);
    expect(outcome.action).toBe("checkout_activated");
    expect((await store.getSubscription(userId))?.plan).toBe("pro");
    expect((await store.getUserById(userId))?.stripe_customer_id).toBe("cus_test_9");
  });

  it("falls back to the customer id when metadata is missing", async () => {
    const { store, userId } = await freshStore();
    await handleStripeEvent(
      event("customer.subscription.created", subscription({ metadata: { userId } })),
      store,
    );
    await handleStripeEvent(
      event(
        "customer.subscription.updated",
        subscription({ metadata: {}, items: { data: [{ price: { id: "price_builder_test" } }] } }),
      ),
      store,
    );
    expect((await store.getSubscription(userId))?.plan).toBe("builder");
  });

  it("downgrades to free when the subscription is deleted", async () => {
    const { store, userId } = await freshStore();
    await handleStripeEvent(event("customer.subscription.created", subscription({ metadata: { userId } })), store);
    const outcome = await handleStripeEvent(
      event("customer.subscription.deleted", subscription({ metadata: { userId }, status: "canceled" })),
      store,
    );
    expect(outcome.action).toBe("subscription_canceled");
    const stored = await store.getSubscription(userId);
    expect(stored?.plan).toBe("free");
    expect(stored?.status).toBe("canceled");
    // The id is retained to recognise late events for the dead subscription.
    expect(stored?.stripe_subscription_id).toBe("sub_test_1");
  });

  it("marks past_due on a failed invoice without dropping the plan", async () => {
    const { store, userId } = await freshStore();
    await handleStripeEvent(event("customer.subscription.created", subscription({ metadata: { userId } })), store);
    await handleStripeEvent(
      event("invoice.payment_failed", {
        id: "in_1",
        object: "invoice",
        customer: "cus_test_1",
        subscription: "sub_test_1",
      }),
      store,
    );
    const stored = await store.getSubscription(userId);
    expect(stored?.status).toBe("past_due");
    expect(stored?.plan).toBe("pro");
  });

  it("does not apply an older event for the same subscription", async () => {
    const { store, userId } = await freshStore();
    await handleStripeEvent(
      event(
        "customer.subscription.updated",
        subscription({
          metadata: { userId },
          items: { data: [{ price: { id: "price_builder_test" } }] },
        }),
      ),
      store,
    );
    expect((await store.getSubscription(userId))?.plan).toBe("builder");

    // A delayed Pro-price event created before the Builder write must not win.
    const delayed = event(
      "customer.subscription.updated",
      subscription({ metadata: { userId }, items: { data: [{ price: { id: "price_pro_test" } }] } }),
      Math.floor(Date.now() / 1000) - 60,
    );
    expect((await handleStripeEvent(delayed, store)).action).toBe("subscription_stale");
    const stored = await store.getSubscription(userId);
    expect(stored?.plan).toBe("builder");
    expect(stored?.status).toBe("active");
  });

  it("applies a newer event even when both events arrive late", async () => {
    const { store, userId } = await freshStore();
    const now = Math.floor(Date.now() / 1000);

    await handleStripeEvent(
      event(
        "customer.subscription.updated",
        subscription({
          metadata: { userId },
          items: { data: [{ price: { id: "price_builder_test" } }] },
        }),
        now - 10,
      ),
      store,
    );
    expect((await store.getSubscription(userId))?.plan).toBe("builder");

    // Created four seconds after the Builder event but processed later: it is
    // newer and must apply. Comparing against processing time would drop it.
    const newer = event(
      "customer.subscription.updated",
      subscription({ metadata: { userId }, items: { data: [{ price: { id: "price_pro_test" } }] } }),
      now - 6,
    );
    expect((await handleStripeEvent(newer, store)).action).toBe("subscription_active");
    expect((await store.getSubscription(userId))?.plan).toBe("pro");
  });

  it("does not resurrect a cancelled subscription from a late update", async () => {
    const { store, userId } = await freshStore();
    await handleStripeEvent(event("customer.subscription.created", subscription({ metadata: { userId } })), store);
    await handleStripeEvent(
      event("customer.subscription.deleted", subscription({ metadata: { userId }, status: "canceled" })),
      store,
    );
    expect((await store.getSubscription(userId))?.status).toBe("canceled");

    const late = event(
      "customer.subscription.updated",
      subscription({ metadata: { userId }, status: "active" }),
      Math.floor(Date.now() / 1000) - 60,
    );
    expect((await handleStripeEvent(late, store)).action).toBe("subscription_stale");

    const stored = await store.getSubscription(userId);
    expect(stored?.plan).toBe("free");
    expect(stored?.status).toBe("canceled");
  });

  it("handles dunning with the current invoice parent shape", async () => {
    const { store, userId } = await freshStore();
    await handleStripeEvent(event("customer.subscription.created", subscription({ metadata: { userId } })), store);
    await handleStripeEvent(
      event("invoice.payment_failed", {
        id: "in_parent",
        object: "invoice",
        customer: "cus_test_1",
        parent: { subscription_details: { subscription: "sub_test_1" } },
      }),
      store,
    );
    const stored = await store.getSubscription(userId);
    expect(stored?.status).toBe("past_due");
    expect(stored?.plan).toBe("pro");
  });

  it("ignores a failed one-off invoice that is not for the subscription", async () => {
    const { store, userId } = await freshStore();
    await handleStripeEvent(event("customer.subscription.created", subscription({ metadata: { userId } })), store);
    const outcome = await handleStripeEvent(
      event("invoice.payment_failed", { id: "in_oneoff", object: "invoice", customer: "cus_test_1" }),
      store,
    );
    expect(outcome.action).toBe("payment_failed_stale");
    expect((await store.getSubscription(userId))?.status).toBe("active");
  });

  it("ignores a failed invoice after the subscription was cancelled", async () => {
    const { store, userId } = await freshStore();
    await handleStripeEvent(event("customer.subscription.created", subscription({ metadata: { userId } })), store);
    await handleStripeEvent(
      event("customer.subscription.deleted", subscription({ metadata: { userId }, status: "canceled" })),
      store,
    );
    const outcome = await handleStripeEvent(
      event("invoice.payment_failed", { id: "in_late", object: "invoice", customer: "cus_test_1" }),
      store,
    );
    expect(outcome.action).toBe("payment_failed_stale");
    expect((await store.getSubscription(userId))?.status).toBe("canceled");
  });

  it("ignores late events from a cancelled subscription", async () => {
    const { store, userId } = await freshStore();
    await handleStripeEvent(event("customer.subscription.created", subscription({ metadata: { userId } })), store);

    const stale = subscription({
      id: "sub_old",
      metadata: { userId },
      status: "canceled",
      items: { data: [{ price: { id: "price_builder_test" } }] },
    });
    expect((await handleStripeEvent(event("customer.subscription.updated", stale), store)).action).toBe(
      "subscription_stale",
    );
    expect((await handleStripeEvent(event("customer.subscription.deleted", stale), store)).action).toBe(
      "deletion_stale",
    );

    const stored = await store.getSubscription(userId);
    expect(stored?.plan).toBe("pro");
    expect(stored?.status).toBe("active");
  });

  it("ignores a failed invoice from an old subscription", async () => {
    const { store, userId } = await freshStore();
    await handleStripeEvent(event("customer.subscription.created", subscription({ metadata: { userId } })), store);
    const outcome = await handleStripeEvent(
      event("invoice.payment_failed", { id: "in_old", object: "invoice", customer: "cus_test_1", subscription: "sub_old" }),
      store,
    );
    expect(outcome.action).toBe("payment_failed_stale");
    expect((await store.getSubscription(userId))?.status).toBe("active");
  });

  it("ignores a replayed checkout event after cancellation", async () => {
    const { store, userId } = await freshStore();
    const checkout = event("checkout.session.completed", {
      id: "cs_replay",
      object: "checkout.session",
      customer: "cus_replay",
      subscription: "sub_replay",
      metadata: { userId, plan: "pro" },
    });

    await handleStripeEvent(checkout, store);
    expect((await store.getSubscription(userId))?.plan).toBe("pro");

    await handleStripeEvent(
      event("customer.subscription.deleted", {
        id: "sub_replay",
        object: "subscription",
        customer: "cus_replay",
        status: "canceled",
        metadata: { userId },
        items: { data: [] },
      }),
      store,
    );
    expect((await store.getSubscription(userId))?.plan).toBe("free");

    const replay = await handleStripeEvent(checkout, store);
    expect(replay.action).toBe("duplicate_ignored");
    expect((await store.getSubscription(userId))?.plan).toBe("free");
  });

  it("releases the claim when handling fails, so a retry applies the plan", async () => {
    const { store, userId } = await freshStore();
    let failures = 1;
    const flaky = new Proxy(store, {
      get(target, property, receiver) {
        if (property === "upsertSubscription" && failures > 0) {
          return async () => {
            failures -= 1;
            throw new Error("transient database error");
          };
        }
        const value = Reflect.get(target, property, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });

    const evt = event(
      "customer.subscription.created",
      subscription({ metadata: { userId }, status: "active" }),
    );

    await expect(handleStripeEvent(evt, flaky)).rejects.toThrow("transient database error");
    expect(await store.getSubscription(userId)).toBeNull();

    // Stripe retries the same event id: the released claim must allow it through.
    await handleStripeEvent(evt, flaky);
    expect((await store.getSubscription(userId))?.plan).toBe("pro");
  });

  it("ignores unrelated events and unmatched customers", async () => {
    const { store } = await freshStore();
    expect((await handleStripeEvent(event("customer.created", { id: "cus_x" }), store)).action).toBe("ignored");
    expect(
      (await handleStripeEvent(event("customer.subscription.created", subscription({ metadata: {} })), store)).action,
    ).toBe("subscription_unmatched");
  });
});
