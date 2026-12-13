import { clientIp, json, preflight } from "@/lib/api/http";
import { sessionSecret } from "@/lib/env";
import { OAuthError, registerClient } from "@/lib/oauth";
import { checkRateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dynamic client registration (RFC 7591). Stateless: the client_id carries the signed registration. */
export async function POST(request: Request) {
  const rate = checkRateLimit(`oauth-register:${clientIp(request)}`, 30, 60 * 60_000);
  if (!rate.allowed) {
    return json({ error: "too_many_requests", error_description: "Too many registrations. Try again later." }, 429, {
      "Retry-After": String(rate.retryAfterSeconds),
    });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_client_metadata", error_description: "Send a JSON body." }, 400);
  }
  try {
    return json(registerClient(body, sessionSecret()), 201, { "Cache-Control": "no-store" });
  } catch (error) {
    if (error instanceof OAuthError) return json({ error: error.code, error_description: error.message }, error.status);
    throw error;
  }
}

export async function OPTIONS() {
  return preflight();
}
