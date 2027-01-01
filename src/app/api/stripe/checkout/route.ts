import { errorResponse, isSameOrigin, json, preflight, readJsonObject } from "@/lib/api/http";
import { isGuest } from "@/lib/auth/guest";
import { getSessionUser } from "@/lib/auth/server";
import { runCheckoutFlow, type BillingStripe } from "@/lib/billing/checkout-flow";
import { getStripe, priceIdForPlan } from "@/lib/billing/stripe";
import { appUrl, stripeReadiness } from "@/lib/env";
import { AuthError, ServiceError, ValidationError } from "@/lib/errors";
import { forSale, isPlan } from "@/lib/plans";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Create a Stripe Checkout session, recover an unfinished one, or change plan. */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in to subscribe.");
    // Receipts and renewals need an address. The button sends a 401 to /login, which asks a guest for one and comes back.
    if (isGuest(user.email)) throw new AuthError("Add your email to subscribe.");

    const stripe = getStripe();
    const readiness = stripeReadiness();
    if (!stripe || !readiness.ready) {
      throw new ServiceError(
        "billing_unconfigured",
        `Billing is not fully configured on this deployment. Missing ${readiness.missing.join(", ")}.`,
        503,
      );
    }

    const body = await readJsonObject(request);
    const plan = isPlan(body.plan) ? body.plan : null;
    const priceId = plan ? priceIdForPlan(plan) : null;
    if (!plan || plan === "free" || !priceId) {
      throw new ValidationError(
        'plan must be "pro" or "builder", and its Stripe price id must be set in the environment.',
        [],
      );
    }

    if (!forSale(plan)) throw new ValidationError("This plan is no longer sold. Builder is the one to choose.", []);

    const result = await runCheckoutFlow({
      store: getStore(),
      stripe: stripe as unknown as BillingStripe,
      user,
      plan,
      priceId,
      baseUrl: appUrl(),
    });

    return json({ ok: true, ...result });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function OPTIONS() {
  return preflight();
}
