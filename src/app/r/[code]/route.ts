import { NextResponse } from "next/server";
import { clientIp } from "@/lib/api/http";
import { verifySessionValue, SESSION_COOKIE } from "@/lib/auth/session";
import { appUrl, sessionSecret } from "@/lib/env";
import { countOpened } from "@/lib/growth/account";
import { growthOpen } from "@/lib/growth/offer";
import { isReferralCode, REFERRAL_COOKIE, referralCookieOptions, referralOwner, referralUsed } from "@/lib/referrals";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";

/** Whether this browser is signed in. An account holder who opens a link is not a new friend. */
function signedIn(cookieHeader: string | null): boolean {
  const value = cookieHeader?.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`))?.[1];
  return !!value && verifySessionValue(value, sessionSecret()) !== null;
}

/**
 * A referral link: remember the code for 30 days and send the visitor to the home page, or, while the invite offer
 * is open, to the page that says what the friend gets. That page's button comes back here with ?start=1, so the code
 * is remembered even when the page was opened by its own address.
 */
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toLowerCase();
  const valid = isReferralCode(code);
  if (valid && growthOpen()) return invited(request, code);
  const response = NextResponse.redirect(`${appUrl()}/?ref=1`, 307);
  if (valid) response.cookies.set(REFERRAL_COOKIE, code, referralCookieOptions());
  return response;
}

async function invited(request: Request, code: string) {
  const store = getStore();
  // A store that is down must not cost a visitor the way in.
  const known = await referralOwner(store, code).catch(() => code);
  const start = new URL(request.url).searchParams.get("start") === "1";
  const cookie = request.headers.get("cookie");
  const target = !known ? "/?ref=1" : start ? "/login?mode=signup&next=/dashboard" : `/invite/${code}`;
  const response = NextResponse.redirect(`${appUrl()}${target}`, 307);
  if (!known) return response;
  if (signedIn(cookie)) response.cookies.set(REFERRAL_COOKIE, "used", referralCookieOptions());
  else if (!referralUsed(cookie)) response.cookies.set(REFERRAL_COOKIE, code, referralCookieOptions());
  if (!start) await countOpened(store, code, clientIp(request), request.headers.get("user-agent"));
  return response;
}
