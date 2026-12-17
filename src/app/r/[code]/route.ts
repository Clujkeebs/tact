import { NextResponse } from "next/server";
import { appUrl } from "@/lib/env";
import { isReferralCode, REFERRAL_COOKIE, REFERRAL_COOKIE_MAX_AGE } from "@/lib/referrals";

export const runtime = "nodejs";

/** A referral link: remember the code for 30 days and send the visitor to the home page. */
export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toLowerCase();
  const response = NextResponse.redirect(`${appUrl()}/?ref=1`, 307);
  if (isReferralCode(code)) {
    response.cookies.set(REFERRAL_COOKIE, code, {
      maxAge: REFERRAL_COOKIE_MAX_AGE,
      httpOnly: true,
      sameSite: "lax",
      secure: appUrl().startsWith("https://"),
      path: "/",
    });
  }
  return response;
}
