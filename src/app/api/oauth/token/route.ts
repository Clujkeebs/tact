import { clientIp, json, preflight } from "@/lib/api/http";
import { sessionSecret } from "@/lib/env";
import { OAuthError, authenticateClient, exchangeCode, refreshTokens } from "@/lib/oauth";
import { checkRateLimit } from "@/lib/ratelimit";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store", Pragma: "no-cache" };

/** Token endpoint: authorization_code (with PKCE) and refresh_token, for public and secret-holding clients. */
export async function POST(request: Request) {
  const rate = checkRateLimit(`oauth-token:${clientIp(request)}`, 120, 60_000);
  if (!rate.allowed) {
    return json({ error: "slow_down", error_description: "Too many token requests." }, 429, {
      ...NO_STORE,
      "Retry-After": String(rate.retryAfterSeconds),
    });
  }

  let form: URLSearchParams;
  try {
    const type = request.headers.get("content-type") ?? "";
    if (type.includes("application/json")) {
      const body = (await request.json()) as Record<string, unknown>;
      form = new URLSearchParams(Object.entries(body).map(([name, value]) => [name, String(value)]));
    } else {
      form = new URLSearchParams(await request.text());
    }
  } catch {
    return json({ error: "invalid_request", error_description: "Unreadable request body." }, 400, NO_STORE);
  }

  try {
    form = authenticateClient(form, request.headers.get("authorization"), sessionSecret());
    const grantType = form.get("grant_type");
    if (grantType === "authorization_code") return json(await exchangeCode(getStore(), form, sessionSecret()), 200, NO_STORE);
    if (grantType === "refresh_token") return json(await refreshTokens(getStore(), form, sessionSecret()), 200, NO_STORE);
    return json({ error: "unsupported_grant_type", error_description: "Use authorization_code or refresh_token." }, 400, NO_STORE);
  } catch (error) {
    if (error instanceof OAuthError) return json({ error: error.code, error_description: error.message }, error.status, NO_STORE);
    console.error("[tact] oauth token failed", error);
    return json({ error: "server_error", error_description: "Could not issue a token. Try again." }, 500, NO_STORE);
  }
}

export async function OPTIONS() {
  return preflight();
}
