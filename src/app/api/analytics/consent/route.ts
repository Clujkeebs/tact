import { cookies } from "next/headers";
import { program, ticket } from "@/lib/partners/config";
import { clientIp, errorResponse, isSameOrigin, json, readJsonObject } from "@/lib/api/http";
import { consentCookie } from "@/lib/analytics";
import { persistConsent } from "@/lib/analytics/server";
import { getSessionUser } from "@/lib/auth/server";
import { AuthError, ValidationError } from "@/lib/errors";
import { checkRateLimit } from "@/lib/ratelimit";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Save the analytics choice. The cookie is what gates browser events; the
 * account flag is what gates server-side events for signed-in users, because an
 * agent calling the API carries no browser cookie.
 */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");

    const bucket = checkRateLimit(`analytics-consent:${clientIp(request)}`, 30, 60_000);
    if (!bucket.allowed) {
      return json({ ok: false, error: { code: "rate_limited", message: "Too many requests." } }, 429, {
        "Retry-After": String(bucket.retryAfterSeconds),
      });
    }

    const body = await readJsonObject(request, 2_000);
    if (typeof body.granted !== "boolean") {
      throw new ValidationError('granted must be true or false.', []);
    }

    const user = await getSessionUser();
    if (!body.granted && program() && request.headers.get("cookie")?.includes(ticket + "=")) {
      (await cookies()).delete(ticket);
    }
    if (user) await persistConsent(getStore(), user.id, body.granted);

    return json(
      { ok: true, granted: body.granted },
      200,
      { "Set-Cookie": consentCookie(body.granted, new URL(request.url).protocol === "https:") },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
