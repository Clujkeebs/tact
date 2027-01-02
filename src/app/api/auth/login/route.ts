import { consumeTicket } from "@/lib/partners/attribution";
import { readAcquisitionCookie } from "@/lib/acquisition";
import { noteSignup } from "@/lib/growth/account";
import { growthOpen } from "@/lib/growth/offer";
import { listGrants } from "@/lib/oauth";
import { activateIfDue, guestReferralKey, markReferralUsed, readReferralCookie, recordReferral } from "@/lib/referrals";
import { currentPeriod } from "@/lib/usage";
import { channelOf, recordChannelSignup } from "@/lib/channels";
import { clientIp, errorResponse, isSameOrigin, json, readJsonObject } from "@/lib/api/http";
import { parseConsentCookie } from "@/lib/analytics";
import { recordSignup } from "@/lib/analytics/server";
import { verifyAccessCode } from "@/lib/auth/access";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";
import { isGuest, isGuestDomain, readKeepToken } from "@/lib/auth/guest";
import { getSessionUser, setSessionCookie } from "@/lib/auth/server";
import { requestEmailCode, verifyEmailCode } from "@/lib/auth/supabase";
import { authMode, sessionSecret } from "@/lib/env";
import { AuthError, RateLimitError, ServiceError, ValidationError } from "@/lib/errors";
import { checkRateLimit } from "@/lib/ratelimit";
import { getStore } from "@/lib/store";
import { supportEmail } from "@/lib/support";
import type { UserRecord } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

type Store = Awaited<ReturnType<typeof getStore>>;

/** The source label the login form sent from page memory (see lib/via), per request. */
const viaOf = new WeakMap<Request, string>();

function cleanVia(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const parts = value.toLowerCase().split("/").map((part) => part.trim().replace(/[^a-z0-9._-]+/g, "-").slice(0, 40)).filter(Boolean).slice(0, 3);
  return parts.length > 0 ? parts.join(" / ") : null;
}

/** Create or reuse the account, set its session and record the signup once. */
async function finishSignIn(store: Store, request: Request, email: string, id?: string) {
  const existing = await store.getUserByEmail(email);
  const user = await store.upsertUser(id ? { email, id } : { email });
  await startSession(store, request, user, !existing);
}

async function guestReferral(store: Store, userId: string): Promise<string | null> {
  const key = guestReferralKey(userId);
  const held = (await store.cacheGet(key))?.output as { code?: unknown } | null | undefined;
  if (!held) return null;
  await store.cacheDelete(key);
  return typeof held.code === "string" ? held.code : null;
}

async function startSession(store: Store, request: Request, user: UserRecord, created: boolean) {
  await setSessionCookie(user.id);
  try {
    await consumeTicket(request, user.id, created);
  } catch {
    console.warn("[tact] partner attribution unavailable");
  }
  // This browser has an account now, so a second one made here is not a friend of the first.
  if (growthOpen()) await markReferralUsed();
  // First touch only, and best effort: an attribution write must never fail a
  // sign-in. It is intentionally not gated on analytics consent — no identifier
  // is stored, only the campaign labels already in the URL (see /privacy).
  if (created) {
    let referred = false;
    let referrer: string | null = null;
    try {
      referrer = await recordReferral(store, user.id, readReferralCookie(request.headers.get("cookie")) ?? (await guestReferral(store, user.id)));
      // A guest may have used calls already, and the bonus is due from the first one.
      if (referrer && (await store.countBillableUsage(user.id, currentPeriod())) > 0) await activateIfDue(store, user.id, 1);
      referred = Boolean(referrer);
    } catch (error) {
      console.warn("[tact] referral write failed", error);
    }
    try {
      await noteSignup(store, { user, referrer, ip: clientIp(request) });
    } catch (error) {
      console.warn("[tact] invite not recorded", error);
    }
    const acquisition = readAcquisitionCookie(request.headers.get("cookie"));
    try {
      const via = viaOf.get(request);
      await recordChannelSignup(store, !referred && !acquisition && via ? via : channelOf(acquisition, referred));
    } catch (error) {
      console.warn("[tact] channel count failed", error);
    }
    if (acquisition) {
      try {
        await store.recordAcquisition(user.id, acquisition);
      } catch (error) {
        console.warn("[tact] campaign attribution write failed", error);
      }
    }
  }
  await recordSignup(store, {
    user,
    created,
    consent: parseConsentCookie(request.headers.get("cookie")),
  });
}

const WRONG_PASSWORD = {
  ok: false,
  error: { code: "invalid_password", message: "That email and password do not match." },
} as const;

/** The guest account this request may add an email to: the one in a keep link, else the one this browser is using. */
async function guestOf(store: Store, keep: unknown): Promise<UserRecord | null> {
  if (keep !== undefined) {
    const id = readKeepToken(keep, sessionSecret());
    const user = id ? await store.getUserById(id) : null;
    if (!user || user.deleted_at || !isGuest(user.email)) {
      throw new ValidationError("This link has expired or was already used. Ask your agent for a new one, or sign in with your email.", []);
    }
    return user;
  }
  const user = await getSessionUser();
  return user && isGuest(user.email) ? user : null;
}

/** What already reaches the guest a link is for. The person adding an email sees it first, because the link may not be their own. */
async function connectedTo(store: Store, keep: unknown): Promise<string[]> {
  const guest = await guestOf(store, keep);
  if (!guest) return [];
  const [apps, keys] = await Promise.all([listGrants(store, guest.id), store.listApiKeys(guest.id)]);
  return [...apps.map((app) => app.client_name.slice(0, 60)), ...(keys.some((key) => !key.revoked_at) ? ["an API key"] : [])].slice(0, 6);
}

/**
 * Password sign-in for plain-Postgres deployments: the second step either
 * creates the account with this password or checks it against the stored one.
 */
async function passwordSignIn(
  store: Store,
  request: Request,
  email: string,
  password: string,
  account: UserRecord | null,
  keep: unknown,
) {
  if (account) {
    const digest = await store.getPasswordHash(account.id);
    if (!digest) {
      // Created under another sign-in mode. Setting a password here would let
      // whoever asks first take the account over.
      return json(
        {
          ok: false,
          error: {
            code: "password_not_set",
            message: `This account has no password yet. Email ${supportEmail()} from this address to set one.`,
          },
        },
        403,
      );
    }
    if (!(await verifyPassword(password, digest))) return json(WRONG_PASSWORD, 400);
    await startSession(store, request, account, false);
    return json({ ok: true, mode: "password", step: "done", next: "/dashboard" });
  }

  const problem = passwordProblem(password);
  if (problem) {
    return json({ ok: false, error: { code: "weak_password", message: problem } }, 400);
  }
  const guest = await guestOf(store, keep);
  if (guest) {
    const kept = await store.claimGuest(guest.id, { email, hash: await hashPassword(password) });
    if (!kept) return json(WRONG_PASSWORD, 400);
    await startSession(store, request, kept, true);
    return json({ ok: true, mode: "password", step: "done", next: "/dashboard", created: true, kept: true });
  }
  const user = await store.upsertUser({ email });
  if (!(await store.setPasswordHashIfUnset(user.id, await hashPassword(password)))) {
    // A simultaneous sign-up for the same address won; its password is the one.
    const digest = await store.getPasswordHash(user.id);
    if (!digest || !(await verifyPassword(password, digest))) return json(WRONG_PASSWORD, 400);
    await startSession(store, request, user, false);
    return json({ ok: true, mode: "password", step: "done", next: "/dashboard" });
  }
  await startSession(store, request, user, true);
  return json({ ok: true, mode: "password", step: "done", next: "/dashboard", created: true });
}

/**
 * Login in two steps, one endpoint:
 *   { email }              → sends a one-time code (Supabase), asks for the shared
 *                            preview code (access), asks for a password (password),
 *                            or signs in (dev mode)
 *   { email, code }        → verifies the code and sets the session cookie
 *   { email, password }    → signs in, or creates the account (password mode)
 */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const mode = authMode();
    if (mode === "unconfigured") {
      throw new ServiceError(
        "auth_unconfigured",
        "Sign-in is not configured. Set DATABASE_URL (password sign-in) or NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, set TACT_ACCESS_CODE for a private preview, or run locally with dev auth.",
        503,
      );
    }

    // Fail early if the cookie secret is missing in production.
    sessionSecret();

    const body = await readJsonObject(request);
    const via = cleanVia(body.via);
    if (via) viaOf.set(request, via);
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!EMAIL_PATTERN.test(email)) throw new ValidationError("Enter a valid email address.", []);
    if (email.length > 254) throw new ValidationError("That email address is too long.", []);
    if (isGuestDomain(email)) throw new ValidationError("Enter your own email address.", []);

    const code = String(body.code ?? "").trim();
    // Never trimmed: leading and trailing spaces are part of a password.
    const password = typeof body.password === "string" ? body.password : "";
    const store = getStore();

    // A deleted account keeps a tombstone so the same address cannot silently
    // register again and inherit its billing history. Refuse before a code is
    // sent or an account is created; support can clear the marker.
    const account = await store.getUserByEmail(email);
    if (account?.deleted_at) {
      return json(
        {
          ok: false,
          error: {
            code: "account_deleted",
            message:
              "This account was deleted. Email support if you need it restored, or sign up with a different address.",
          },
        },
        403,
      );
    }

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
    if (mode === "password" && password) {
      const bucket = checkRateLimit(`login:password:${email}`, 10, 10 * 60_000);
      if (!bucket.allowed) {
        throw new RateLimitError(
          `Too many password attempts for this address. Retry in ${bucket.retryAfterSeconds}s.`,
          bucket.retryAfterSeconds,
        );
      }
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

    // A private preview account is unlocked by one shared, high-entropy code.
    // There is no email step: the first request only asks for the code, and the
    // second verifies it before creating the account and session.
    if (mode === "access") {
      if (!code) {
        return json({
          ok: true,
          mode,
          step: "code",
          message: "Enter the private access code for this site.",
        });
      }
      if (!verifyAccessCode(code)) {
        return json(
          { ok: false, error: { code: "invalid_code", message: "That access code is not valid." } },
          400,
        );
      }
      await finishSignIn(store, request, email);
      return json({ ok: true, mode, step: "done", next: "/dashboard" });
    }

    if (mode === "password") {
      if (!password) {
        return json({
          ok: true,
          mode,
          step: "password",
          existing: Boolean(account),
          ...(body.keep !== undefined && !account ? { connected: await connectedTo(store, body.keep) } : {}),
          message: account
            ? "Enter your password."
            : "New here? Choose a password (10+ characters) to create your account.",
        });
      }
      return await passwordSignIn(store, request, email, password, account, body.keep);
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
      await finishSignIn(store, request, verified.user.email, verified.user.id);
      return json({ ok: true, mode, step: "done", next: "/dashboard" });
    }

    // Dev mode: no email verification. Only reachable outside production unless
    // ALLOW_DEV_AUTH=true is set explicitly.
    const guest = account ? null : await guestOf(store, body.keep);
    const kept = guest && (await store.claimGuest(guest.id, { email, hash: null }));
    if (kept) await startSession(store, request, kept, true);
    else await finishSignIn(store, request, email);
    return json({ ok: true, mode: "dev", step: "done", next: "/dashboard" });
  } catch (error) {
    return errorResponse(error);
  }
}
