import type Stripe from "stripe";
import { ServiceError } from "../errors";
import { isPlan, planLabel } from "../plans";
import { logSuppressed } from "../suppressed";
import type { Store } from "../store/types";
import type { Plan, UserRecord } from "../types";
import { decidePlanChange } from "./plan-change";
import { resolveStatus } from "./webhook";

/**
 * The money path, with Stripe injected so every branch can be tested.
 *
 * Invariant: at most one live subscription per account.
 * - Only a terminal or absent subscription may reach Checkout.
 * - Every `incomplete` subscription is resolved first: pay its open invoice or
 *   cancel it. A paid invoice is never cancelled — it is left to settle and
 *   Checkout stays blocked.
 * - Checkout sessions are reused per plan, expired across plans, and created
 *   with an account idempotency key so two concurrent requests cannot open two
 *   sessions.
 */

const LIVE_STATUSES = new Set(["active", "trialing", "past_due", "paused", "unpaid", "incomplete"]);

/** Longer than one Stripe call's worst case (20s timeout, 2 retries) times three. */
export const CHECKOUT_LOCK_TTL_SECONDS = 300;

export interface BillingStripe {
  subscriptions: {
    retrieve(id: string, params?: { expand?: string[] }): Promise<Stripe.Subscription>;
    update(id: string, params: Stripe.SubscriptionUpdateParams): Promise<Stripe.Subscription>;
    cancel(id: string): Promise<Stripe.Subscription>;
    list(params: Stripe.SubscriptionListParams): Promise<Stripe.ApiList<Stripe.Subscription>>;
  };
  customers: {
    create(params: Stripe.CustomerCreateParams): Promise<Stripe.Customer>;
  };
  checkout: {
    sessions: {
      create(
        params: Stripe.Checkout.SessionCreateParams,
        options?: { idempotencyKey?: string },
      ): Promise<Stripe.Checkout.Session>;
      list(params: Stripe.Checkout.SessionListParams): Promise<Stripe.ApiList<Stripe.Checkout.Session>>;
      expire(id: string): Promise<Stripe.Checkout.Session>;
    };
  };
  billingPortal: {
    sessions: {
      create(params: Stripe.BillingPortal.SessionCreateParams): Promise<Stripe.BillingPortal.Session>;
    };
  };
}

export type CheckoutFlowResult =
  | { mode: "upgraded"; plan: Plan; url: string; message: string }
  | { mode: "recover"; plan: Plan; url: string; message: string }
  | { mode: "portal"; plan: Plan; url: string; message: string }
  | { mode: "checkout"; plan: Plan; url: string };

interface Deps {
  store: Store;
  stripe: BillingStripe;
  user: UserRecord;
  plan: Plan;
  priceId: string;
  baseUrl: string;
  now?: Date;
}

async function listLiveSubscriptions(
  stripe: BillingStripe,
  customerId: string,
): Promise<Stripe.Subscription[]> {
  const live: Stripe.Subscription[] = [];
  let startingAfter: string | undefined;

  for (;;) {
    const result = await stripe.subscriptions.list({
      customer: customerId,
      status: "all",
      limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });
    live.push(...result.data.filter((subscription) => LIVE_STATUSES.has(subscription.status)));
    if (!result.has_more || result.data.length === 0) break;
    startingAfter = result.data[result.data.length - 1].id;
  }

  return live;
}

interface Recovery {
  /** Hosted invoice the customer can pay. */
  url: string | null;
  /** True when Checkout must stay blocked even without a URL. */
  blocked: boolean;
}

/**
 * Close every open Checkout for the customer before any non-checkout billing
 * action. Otherwise a session opened earlier can be completed after an upgrade,
 * portal change or recovery and create a second subscription.
 */
export async function expireOpenCheckoutSessions(
  stripe: Pick<BillingStripe, "checkout">,
  customerId: string,
): Promise<void> {
  const open: Stripe.Checkout.Session[] = [];
  let startingAfter: string | undefined;

  try {
    for (;;) {
      const page = await stripe.checkout.sessions.list({
        customer: customerId,
        status: "open",
        limit: 100,
        ...(startingAfter ? { starting_after: startingAfter } : {}),
      });
      open.push(...page.data);
      if (!page.has_more || page.data.length === 0) break;
      startingAfter = page.data[page.data.length - 1].id;
    }
  } catch (error) {
    console.error("[tact] could not list open checkout sessions", error);
    throw new ServiceError(
      "billing_unavailable",
      "Billing is temporarily unavailable. Try again in a minute.",
      503,
    );
  }

  for (const session of open) {
    try {
      await stripe.checkout.sessions.expire(session.id);
    } catch (error) {
      console.error("[tact] could not expire an open checkout session", error);
      throw new ServiceError(
        "checkout_in_progress",
        "An earlier checkout could not be closed. Finish or cancel it, then try again.",
        409,
      );
    }
  }
}

function invoiceIsSettling(invoice: Stripe.Invoice | null): boolean {
  if (!invoice) return false;
  if (invoice.status === "paid") return true;
  const intent = (invoice as unknown as { payment_intent?: Stripe.PaymentIntent | null }).payment_intent;
  return intent?.status === "processing" || intent?.status === "succeeded";
}

async function inspectIncomplete(
  stripe: BillingStripe,
  subscriptionId: string,
): Promise<{ url: string | null; cancel: boolean; blocked: boolean }> {
  const subscription = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ["latest_invoice.payment_intent"],
  });

  if (subscription.status === "canceled" || subscription.status === "incomplete_expired") {
    return { url: null, cancel: false, blocked: false };
  }

  const invoice = subscription.latest_invoice as Stripe.Invoice | null;
  if (invoiceIsSettling(invoice)) {
    // Payment landed or is still processing. Cancelling here would take money
    // and end the plan; let the webhook finish instead.
    return { url: null, cancel: false, blocked: true };
  }
  if (invoice?.status === "open") {
    // An open invoice may still be paid, even when the current API shape has no
    // payment_intent. Never cancel it; offer the hosted invoice when available.
    return invoice.hosted_invoice_url
      ? { url: invoice.hosted_invoice_url, cancel: false, blocked: true }
      : { url: null, cancel: false, blocked: true };
  }
  if (subscription.status === "incomplete") {
    // Only an abandoned attempt without an open invoice is safe to cancel.
    return { url: null, cancel: true, blocked: false };
  }
  return { url: null, cancel: false, blocked: true };
}

/**
 * Cancel an incomplete attempt only if its invoice has not been paid in the
 * meantime. Re-fetching immediately before the cancel closes the read-then-cancel
 * race where a payment lands between inspection and cancellation.
 */
async function cancelIfUnpaid(stripe: BillingStripe, subscriptionId: string): Promise<void> {
  try {
    const fresh = await stripe.subscriptions.retrieve(subscriptionId, {
      expand: ["latest_invoice.payment_intent"],
    });
    const invoice = fresh.latest_invoice as Stripe.Invoice | null;
    if (invoiceIsSettling(invoice)) return;
    // Open invoices can still be paid, with or without a payment_intent field.
    if (invoice?.status === "open") return;
    if (fresh.status !== "incomplete") return;
    await stripe.subscriptions.cancel(subscriptionId);
  } catch (error) {
    logSuppressed("unpaid subscription cancellation", error);
  }
}

/**
 * Resolve every unfinished subscription on the customer. At most one may be
 * offered for payment; every other incomplete attempt is cancelled so it cannot
 * complete later and become a second live subscription.
 */
async function reconcileIncomplete(
  stripe: BillingStripe,
  customerId: string,
): Promise<Recovery> {
  const live = await listLiveSubscriptions(stripe, customerId);
  const incomplete = live.filter((subscription) => subscription.status === "incomplete");
  if (incomplete.length === 0) {
    // Any other live subscription (active, past_due, paused, unpaid) blocks a
    // new Checkout just as firmly as an unfinished payment.
    return { url: null, blocked: live.length > 0 };
  }

  const inspected: Array<{ id: string; url: string | null; cancel: boolean; blocked: boolean }> = [];
  for (const subscription of incomplete) {
    inspected.push({ id: subscription.id, ...(await inspectIncomplete(stripe, subscription.id)) });
  }

  // A just-paid invoice means the subscription is settling. Do not cancel it,
  // and do not start another subscription beside it.
  const settling = inspected.some((item) => item.blocked && !item.url && !item.cancel);
  if (settling) {
    for (const item of inspected) {
      if (item.blocked && !item.url) continue;
      if (item.cancel || item.url) await cancelIfUnpaid(stripe, item.id);
    }
    return { url: null, blocked: true };
  }

  const payable = inspected.find((item) => item.url);
  for (const item of inspected) {
    if (item.id === payable?.id) continue;
    if (item.cancel || item.url) await cancelIfUnpaid(stripe, item.id);
  }

  if (payable?.url) {
    // Re-read after cancelling the extras. A payment may have landed during the
    // cancels; only return the invoice when it is the sole remaining attempt.
    const remaining = await listLiveSubscriptions(stripe, customerId);
    const onlyPayable =
      remaining.length === 1 &&
      remaining[0].id === payable.id &&
      remaining[0].status === "incomplete";
    if (!onlyPayable) return { url: null, blocked: true };

    // Final re-read immediately before handing out the payment link: a payment
    // may have landed while the extras were being cancelled.
    const fresh = await inspectIncomplete(stripe, payable.id);
    return fresh.url ? { url: fresh.url, blocked: true } : { url: null, blocked: true };
  }

  const remaining = await listLiveSubscriptions(stripe, customerId);
  return { url: null, blocked: remaining.length > 0 };
}

interface BillingPortalDeps {
  stripe: Pick<BillingStripe, "checkout" | "billingPortal">;
  customerId: string;
  baseUrl: string;
  /** Adds the subscription-update flow; omitted for the dashboard portal. */
  subscriptionId?: string | null;
}

/**
 * The single owner of portal creation. It closes open Checkout sessions first,
 * so a session left open cannot be completed after a portal plan change and
 * bill a second subscription. The route and the checkout flow share it.
 */
export async function openBillingPortal(deps: BillingPortalDeps): Promise<string> {
  const { stripe, customerId, baseUrl, subscriptionId } = deps;
  await expireOpenCheckoutSessions(stripe, customerId);

  const returnUrl = `${baseUrl}/dashboard`;
  const params: Stripe.BillingPortal.SessionCreateParams = {
    customer: customerId,
    return_url: returnUrl,
  };
  if (subscriptionId) {
    params.flow_data = {
      type: "subscription_update",
      subscription_update: { subscription: subscriptionId },
    };
  }

  try {
    const portal = await stripe.billingPortal.sessions.create(params);
    return portal.url;
  } catch (error) {
    if (!subscriptionId) {
      console.error("[tact] billing portal unavailable", error);
      throw new ServiceError(
        "billing_portal_unavailable",
        "The billing portal is unavailable right now. Contact support and we will fix your plan.",
        503,
      );
    }
  }

  // The subscription flow can be disabled in the Stripe portal configuration.
  // Fall back to the general portal rather than blocking billing changes.
  try {
    const portal = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });
    return portal.url;
  } catch (error) {
    console.error("[tact] billing portal unavailable", error);
    throw new ServiceError(
      "billing_portal_unavailable",
      "The billing portal is unavailable right now. Contact support and we will fix your plan.",
      503,
    );
  }
}

async function openPortal(
  stripe: BillingStripe,
  customerId: string,
  baseUrl: string,
  currentPlan: Plan,
  targetPlan: Plan,
  subscriptionId: string | null,
): Promise<CheckoutFlowResult> {
  const url = await openBillingPortal({ stripe, customerId, baseUrl, subscriptionId });
  return {
    mode: "portal",
    plan: currentPlan,
    url,
    message:
      currentPlan === targetPlan
        ? `You are already on ${planLabel(targetPlan)}. Change or cancel it in the billing portal.`
        : `Change from ${planLabel(currentPlan)} to ${planLabel(targetPlan)} in the billing portal so you are not charged twice.`,
  };
}

export async function runCheckoutFlow(deps: Deps): Promise<CheckoutFlowResult> {
  const { store, stripe, user, plan, priceId, baseUrl } = deps;
  const now = deps.now ?? new Date();
  const existing = await store.getSubscription(user.id);
  const existingCustomer = user.stripe_customer_id ?? existing?.stripe_customer_id ?? null;
  const decision = decidePlanChange(existing, plan);

  if (decision.action !== "checkout" && !existingCustomer) {
    throw new ServiceError(
      "billing_state_unreconciled",
      "Your billing state could not be reconciled. Contact support and we will fix it before charging you.",
      409,
    );
  }

  // Before changing an existing subscription through any path, close every open
  // Checkout. A session left open can be completed later and bill a second one.
  if (decision.action !== "checkout") {
    await expireOpenCheckoutSessions(stripe, existingCustomer!);
  }

  if (decision.action === "upgrade" && existing?.stripe_subscription_id) {
    let updated: Stripe.Subscription;
    try {
      const current = await stripe.subscriptions.retrieve(existing.stripe_subscription_id);
      const itemId = current.items.data[0]?.id;
      if (!itemId) throw new Error("subscription has no items");
      updated = await stripe.subscriptions.update(existing.stripe_subscription_id, {
        items: [{ id: itemId, price: priceId }],
        proration_behavior: "create_prorations",
        metadata: { userId: user.id, plan },
        cancel_at_period_end: false,
      });
    } catch (error) {
      console.error("[tact] direct upgrade failed; falling back to the portal", error);
      return openPortal(stripe, existingCustomer!, baseUrl, existing.plan, plan, existing.stripe_subscription_id);
    }

    try {
      // Timestamp the completed upgrade, not the request start. An old-price
      // event created while Stripe was processing must be older than this.
      const completedAt = new Date();
      const periodEnd =
        (updated as unknown as { current_period_end?: number }).current_period_end ??
        (updated.items.data[0] as unknown as { current_period_end?: number } | undefined)
          ?.current_period_end;
      await store.upsertSubscription({
        user_id: user.id,
        plan,
        status: resolveStatus(updated.status),
        stripe_customer_id: existingCustomer,
        stripe_subscription_id: updated.id,
        current_period_end:
          typeof periodEnd === "number"
            ? new Date(periodEnd * 1000).toISOString()
            : (existing.current_period_end ?? null),
        updated_at: completedAt.toISOString(),
        // A delayed event carrying the old price must not undo what the
        // customer just paid for.
        last_event_at: completedAt.toISOString(),
      });
    } catch (error) {
      // Money already moved. The webhook will retry entitlement; never send the
      // customer through a second plan change because a write failed.
      console.error("[tact] upgrade applied in Stripe but local persistence failed", error);
    }

    return {
      mode: "upgraded",
      plan,
      url: `${baseUrl}/dashboard?upgraded=${plan}`,
      message: `Upgraded to ${planLabel(plan)}. Stripe prorated the difference on your next invoice.`,
    };
  }

  if (decision.action === "portal") {
    return openPortal(
      stripe,
      existingCustomer!,
      baseUrl,
      existing?.plan ?? "free",
      plan,
      existing?.stripe_subscription_id ?? null,
    );
  }

  if (existingCustomer) {
    const recovery = await reconcileIncomplete(stripe, existingCustomer);
    if (recovery.url) {
      return {
        mode: "recover",
        plan: existing?.plan ?? plan,
        url: recovery.url,
        message:
          "A previous subscription payment is still open. Complete it to keep that plan — a new subscription cannot start until it is paid or cancelled.",
      };
    }
    if (recovery.blocked) {
      return openPortal(
        stripe,
        existingCustomer,
        baseUrl,
        existing?.plan ?? "free",
        plan,
        existing?.stripe_subscription_id ?? null,
      );
    }

    if (existing?.status === "incomplete") {
      await store.upsertSubscription({
        ...existing,
        plan: "free",
        status: "canceled",
        updated_at: now.toISOString(),
      });
    }
  }

  const locked = await store.acquireCheckoutLock(user.id, CHECKOUT_LOCK_TTL_SECONDS);
  if (!locked) {
    throw new ServiceError(
      "checkout_in_progress",
      "A checkout is already being created. Try again in a moment.",
      409,
    );
  }

  try {
    let customerId = existingCustomer;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: { userId: user.id },
      });
      customerId = customer.id;
      await store.setStripeCustomer(user.id, customerId);
    }

    // The lock serialises session creation, not payment completion. A payment
    // for an earlier attempt can land between the pre-lock reconciliation and
    // this point, so re-check live subscriptions immediately before opening a
    // new one. Two live subscriptions must never be created.
    let liveUnderLock: Stripe.Subscription[];
    try {
      liveUnderLock = await listLiveSubscriptions(stripe, customerId);
    } catch (error) {
      console.error("[tact] could not verify live subscriptions before checkout", error);
      throw new ServiceError(
        "checkout_unavailable",
        "Checkout is unavailable right now. Try again in a minute.",
        503,
      );
    }
    if (liveUnderLock.length > 0) {
      throw new ServiceError(
        "subscription_exists",
        "A subscription just became active on this account. Refresh the dashboard; if you were charged unexpectedly, contact support.",
        409,
      );
    }

    const open: Stripe.Checkout.Session[] = [];
    try {
      let startingAfter: string | undefined;
      for (;;) {
        const result = await stripe.checkout.sessions.list({
          customer: customerId,
          status: "open",
          limit: 100,
          ...(startingAfter ? { starting_after: startingAfter } : {}),
        });
        open.push(...result.data);
        if (!result.has_more || result.data.length === 0) break;
        startingAfter = result.data[result.data.length - 1].id;
      }
    } catch (error) {
      console.error("[tact] could not list open checkout sessions", error);
      throw new ServiceError(
        "checkout_unavailable",
        "Checkout is unavailable right now. Try again in a minute.",
        503,
      );
    }

    const samePlan = open.find((session) => session.metadata?.plan === plan && session.url);
    if (samePlan?.url) {
      return { mode: "checkout", plan, url: samePlan.url };
    }

    for (const session of open) {
      try {
        await stripe.checkout.sessions.expire(session.id);
      } catch (error) {
        // A second open session for another plan could be completed beside this
        // one. Block instead of risking two live subscriptions.
        console.error("[tact] could not expire an open checkout session", error);
        throw new ServiceError(
          "checkout_in_progress",
          "Another checkout is already open. Finish or cancel it, then try again.",
          409,
        );
      }
    }

    const sessionParams: Stripe.Checkout.SessionCreateParams = {
      mode: "subscription",
      customer: customerId,
      client_reference_id: user.id,
      line_items: [{ price: priceId, quantity: 1 }],
      allow_promotion_codes: true,
      billing_address_collection: "auto",
      success_url: `${baseUrl}/dashboard?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/pricing?checkout=cancelled`,
      metadata: { userId: user.id, plan },
      subscription_data: { metadata: { userId: user.id, plan } },
    };
    // The plan is part of the key: Stripe rejects a key reused with other parameters,
    // so someone who opens Pro and then picks Builder inside the same minute needs a new one.
    const idempotencyKey = `tact-checkout-${user.id}-${plan}-${Math.floor(now.getTime() / 60_000)}`;
    let session = await stripe.checkout.sessions.create(sessionParams, { idempotencyKey });

    if (session.status === "expired") {
      // The replay of an attempt that expired inside this idempotency bucket.
      session = await stripe.checkout.sessions.create(sessionParams, {
        idempotencyKey: `${idempotencyKey}-${now.getTime()}-${Math.floor(Math.random() * 1_000_000)}`,
      });
    }

    if (!session.url) {
      throw new ServiceError("checkout_failed", "Stripe did not return a checkout URL. Try again.", 502);
    }
    if (session.status === "complete") {
      // An idempotent replay of a just-completed session. Do not open another one.
      throw new ServiceError(
        "checkout_completed",
        "That checkout was just completed. Refresh the dashboard in a moment; if your plan has not updated, contact support.",
        409,
      );
    }
    const rawSessionPlan = session.metadata?.plan;
    if (rawSessionPlan !== undefined) {
      if (!isPlan(rawSessionPlan)) {
        throw new ServiceError("checkout_failed", "Stripe returned an invalid checkout session.", 502);
      }
      if (rawSessionPlan !== plan) {
        throw new ServiceError(
          "checkout_in_progress",
          `A checkout for ${planLabel(rawSessionPlan)} is already open. Finish or cancel it before choosing another plan.`,
          409,
        );
      }
    }

    return { mode: "checkout", plan, url: session.url };
  } finally {
    await store.releaseCheckoutLock(user.id).catch((error) => {
      console.error("[tact] could not release checkout lock", error);
    });
  }
}
