import { loadAccount } from "@/lib/account";
import { clientIp, errorResponse, isSameOrigin, readJsonObject } from "@/lib/api/http";
import { isClientEventName, parseConsentCookie, sanitizeProperties } from "@/lib/analytics";
import { recordEvent } from "@/lib/analytics/server";
import { getSessionUser } from "@/lib/auth/server";
import { AuthError, ValidationError } from "@/lib/errors";
import { checkRateLimit } from "@/lib/ratelimit";
import { getStore } from "@/lib/store";
import type { Plan } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CONTENT = { "Cache-Control": "no-store" };

/**
 * Browser funnel events: upgrade_click and upgrade_success only.
 *
 * Signup and first_api_call are recorded server-side from the account, so a
 * forged browser request cannot inflate the numbers a visitor cares about most.
 * Without the consent cookie this endpoint records nothing, even if a client
 * calls it directly.
 */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");

    const consent = parseConsentCookie(request.headers.get("cookie"));
    if (consent !== "granted") {
      return new Response(null, { status: 204, headers: NO_CONTENT });
    }

    const bucket = checkRateLimit(`analytics-events:${clientIp(request)}`, 60, 60_000);
    if (!bucket.allowed) {
      return new Response(null, {
        status: 429,
        headers: { ...NO_CONTENT, "Retry-After": String(bucket.retryAfterSeconds) },
      });
    }

    const body = await readJsonObject(request, 4_000);
    if (!isClientEventName(body.name)) {
      throw new ValidationError(
        'name must be "upgrade_click" or "upgrade_success".',
        [],
      );
    }
    const properties = sanitizeProperties(body.properties);
    if (!properties) {
      throw new ValidationError("properties must be a small flat object of primitives.", []);
    }

    const store = getStore();
    const user = await getSessionUser();
    // A success event is only meaningful for a signed-in account that is
    // actually paid. The dashboard already checks the plan, but this stops a
    // direct POST from a free or signed-out visitor polluting the funnel, and
    // the plan is read from the account rather than trusted from the payload.
    let successPlan: Plan | null = null;
    let eventProperties = properties;
    if (body.name === "upgrade_success") {
      if (!user) return new Response(null, { status: 204, headers: NO_CONTENT });
      const account = await loadAccount(store, user);
      // A gift, free time and the trial run at a paid plan's limits, and nobody bought anything.
      const bought = account.admin ? account.plan : account.paid_plan;
      if (bought === "free") return new Response(null, { status: 204, headers: NO_CONTENT });
      successPlan = bought;
      eventProperties = { plan: successPlan, signed_in: true };
    } else {
      // The pricing buttons choose a target plan. Ignore every other key so a
      // browser cannot stuff arbitrary data into the funnel.
      const plan = properties.plan;
      if (plan !== "pro" && plan !== "builder") {
        throw new ValidationError('upgrade_click properties must contain plan "pro" or "builder".', []);
      }
      eventProperties = { plan };
    }
    await recordEvent(store, {
      name: body.name,
      userId: user?.id ?? null,
      // Success is once per paid account; clicks can repeat.
      once: body.name === "upgrade_success",
      properties: eventProperties,
    });

    return new Response(null, { status: 204, headers: NO_CONTENT });
  } catch (error) {
    return errorResponse(error);
  }
}
