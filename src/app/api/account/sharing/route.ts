import { clientIp, errorResponse, isSameOrigin, json, readJsonObject } from "@/lib/api/http";
import { setSharing, sharingEnabled } from "@/lib/agent/commons";
import { getSessionUser } from "@/lib/auth/server";
import { AuthError, ValidationError } from "@/lib/errors";
import { checkRateLimit } from "@/lib/ratelimit";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Shared lessons: whether this account contributes scrubbed lessons and sees ones other accounts found. */
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in first.", 401, "unauthorized");
    return json({ ok: true, sharing: await sharingEnabled(getStore(), user.id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const bucket = checkRateLimit(`account-sharing:${clientIp(request)}`, 30, 60_000);
    if (!bucket.allowed) {
      return json({ ok: false, error: { code: "rate_limited", message: "Too many requests." } }, 429, {
        "Retry-After": String(bucket.retryAfterSeconds),
      });
    }
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in first.", 401, "unauthorized");
    const body = await readJsonObject(request, 2_000);
    if (typeof body.sharing !== "boolean") throw new ValidationError("sharing must be true or false.", []);
    await setSharing(getStore(), user.id, body.sharing);
    return json({ ok: true, sharing: body.sharing });
  } catch (error) {
    return errorResponse(error);
  }
}
