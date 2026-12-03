import { clientIp, errorResponse, isSameOrigin, json, readJson } from "@/lib/api/http";
import { parseConsentCookie } from "@/lib/analytics";
import { recordSignup } from "@/lib/analytics/server";
import { setSessionCookie } from "@/lib/auth/server";
import { requestEmailCode, verifyEmailCode } from "@/lib/auth/supabase";
import { authMode, sessionSecret } from "@/lib/env";
import { AuthError, RateLimitError, ServiceError, ValidationError } from "@/lib/errors";
import { checkRateLimit } from "@/lib/ratelimit";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

/**
 * Login in two steps, one endpoint:
 *   { email }              → sends a one-time code (Supabase mode) or signs in (dev mode)
 *   { email, code }        → verifies the code and sets the session cookie
 */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const mode = authMode();
    if (mode === "unconfigured") {
      throw new ServiceError(
        "auth_unconfigured",
        "Sign-in is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or run locally with dev auth.",
        503,
      );
    }

    // Fail early if the cookie secret is missing in production.
    sessionSecret();

    const body = (await readJson(request)) as { email?: unknown; code?: unknown };
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!EMAIL_PATTERN.test(email)) throw new ValidationError("Enter a valid email address.", []);

    const code = String(body.code ?? "").trim();
    const store = getStore();

    // Sign-in is unauthenticated: cap it per IP, and in real-auth mode cap code
    // sends and verification attempts per email so it cannot be used to bomb an
    // inbox or brute-force a short numeric code.
    const ipLimit = checkRateLimit(`login:ip:${clientIp(request)}`, mode === "dev" ? 30 : 10, 60_000);
    if (!ipLimit.allowed) {
      throw new RateLimitError(
        `Too many sign-in attempts. Retry in ${ipLimit.retryAfterSeconds}s.`,
        ipLimit.retryAfterSeconds,
      );
    }
    if (mode === "supabase") {
      const bucket = checkRateLimit(
        `login:${code ? "verify" : "send"}:${email}`,
        code ? 10 : 5,
        code ? 10 * 60_000 : 15 * 60_000,
      );
      if (!bucket.allowed) {
        throw new RateLimitError(
          code
            ? `Too many code attempts for this address. Retry in ${bucket.retryAfterSeconds}s.`
            : `We already sent several codes to this address. Retry in ${bucket.retryAfterSeconds}s.`,
          bucket.retryAfterSeconds,
        );
      }
    }

    if (mode === "supabase") {
      if (!code) {
        const sent = await requestEmailCode(email);
        if (!sent.ok) {
          return json({ ok: false, error: { code: "code_send_failed", message: sent.message } }, 400);
        }
        return json({
          ok: true,
          mode,
          step: "code",
          message: "We sent a sign-in code to your email. It expires in about an hour.",
        });
      }

      const verified = await verifyEmailCode(email, code);
      if (!verified.ok) {
        return json({ ok: false, error: { code: "invalid_code", message: verified.message } }, 400);
      }
      const existing = await store.getUserByEmail(verified.user.email);
      const user = await store.upsertUser({ email: verified.user.email, id: verified.user.id });
      await setSessionCookie(user.id);
      await recordSignup(store, {
        user,
        created: !existing,
        consent: parseConsentCookie(request.headers.get("cookie")),
      });
      return json({ ok: true, mode, step: "done", next: "/dashboard" });
    }

    // Dev mode: no email verification. Only reachable outside production unless
    // ALLOW_DEV_AUTH=true is set explicitly.
    const existing = await store.getUserByEmail(email);
    const user = await store.upsertUser({ email });
    await setSessionCookie(user.id);
    await recordSignup(store, {
      user,
      created: !existing,
      consent: parseConsentCookie(request.headers.get("cookie")),
    });
    return json({ ok: true, mode: "dev", step: "done", next: "/dashboard" });
  } catch (error) {
    return errorResponse(error);
  }
}
