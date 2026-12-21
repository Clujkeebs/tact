import { installDashboard } from "@/lib/install-client";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/constants";
import { verifySessionValueEdge } from "@/lib/auth/session-edge";
import { sessionSecret } from "@/lib/env";
import { logSuppressed } from "@/lib/suppressed";

/**
 * Edge middleware, not a Node `proxy.ts`: Cloudflare Workers (Freebuff Sites)
 * only run Edge middleware reliably, and Vercel runs either.
 *
 * Reject a missing, forged or expired session before the dashboard (or the
 * operator's /admin) starts
 * streaming. Without this, the App Router's loading boundary commits a 200 and
 * the page's redirect arrives as a meta refresh. The page still verifies that
 * the user exists; this is the fast path, not a replacement for that check.
 */
export async function middleware(request: NextRequest) {
  let signedIn = false;
  try {
    signedIn = await verifySessionValueEdge(request.cookies.get(SESSION_COOKIE)?.value, sessionSecret());
  } catch (error) {
    // A missing AUTH_SECRET must not turn the dashboard into a 500; fail closed.
    logSuppressed("session check", error);
    signedIn = false;
  }
  if (signedIn) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  const clients = request.nextUrl.searchParams.getAll("client");
  const path = request.nextUrl.pathname;
  url.searchParams.set("next", path === "/dashboard" && clients.length === 1 ? installDashboard(clients[0]) : path);
  return NextResponse.redirect(url, 307);
}

export const config = {
  matcher: ["/dashboard", "/dashboard/connections", "/admin", "/studio", "/studio/:path*"],
};
