import { readAcquisitionCookie } from "@/lib/acquisition";
import { clientIp, errorResponse, isSameOrigin, json } from "@/lib/api/http";
import { GUESTS_PER_ADDRESS, GUESTS_PER_DAY, guestEmail } from "@/lib/auth/guest";
import { getSessionUser, setSessionCookie } from "@/lib/auth/server";
import { authMode, sessionSecret } from "@/lib/env";
import { AuthError, RateLimitError } from "@/lib/errors";
import { checkRateLimit } from "@/lib/ratelimit";
import { guestReferralKey, readReferralCookie, REFERRAL_COOKIE_MAX_AGE } from "@/lib/referrals";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAY = 86_400_000;

/** Start a free account with no email. It is counted as a signup when an email is added, not here. */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const mode = authMode();
    if (mode !== "password" && mode !== "dev") throw new AuthError("This site needs an email to sign in.", 403, "guests_closed");
    sessionSecret();
    // Two tabs, or a second press: keep the account this browser already has.
    if (await getSessionUser()) return json({ ok: true });
    for (const [key, limit] of [[`guest:ip:${clientIp(request)}`, GUESTS_PER_ADDRESS], ["guest:all", GUESTS_PER_DAY]] as const) {
      const rate = checkRateLimit(key, limit, DAY);
      if (!rate.allowed) throw new RateLimitError("No more guest accounts can be made from here today. Use your email instead. It is free too.", rate.retryAfterSeconds);
    }
    const store = getStore();
    const user = await store.upsertUser({ email: guestEmail() });
    await setSessionCookie(user.id, true);
    // The email may be added in another browser, which will not have these cookies.
    try {
      const code = readReferralCookie(request.headers.get("cookie"));
      if (code) await store.cacheSet({ key: guestReferralKey(user.id), tool: "referral", output: { code }, ttlSeconds: REFERRAL_COOKIE_MAX_AGE });
      const acquisition = readAcquisitionCookie(request.headers.get("cookie"));
      if (acquisition) await store.recordAcquisition(user.id, acquisition);
    } catch (error) {
      console.warn("[tact] guest source not recorded", error);
    }
    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
