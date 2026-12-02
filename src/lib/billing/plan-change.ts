import type { Plan, SubscriptionRecord, SubscriptionStatus } from "../types";
import { PLAN_ORDER } from "../plans";

/**
 * Decide what a plan change should do, without touching Stripe.
 *
 * - `checkout` — the account has no recoverable subscription: no row at all, or
 *   a terminal one (`canceled`, `incomplete_expired`). This is the only action
 *   that may create a new subscription.
 * - `recover` — an `incomplete` subscription still has an open invoice. Its
 *   payment must be collected or the subscription cancelled before a new one can
 *   start, otherwise a late payment can leave the account with two live
 *   subscriptions.
 * - `upgrade` — an active/trialing subscription moving to a higher plan. Swapping
 *   the price in place keeps exactly one subscription and is immediate.
 * - `portal` — same plan, a downgrade, a live status without a subscription id,
 *   or a subscription that needs payment attention. The portal owns those.
 *
 * The route only performs I/O for the action returned here; it may add a
 * Stripe-side check before checkout, but it must never turn `recover` or
 * `portal` into a checkout.
 */
export type PlanChangeAction = "checkout" | "recover" | "upgrade" | "portal";

export interface PlanChangeDecision {
  action: PlanChangeAction;
  reason: string;
}

export function decidePlanChange(
  existing: Pick<SubscriptionRecord, "plan" | "status" | "stripe_subscription_id"> | null,
  target: Plan,
): PlanChangeDecision {
  if (!existing) {
    return { action: "checkout", reason: "no subscription yet" };
  }

  switch (existing.status) {
    case "incomplete":
      // Stripe may still collect the open invoice. Creating a new Checkout here
      // is how an account ends up with two subscriptions.
      return {
        action: "recover",
        reason: "an incomplete payment must be completed or cancelled before another subscription starts",
      };

    case "incomplete_expired":
    case "canceled":
      return {
        action: "checkout",
        reason: `subscription status "${existing.status}" is terminal and cannot become live again`,
      };

    case "past_due":
    case "paused":
    case "unpaid":
      return {
        action: "portal",
        reason: `subscription is ${existing.status}; recover payment in the billing portal`,
      };

    case "active":
    case "trialing": {
      if (!existing.stripe_subscription_id) {
        return {
          action: "portal",
          reason: "a live status without a subscription id must be reconciled in the portal",
        };
      }
      if (existing.plan === target) {
        return { action: "portal", reason: "already on this plan" };
      }
      const from = PLAN_ORDER.indexOf(existing.plan);
      const to = PLAN_ORDER.indexOf(target);
      if (to > from) {
        return { action: "upgrade", reason: "higher plan: swap the price with proration" };
      }
      return { action: "portal", reason: "downgrades take effect through the billing portal" };
    }
  }

  // Unreachable for the SubscriptionStatus union; kept for defence in depth.
  return { action: "portal", reason: "unrecognized subscription status" };
}
