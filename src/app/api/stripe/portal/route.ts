import { errorResponse, isSameOrigin, json, preflight } from "@/lib/api/http";
import { getSessionUser } from "@/lib/auth/server";
import { openBillingPortal } from "@/lib/billing/checkout-flow";
import { getStripe } from "@/lib/billing/stripe";
import { appUrl } from "@/lib/env";
import { AuthError, ServiceError, ValidationError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Stripe Customer Portal: update card, view invoices, cancel. */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in to manage billing.");

    const stripe = getStripe();
    if (!stripe) {
      throw new ServiceError("billing_unconfigured", "Billing is not configured on this deployment.", 503);
    }
    if (!user.stripe_customer_id) {
      throw new ValidationError(
        "This account has no Stripe customer yet. Choose a paid plan first, then the portal opens.",
        [],
      );
    }

    // One owner for expiry + creation, shared with the checkout flow: a Checkout
    // session left open must never be completed after a portal plan change.
    const url = await openBillingPortal({
      stripe,
      customerId: user.stripe_customer_id,
      baseUrl: appUrl(),
    });
    return json({ ok: true, url });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function OPTIONS() {
  return preflight();
}
