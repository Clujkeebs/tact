import { broker } from "@/lib/portable/broker";
import { appUrl } from "@/lib/env";
import { clearGrowth } from "@/lib/growth/account";
import { clearReferrals } from "@/lib/referrals";
import { clearAccountFromCommons } from "@/lib/agent/commons";
import { clearCheckpoints } from "@/lib/agent/context";
import { clearMissions } from "@/lib/agent/slash";
import { clearAsks } from "@/lib/agent/asks";
import { clearOwnerActions } from "@/lib/agent/owner-actions";
import { clearSessions } from "@/lib/agent/session";
import { clearJourney } from "@/lib/agent/journey";
import { clearAccountImprovement } from "@/lib/agent/improve";
import { clearDigests } from "@/lib/agent/digest";
import { clearMarketing } from "@/lib/agent/marketing";
import { clearInventory } from "@/lib/agent/inventory";
import { clearAccountSkillStats } from "@/lib/agent/learning";
import { withAccountLock } from "@/lib/agent/lock";
import { clearTraining } from "@/lib/agent/training";
import { clearMemory } from "@/lib/agent/memory";
import { clearRuns } from "@/lib/agent/run";
import { clearUserSkills } from "@/lib/agent/user-skills";
import { revokeGrants } from "@/lib/oauth";
import {
  AuthError,
  errorResponse,
  isSameOrigin,
  json,
  preflight,
  readJsonObject,
} from "@/lib/api/http";
import { clearSessionCookie, getSessionUser } from "@/lib/auth/server";
import { getStripe } from "@/lib/billing/stripe";
import { ServiceError, ValidationError } from "@/lib/errors";
import { getStore } from "@/lib/store";
import { logSuppressed } from "@/lib/suppressed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Self-serve account deletion.
 *
 * A signed-in user deletes their own account by sending their email as
 * `confirm_email`: the same two-step confirmation the dashboard uses to rotate
 * a key, so a stray click cannot destroy an account.
 *
 * Order matters:
 *   1. Cancel the Stripe subscription (only when Stripe is configured). A
 *      deletion that leaves a live subscription would keep invoicing someone who
 *      can no longer sign in, so a real cancellation failure aborts the whole
 *      request with 502 instead of half-deleting.
 *   2. Remove the data through the store: keys are revoked and deleted, usage and
 *      subscription rows go, analytics counters stay without the account link.
 *   3. Leave a tombstone row so the address cannot silently register again, then
 *      clear the session cookie.
 *
 * Without Stripe configured the same request completes cleanly: there is no
 * customer and no subscription to cancel.
 */

function isMissingResource(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: string }).code === "resource_missing"
  );
}

export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in to delete your account.");

    const body = await readJsonObject(request);
    const confirmation = String(body.confirm_email ?? "").trim().toLowerCase();
    if (!confirmation) {
      throw new ValidationError(
        "Deletion needs confirmation. Send the account email as `confirm_email`.",
        [],
      );
    }
    if (confirmation !== user.email.trim().toLowerCase()) {
      throw new ValidationError(
        "The confirmation does not match the signed-in email. Nothing was deleted.",
        [],
      );
    }

    const store = getStore();
    const stripe = getStripe();
    const subscription = await store.getSubscription(user.id);
    let subscriptionCanceled = false;

    if (stripe && subscription?.stripe_subscription_id) {
      try {
        // Immediate, not at period end: the account and its access are going away.
        await stripe.subscriptions.cancel(subscription.stripe_subscription_id);
        subscriptionCanceled = true;
      } catch (error) {
        // Already cancelled in Stripe: nothing left that can raise an invoice.
        if (!isMissingResource(error)) {
          console.error("[tact] account deletion could not cancel the subscription", error);
          throw new ServiceError(
            "subscription_cancel_failed",
            "The subscription could not be cancelled, so the account was not deleted. Try again, or email support and we will finish it for you.",
            502,
          );
        }
      }
    }

    if (stripe && user.stripe_customer_id) {
      // Keep the customer record for refunds and tax, but mark it so support can
      // see the account is gone.
      try {
        await stripe.customers.update(user.stripe_customer_id, {
          metadata: { tact_deleted_at: new Date().toISOString(), tact_account_id: user.id },
        });
      } catch (error) {
        logSuppressed("Stripe customer deletion marker", error);
      }
    }

    // What the account's agents wrote. The clearing waits its turn behind any write of theirs that is
    // still in flight in this process, so a finish that is half done lands before the clear, not after it.
    let skillsIncomplete = false;
    await withAccountLock(user.id, async () => {
      try {
        await clearCheckpoints(store, user.id);
      } catch (error) {
        logSuppressed("Checkpoint cleanup", error);
      }
      try {
        await clearMissions(store, user.id);
        await clearAsks(store, user.id);
        await clearOwnerActions(store, user.id);
        await clearSessions(store, user.id);
        await clearJourney(store, user.id);
      } catch (error) {
        logSuppressed("Mission cleanup", error);
      }
      try {
        await clearMemory(store, user.id);
      } catch (error) {
        logSuppressed("Memory cleanup", error);
      }
      // What the agent manager keeps for the account: its setup, run log, saved skills and its own skill counts.
      try {
        await clearInventory(store, user.id);
        await broker(store, user.id, appUrl()).revoke();
      } catch (error) {
        logSuppressed("Setup cleanup", error);
      }
      try {
        await clearRuns(store, user.id);
      } catch (error) {
        logSuppressed("Run log cleanup", error);
      }
      try {
        await clearUserSkills(store, user.id);
      } catch {
        // Preserve deletion intent and revoke access even if the skill store is unavailable.
        skillsIncomplete = true;
        console.warn("[tact] saved skill cleanup incomplete during account deletion");
      }
      try {
        await clearAccountSkillStats(store, user.id);
      } catch (error) {
        logSuppressed("Skill stats cleanup", error);
      }
      try {
        await clearAccountImprovement(store, user.id);
      } catch (error) {
        logSuppressed("Improvement counts cleanup", error);
      }
      try {
        await clearTraining(store, user.id);
      } catch (error) {
        logSuppressed("Training cleanup", error);
      }
      try {
        await clearDigests(store, user.id);
      } catch (error) {
        logSuppressed("Kept document cleanup", error);
      }
      try {
        await clearMarketing(store, user.id);
      } catch (error) {
        logSuppressed("Marketing plan cleanup", error);
      }
      try {
        await clearAccountFromCommons(store, user.id);
      } catch (error) {
        logSuppressed("Shared lessons cleanup", error);
      }
      try {
        await clearReferrals(store, user.id);
      } catch (error) {
        logSuppressed("Referral cleanup", error);
      }
      try {
        await clearGrowth(store, user.id);
      } catch (error) {
        logSuppressed("Invite cleanup", error);
      }
    });
    try {
      await revokeGrants(store, user.id);
    } catch (error) {
      logSuppressed("Connected app cleanup", error);
    }
    const result = await store.deleteAccount(user.id);
    // A call that was already past its key check when the clearing ran can have written behind it. It queued before
    // this, and the keys are gone now, so nothing can write after this second pass.
    await withAccountLock(user.id, async () => {
      await clearDigests(store, user.id);
      await clearMarketing(store, user.id);
    }).catch((error) => logSuppressed("Late write cleanup", error));
    await clearSessionCookie();

    const receipt = {
      deleted: result.deleted,
      revoked_keys: result.revokedKeys,
      subscription_canceled: subscriptionCanceled,
    };
    if (skillsIncomplete) {
      // Older dashboards treat any 2xx as complete. Never invite a replay.
      return json({
        ok: false,
        ...receipt,
        error: {
          code: "saved_skill_cleanup_incomplete",
          message: (result.deleted ? "Your account was deleted." : "Account deletion was not confirmed.") +
            " We could not confirm removal of your saved skills. Do not retry deletion. Contact the operator listed at /privacy for cleanup.",
        },
      }, 409);
    }
    return json({ ok: true, ...receipt });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function OPTIONS() {
  return preflight();
}
