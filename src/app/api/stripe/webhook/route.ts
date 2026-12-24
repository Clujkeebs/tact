import { program } from "@/lib/partners/config";
import { partnerTx } from "@/lib/partners/store";
import { captureInvoice, events } from "@/lib/partners/invoices";
import { json } from "@/lib/api/http";
import { constructStripeEvent, handleStripeEvent } from "@/lib/billing/webhook";
import { getStripe } from "@/lib/billing/stripe";
import { stripeConfig } from "@/lib/env";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Stripe webhook.
 *
 * Signature verification uses the raw request text — never a parsed body, because
 * re-serialising changes the bytes and breaks the HMAC. Returns 400 on bad
 * signatures so Stripe retries with a valid one, and 200 for unhandled event
 * types so it stops retrying.
 */
export async function POST(request: Request) {
  const config = stripeConfig();
  const stripe = getStripe();
  if (!config || !stripe) {
    return json(
      { ok: false, error: { code: "billing_unconfigured", message: "Stripe is not configured." } },
      503,
    );
  }
  if (!config.webhookSecret) {
    return json(
      {
        ok: false,
        error: { code: "webhook_secret_missing", message: "STRIPE_WEBHOOK_SECRET is not set." },
      },
      503,
    );
  }

  const payload = await request.text();
  const signature = request.headers.get("stripe-signature");

  let event;
  try {
    event = constructStripeEvent(payload, signature, {
      secret: config.webhookSecret,
      stripe,
    });
  } catch (error) {
    console.warn("[tact] Stripe signature rejected:", (error as Error).message);
    return json(
      { ok: false, error: { code: "invalid_signature", message: (error as Error).message } },
      400,
    );
  }

  try {
    const outcome = await handleStripeEvent(event, getStore());
    // Billing commits first. A redelivery must still reach the independent
    // affiliate ledger if its previous transaction failed.
    const policy = program();
    if (policy && events.includes(event.type)) {
      try {
        await partnerTx(sql => captureInvoice(sql, policy, event));
      } catch {
        return json({ ok: false, error: { code: "partner_retry" } }, 500);
      }
    }
    return json({ ok: true, received: true, action: outcome.action });
  } catch (error) {
    console.error("[tact] Stripe webhook handler failed", error);
    // 500 makes Stripe retry with exponential backoff.
    return json({ ok: false, error: { code: "webhook_failed", message: "Handler failed." } }, 500);
  }
}
