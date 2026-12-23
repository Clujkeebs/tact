import type Stripe from "stripe";
import { loadAccount } from "../account";
import { ApiError } from "../errors";
import { growthState } from "../growth/offer";
import { isPlan } from "../plans";
import type { Plan, SubscriptionRecord, SubscriptionStatus } from "../types";
import type { Store } from "../store/types";
import { logSuppressed } from "../suppressed";
import { planForPriceId } from "./stripe";

/**
 * Stripe webhook handling, kept pure so it can be tested without HTTP.
 *
 * Subscription identity comes from `metadata.userId`, which we set both on the
 * Checkout Session and on `subscription_data`. That survives customer email
 * changes and avoids a second lookup. Customer-id lookup is the fallback for
 * subscriptions created outside our checkout flow.
 */

export function constructStripeEvent(
  payload: string,
  signature: string | null,
  options: { secret: string; stripe: Stripe },
): Stripe.Event {
  if (!signature) {
    throw new ApiError(400, "missing_signature", "Missing Stripe-Signature header.");
  }
  try {
    return options.stripe.webhooks.constructEvent(payload, signature, options.secret);
  } catch (error) {
    throw new ApiError(
      400,
      "invalid_signature",
      `Stripe signature verification failed: ${(error as Error).message}`,
    );
  }
}

function idOf(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

/**
 * Stripe's 2025-03-31 API moved the link from `invoice.subscription` to
 * `invoice.parent.subscription_details.subscription`. Support both so a webhook
 * endpoint created on either API version dunning works.
 */
function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const legacy = (invoice as unknown as { subscription?: string | { id: string } | null })
    .subscription;
  const modern = (
    invoice as unknown as {
      parent?: { subscription_details?: { subscription?: string | { id: string } | null } };
    }
  ).parent?.subscription_details?.subscription;
  return idOf(legacy ?? modern ?? null);
}

function periodEndOf(subscription: Stripe.Subscription): string | null {
  const top = (subscription as unknown as { current_period_end?: number }).current_period_end;
  const item = (subscription.items?.data?.[0] as unknown as { current_period_end?: number } | undefined)
    ?.current_period_end;
  const seconds = top ?? item;
  return typeof seconds === "number" ? new Date(seconds * 1000).toISOString() : null;
}

/**
 * A late event for an old subscription must not overwrite the current one.
 * Stripe does not guarantee delivery order across subscription objects.
 */
function eventTime(event: Stripe.Event): string {
  return new Date(event.created * 1000).toISOString();
}

function isStaleEvent(
  existing: Pick<SubscriptionRecord, "updated_at" | "last_event_at"> | null,
  eventCreated: number,
): boolean {
  if (!existing) return false;
  const createdAt = Number(eventCreated) * 1000;
  if (!Number.isFinite(createdAt)) return false;

  // Compare against the last applied event, never the processing time. A newer
  // event that arrived late must still win; an older one must not.
  if (existing.last_event_at) {
    const watermark = Date.parse(existing.last_event_at);
    if (Number.isFinite(watermark)) return createdAt < watermark;
  }

  // Rows written before 0004 have no watermark. Fall back to the old grace rule.
  const appliedAt = Date.parse(existing.updated_at);
  return Number.isFinite(appliedAt) && createdAt + 5_000 < appliedAt;
}

function isStaleSubscription(
  existing: Pick<SubscriptionRecord, "stripe_subscription_id" | "status" | "updated_at"> | null,
  subscriptionId: string,
  eventCreated: number,
): boolean {
  if (!existing) return false;
  if (isStaleEvent(existing, eventCreated)) return true;
  const terminal = existing.status === "canceled" || existing.status === "incomplete_expired";

  if (existing.stripe_subscription_id) {
    if (existing.stripe_subscription_id === subscriptionId) {
      // An event for the subscription we already ended must never revive it.
      return terminal;
    }
    // A different subscription is already live: this event is for the old one.
    // If the stored one is terminal, a later subscription may replace it.
    return !terminal;
  }

  // Legacy row with no stored id: ignore events older than the terminal write.
  if (terminal) {
    const terminalAt = Date.parse(existing.updated_at);
    const createdAt = Number(eventCreated) * 1000;
    if (!Number.isFinite(terminalAt) || !Number.isFinite(createdAt)) return true;
    return createdAt + 2_000 < terminalAt;
  }

  return false;
}

/**
 * Only a configured price id grants a plan. Subscription metadata is set by our
 * own Checkout, but it is not proof of what the customer is paying for: a price
 * created outside the environment (or a typo) must never grant paid access, and
 * a portal plan change updates the price but not the metadata.
 */
export function resolvePlanForSubscription(subscription: Stripe.Subscription): Plan | null {
  return planForPriceId(subscription.items?.data?.[0]?.price?.id);
}

export function resolveStatus(status: string): SubscriptionStatus {
  const allowed: SubscriptionStatus[] = [
    "active",
    "trialing",
    "past_due",
    "canceled",
    "incomplete",
    "incomplete_expired",
    "unpaid",
    "paused",
  ];
  return (allowed as string[]).includes(status) ? (status as SubscriptionStatus) : "incomplete";
}

async function resolveUserId(
  store: Store,
  hints: { metadataUserId?: string | null; customerId?: string | null },
): Promise<string | null> {
  if (hints.metadataUserId) {
    const user = await store.getUserById(hints.metadataUserId);
    if (user) return user.id;
  }
  if (hints.customerId) {
    const existing = await store.getSubscriptionByCustomer(hints.customerId);
    if (existing) return existing.user_id;
  }
  return null;
}

export interface WebhookOutcome {
  action: string;
  plan?: Plan;
  userId?: string;
}

export async function handleStripeEvent(
  event: Stripe.Event,
  store: Store,
  now: Date = new Date(),
): Promise<WebhookOutcome> {
  // Two-phase idempotency. A duplicate is acknowledged with 200; a handler
  // failure releases the claim so Stripe's retry is not swallowed as a duplicate.
  const claimed = await store.claimStripeEvent(event.id, event.type);
  if (!claimed) return { action: "duplicate_ignored" };

  try {
    const outcome = await dispatchStripeEvent(event, store, now);
    await store.completeStripeEvent(event.id);
    if (outcome.userId && growthState() !== "off") await alignFreeTime(store, outcome.userId);
    return outcome;
  } catch (error) {
    await store.releaseStripeEvent(event.id).catch((error) => logSuppressed("Stripe event claim release", error));
    throw error;
  }
}

/** Free time stops when a paid plan starts and goes on when it ends. Deciding the plan does both, so do it now and not at the next visit. */
async function alignFreeTime(store: Store, userId: string): Promise<void> {
  try {
    const user = await store.getUserById(userId);
    if (user && !user.deleted_at) await loadAccount(store, user);
  } catch (error) {
    logSuppressed("Free time after a billing change", error);
  }
}

async function dispatchStripeEvent(
  event: Stripe.Event,
  store: Store,
  now: Date,
): Promise<WebhookOutcome> {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      const customerId = idOf(session.customer);
      const userId =
        (await resolveUserId(store, {
          metadataUserId: session.metadata?.userId ?? session.client_reference_id ?? null,
          customerId,
        })) ?? null;
      if (!userId) return { action: "checkout_unmatched" };
      if (customerId) await store.setStripeCustomer(userId, customerId);

      // Async payment methods can complete a session while still unpaid. Do not
      // grant a plan from metadata alone — the subscription events will report
      // its real status (usually `incomplete`).
      if (session.payment_status === "unpaid") {
        return { action: "checkout_unpaid", userId };
      }

      const existing = await store.getSubscription(userId);
      if (isStaleEvent(existing, event.created)) return { action: "checkout_stale", userId };
      const watermark = eventTime(event);
      const sessionSubscriptionId = idOf(session.subscription);
      if (existing && sessionSubscriptionId) {
        const terminal = existing.status === "canceled" || existing.status === "incomplete_expired";
        if (existing.stripe_subscription_id === sessionSubscriptionId && terminal) {
          // Replay of a Checkout that was already cancelled.
          return { action: "checkout_stale", userId };
        }
        if (
          existing.stripe_subscription_id &&
          existing.stripe_subscription_id !== sessionSubscriptionId &&
          !terminal
        ) {
          return { action: "checkout_stale", userId };
        }
      }

      const plan = session.metadata?.plan;
      if (isPlan(plan) && session.subscription) {
        await store.upsertSubscription({
          user_id: userId,
          plan,
          status: "active",
          stripe_customer_id: customerId,
          stripe_subscription_id: idOf(session.subscription),
          current_period_end: null,
          updated_at: now.toISOString(),
          last_event_at: watermark,
        });
        return { action: "checkout_activated", plan, userId };
      }
      return { action: "checkout_linked", userId };
    }

    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const subscription = event.data.object as Stripe.Subscription;
      const customerId = idOf(subscription.customer);
      const userId = await resolveUserId(store, {
        metadataUserId: subscription.metadata?.userId ?? null,
        customerId,
      });
      if (!userId) return { action: "subscription_unmatched" };

      const existing = await store.getSubscription(userId);
      if (isStaleSubscription(existing, subscription.id, event.created)) {
        if (
          existing?.stripe_subscription_id &&
          existing.stripe_subscription_id !== subscription.id &&
          subscription.status !== "canceled"
        ) {
          // Another subscription went live beside the entitled one. Checkout
          // guards should make this impossible; if it happens, surface it for
          // support to cancel and refund the duplicate.
          console.error("[tact] duplicate live Stripe subscription detected", {
            userId,
            entitled: existing.stripe_subscription_id,
            duplicate: subscription.id,
          });
        }
        return { action: "subscription_stale", userId };
      }

      const status = resolveStatus(subscription.status);
      const resolved = resolvePlanForSubscription(subscription);
      const plan =
        resolved ??
        (existing?.stripe_subscription_id === subscription.id ? existing.plan : "free");

      if (customerId) await store.setStripeCustomer(userId, customerId);
      await store.upsertSubscription({
        user_id: userId,
        plan,
        status,
        stripe_customer_id: customerId,
        stripe_subscription_id: subscription.id,
        current_period_end: periodEndOf(subscription),
        updated_at: now.toISOString(),
        last_event_at: eventTime(event),
      });

      if (!resolved) {
        // Unknown price: the status is recorded, but no paid plan is invented.
        return {
          action: plan === "free" ? "subscription_price_unrecognized" : `subscription_${status}_price_unrecognized`,
          plan,
          userId,
        };
      }
      return { action: `subscription_${status}`, plan, userId };
    }

    case "customer.subscription.deleted": {
      const subscription = event.data.object as Stripe.Subscription;
      const customerId = idOf(subscription.customer);
      const userId = await resolveUserId(store, {
        metadataUserId: subscription.metadata?.userId ?? null,
        customerId,
      });
      if (!userId) return { action: "deletion_unmatched" };
      const existing = await store.getSubscription(userId);
      if (isStaleSubscription(existing, subscription.id, event.created)) {
        return { action: "deletion_stale", userId };
      }
      await store.upsertSubscription({
        user_id: userId,
        plan: "free",
        status: "canceled",
        stripe_customer_id: customerId,
        // Keep the id: a late update for this cancelled subscription must be
        // recognised as stale instead of looking like a new subscription.
        stripe_subscription_id: subscription.id,
        current_period_end: periodEndOf(subscription),
        updated_at: now.toISOString(),
        last_event_at: eventTime(event),
      });
      return { action: "subscription_canceled", plan: "free", userId };
    }

    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId = idOf(invoice.customer);
      if (!customerId) return { action: "payment_failed_unmatched" };
      const existing = await store.getSubscriptionByCustomer(customerId);
      if (!existing) return { action: "payment_failed_unmatched" };
      if (isStaleEvent(existing, event.created)) {
        return { action: "payment_failed_stale", userId: existing.user_id };
      }
      const failedSubscriptionId = invoiceSubscriptionId(invoice);
      if (
        !existing.stripe_subscription_id ||
        existing.status === "canceled" ||
        existing.status === "incomplete_expired"
      ) {
        return { action: "payment_failed_stale", userId: existing.user_id };
      }
      // A one-off invoice has no subscription: it must not mark the recurring
      // subscription past_due. Only the exact current subscription can.
      if (failedSubscriptionId !== existing.stripe_subscription_id) {
        return { action: "payment_failed_stale", userId: existing.user_id };
      }
      await store.upsertSubscription({
        ...existing,
        status: "past_due",
        updated_at: now.toISOString(),
        last_event_at: eventTime(event),
      });
      return { action: "payment_failed", plan: existing.plan, userId: existing.user_id };
    }

    default:
      return { action: "ignored" };
  }
}
