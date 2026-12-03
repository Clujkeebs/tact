import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/constants";
import { verifySessionValue } from "@/lib/auth/session";
import { sessionSecret } from "@/lib/env";
import { logSuppressed } from "@/lib/suppressed";

/**
 * Reject a missing, forged or expired session before the dashboard page starts
 * streaming. Without this, the App Router's loading boundary commits a 200 and
 * the page's redirect arrives as a meta refresh. The page still verifies that
 * the user exists; this is the fast path, not a replacement for that check.
 */
export function proxy(request: NextRequest) {
  let signedIn = false;
  try {
    signedIn = Boolean(
      verifySessionValue(request.cookies.get(SESSION_COOKIE)?.value, sessionSecret()),
    );
  } catch (error) {
    // A missing AUTH_SECRET must not turn the dashboard into a 500; fail closed.
    logSuppressed("dashboard session check", error);
    signedIn = false;
  }
  if (signedIn) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  url.searchParams.set("next", "/dashboard");
  return NextResponse.redirect(url, 307);
}

export const config = {
  matcher: ["/dashboard"],
};
