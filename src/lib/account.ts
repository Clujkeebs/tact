import type { Plan, SubscriptionRecord, UserRecord } from "./types";
import type { Store } from "./store/types";
import { isAdmin } from "./leads";
import { getStore } from "./store";

/**
 * Account resolution: which plan is this user on, right now.
 *
 * `past_due` keeps access while Stripe retries the card — churn from a failed
 * retry is worse than a few days of free service. `canceled`/`unpaid` fall back
 * to free immediately because Stripe only emits those once access should end.
 */
export function planForSubscription(subscription: SubscriptionRecord | null): Plan {
  if (!subscription) return "free";
  if (subscription.status === "active" || subscription.status === "trialing") {
    return subscription.plan;
  }
  if (subscription.status === "past_due") return subscription.plan;
  return "free";
}

export interface Account {
  user: UserRecord;
  subscription: SubscriptionRecord | null;
  plan: Plan;
  /** Operator account: top plan, no monthly cap, higher Studio limits. */
  admin: boolean;
  giftUntil?: string;
}

export async function loadAccount(store: Store, user: UserRecord): Promise<Account> {
  const subscription = await store.getSubscription(user.id);
  const admin = isAdmin(user.email);
  const plan = admin ? "builder" : planForSubscription(subscription);
  if (!user.deleted_at && plan === "free" && user.proGiftUntil && Date.parse(user.proGiftUntil) > Date.now()) {
    return { user, subscription, plan: "pro", admin, giftUntil: user.proGiftUntil };
  }
  return { user, subscription, plan, admin };
}

/** UI entry point: owns the store lookup so pages never import the DB layer. */
export async function loadCurrentAccount(user: UserRecord): Promise<Account> {
  return loadAccount(getStore(), user);
}
