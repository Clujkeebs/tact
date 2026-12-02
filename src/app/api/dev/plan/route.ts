import { errorResponse, isSameOrigin, json, readJson } from "@/lib/api/http";
import { getSessionUser } from "@/lib/auth/server";
import { authMode } from "@/lib/env";
import { AuthError, ServiceError, ValidationError } from "@/lib/errors";
import { isPlan } from "@/lib/plans";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Dev-only plan switch, so the dashboard and quota behaviour can be exercised
 * without real Stripe keys. Disabled whenever Supabase auth is configured or the
 * app runs in production without ALLOW_DEV_AUTH=true.
 */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    if (authMode() !== "dev") {
      throw new ServiceError("dev_only", "Plan switching is only available in local dev auth mode.", 403);
    }
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in first.");

    const body = (await readJson(request)) as { plan?: unknown };
    if (!isPlan(body.plan)) throw new ValidationError('plan must be "free", "pro" or "builder".', []);

    const store = getStore();
    const subscription = await store.upsertSubscription({
      user_id: user.id,
      plan: body.plan,
      status: body.plan === "free" ? "canceled" : "active",
      stripe_customer_id: user.stripe_customer_id,
      stripe_subscription_id: null,
      current_period_end: null,
      updated_at: new Date().toISOString(),
    });

    return json({ ok: true, plan: subscription.plan, dev: true });
  } catch (error) {
    return errorResponse(error);
  }
}
