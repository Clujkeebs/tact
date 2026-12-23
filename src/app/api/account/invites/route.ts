import { clientIp, errorResponse, isSameOrigin, json, readJsonObject } from "@/lib/api/http";
import { getSessionUser } from "@/lib/auth/server";
import { AuthError, ServiceError, ValidationError } from "@/lib/errors";
import { setMentions } from "@/lib/growth/account";
import { growthState } from "@/lib/growth/offer";
import { checkRateLimit } from "@/lib/ratelimit";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Whether the agent may mention the account's invite link after a task that went well. */
export async function POST(request: Request) {
  try {
    // Before any other answer: while the offer is off there is nothing here.
    if (growthState() === "off") throw new ServiceError("not_available", "Invites are not open.", 404);
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const bucket = checkRateLimit(`account-invites:${clientIp(request)}`, 30, 60_000);
    if (!bucket.allowed) {
      return json({ ok: false, error: { code: "rate_limited", message: "Too many requests." } }, 429, { "Retry-After": String(bucket.retryAfterSeconds) });
    }
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in first.", 401, "unauthorized");
    const body = await readJsonObject(request, 2_000);
    if (typeof body.mentions !== "boolean") throw new ValidationError("mentions must be true or false.", []);
    if (!(await setMentions(getStore(), user.id, body.mentions))) throw new ServiceError("not_available", "Invites are not open.", 404);
    return json({ ok: true, mentions: body.mentions });
  } catch (error) {
    return errorResponse(error);
  }
}
