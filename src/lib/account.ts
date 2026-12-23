import type { Plan, SubscriptionRecord, UserRecord } from "./types";
import type { Store } from "./store/types";
import { isAdmin } from "./leads";
import { getStore } from "./store";
import { TRIAL_PLAN, trialFor, type Trial } from "./billing/trial";
import { growthStanding, type Standing } from "./growth/account";
import { FREE_TIME_PLAN } from "./growth/offer";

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
  /** A Pro gift from the owner, running now: when it ends. */
  giftUntil?: string;
  /** The 14-day trial, while it is switched on and the account has no live subscription. */
  trial?: Trial;
  /** Free time from an invite, while that offer is on and the account has some, running or waiting. */
  growth?: Standing;
  /** What the account pays for: `plan` without the trial and without free time. */
  paid_plan: Plan;
}

/**
 * The one place that decides the plan of an account. In order: an operator, a plan it pays for, a gift from the
 * owner, free time from an invite, the trial, Free. Free time never replaces a paid plan or a gift: it stands still
 * and waits until that ends.
 */
export async function loadAccount(store: Store, user: UserRecord): Promise<Account> {
  const subscription = await store.getSubscription(user.id);
  const admin = isAdmin(user.email);
  const paid = planForSubscription(subscription);
  const gift = !admin && !user.deleted_at && paid === "free" && user.proGiftUntil && Date.parse(user.proGiftUntil) > Date.now() ? user.proGiftUntil : null;
  const trial = admin || gift ? null : trialFor(user, subscription);
  const growth = admin
    ? null
    : await growthStanding(store, user, {
        covered: paid !== "free" || gift !== null,
        paying: paid !== "free" && subscription?.status === "active" && subscription.stripe_subscription_id ? paid : null,
        ended: subscription?.status === "canceled",
        ...(trial?.active ? { trialEnds: trial.ends_at } : {}),
      }).catch((error) => {
        // The account keeps the plan it has without the offer.
        console.warn("[tact] free time unavailable", error);
        return null;
      });
  const free = growth?.time?.active || growth?.by_friends;
  const plan = admin ? "builder" : paid !== "free" ? paid : gift ? "pro" : free ? FREE_TIME_PLAN : trial?.active ? TRIAL_PLAN : "free";
  return { user, subscription, plan, admin, paid_plan: paid, ...(gift ? { giftUntil: gift } : {}), ...(trial ? { trial } : {}), ...(growth ? { growth } : {}) };
}

/** UI entry point: owns the store lookup so pages never import the DB layer. */
export async function loadCurrentAccount(user: UserRecord): Promise<Account> {
  return loadAccount(getStore(), user);
}
