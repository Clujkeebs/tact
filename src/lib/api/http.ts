import { ApiError, AuthError, RateLimitError, ValidationError } from "../errors";
import { extractApiKey, hashApiKey, looksLikeApiKey } from "../keys";
import { appUrl, keyPepper } from "../env";
import { planLimits } from "../plans";
import { logSuppressed } from "../suppressed";
import { checkRateLimit } from "../ratelimit";
import { UsageLimitError } from "../usage";
import type { Account } from "../account";
import { loadAccount } from "../account";
import type { Store } from "../store/types";
import type { ApiKeyRecord } from "../types";

/** CORS: the API is designed to be called from agents and from browsers. */
export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, X-Api-Key, MCP-Protocol-Version, Mcp-Session-Id",
  "Access-Control-Max-Age": "86400",
};

export function json(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS_HEADERS,
      ...headers,
    },
  });
}

export function preflight(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

/** Map any thrown error onto the documented error envelope. */
export function errorResponse(error: unknown): Response {
  if (error instanceof UsageLimitError) {
    return json(
      {
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          ...error.details,
        },
      },
      429,
      { "Retry-After": String(Math.max(1, Math.ceil((Date.parse(error.details.resets_at) - Date.now()) / 1000))) },
    );
  }
  if (error instanceof ValidationError) {
    return json(
      {
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          issues: error.issues,
        },
      },
      400,
    );
  }
  if (error instanceof RateLimitError) {
    return json(
      {
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          retry_after_seconds: error.retryAfterSeconds,
          ...(typeof error.details === "object" && error.details ? error.details : {}),
        },
      },
      429,
      { "Retry-After": String(error.retryAfterSeconds) },
    );
  }
  if (error instanceof ApiError) {
    return json(
      {
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
          retryable: error.retryable,
        },
      },
      error.status,
    );
  }
  console.error("[taste] unhandled API error", error);
  return json(
    {
      ok: false,
      error: {
        code: "internal_error",
        message: "Something went wrong on our side. Retry once; if it persists, contact support.",
        retryable: true,
      },
    },
    500,
  );
}

export interface AuthSuccess {
  ok: true;
  user: Account["user"];
  account: Account;
  key: ApiKeyRecord;
  rate: { limit: number; remaining: number; resetAt: number };
}

export type AuthResult = AuthSuccess | { ok: false; response: Response };

/**
 * Authenticate an API request with a bearer key.
 *
 * Order matters: cheap format check, then hash lookup, then revocation, then the
 * per-key rate limit. Quota is checked later, per tool, so cached hits still work
 * at the limit (they cost us nothing).
 */
export async function authenticateApiRequest(
  request: Request,
  store: Store,
  now: Date = new Date(),
): Promise<AuthResult> {
  const headers = request.headers;
  const plain = extractApiKey(headers);
  if (!plain) {
    return {
      ok: false,
      response: json(
        {
          ok: false,
          error: {
            code: "missing_api_key",
            message:
              "Missing API key. Send `Authorization: Bearer tsk_live_...`. Create a key at /dashboard.",
            retryable: false,
          },
        },
        401,
        { "WWW-Authenticate": 'Bearer realm="taste"' },
      ),
    };
  }
  if (!looksLikeApiKey(plain)) {
    return {
      ok: false,
      response: json(
        {
          ok: false,
          error: {
            code: "invalid_api_key",
            message: "That does not look like a Taste key. Keys start with `tsk_live_`.",
          },
        },
        401,
      ),
    };
  }

  let hash: string;
  try {
    hash = hashApiKey(plain, keyPepper());
  } catch {
    return {
      ok: false,
      response: json(
        { ok: false, error: { code: "server_misconfigured", message: "API key hashing is not configured." } },
        503,
      ),
    };
  }

  const key = await store.findApiKeyByHash(hash);
  if (!key) {
    return {
      ok: false,
      response: json(
        {
          ok: false,
          error: {
            code: "invalid_api_key",
            message: "Unknown API key. Rotate it from /dashboard if you lost the original.",
          },
        },
        401,
      ),
    };
  }
  if (key.revoked_at) {
    return {
      ok: false,
      response: json(
        {
          ok: false,
          error: {
            code: "revoked_api_key",
            message: "This API key was revoked. Create a new one at /dashboard.",
          },
        },
        401,
      ),
    };
  }

  const user = await store.getUserById(key.user_id);
  if (!user) {
    return {
      ok: false,
      response: json(
        { ok: false, error: { code: "invalid_api_key", message: "This key no longer has an account." } },
        401,
      ),
    };
  }

  const account = await loadAccount(store, user);
  // One owner for plan limits: PLANS, not a second hardcoded table here.
  const rate = checkRateLimit(
    `key:${key.id}`,
    planLimits(account.plan).rateLimitPerMinute,
    60_000,
    now.getTime(),
  );
  if (!rate.allowed) {
    return {
      ok: false,
      response: json(
        {
          ok: false,
          error: {
            code: "rate_limited",
            message: `Too many requests per minute for the ${account.plan} plan. Retry in ${rate.retryAfterSeconds}s.`,
            retry_after_seconds: rate.retryAfterSeconds,
          },
        },
        429,
        { "Retry-After": String(rate.retryAfterSeconds) },
      ),
    };
  }

  // Attribution only; do not block the request on this write.
  void store.touchApiKey(key.id).catch((error) => logSuppressed("API key last-used update", error));

  return {
    ok: true,
    user,
    account,
    key,
    rate: { limit: rate.limit, remaining: rate.remaining, resetAt: rate.resetAt },
  };
}

/** Client IP for per-IP limits. Trusts the platform proxy's forwarding headers. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

/** Read a JSON body with a size cap and a useful error on malformed input. */
export async function readJson(request: Request, maxBytes = 512_000): Promise<unknown> {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > maxBytes) {
    throw new ValidationError(`Request body too large (max ${Math.round(maxBytes / 1024)}KB).`, []);
  }
  const text = await request.text();
  if (text.length > maxBytes) {
    throw new ValidationError(`Request body too large (max ${Math.round(maxBytes / 1024)}KB).`, []);
  }
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new ValidationError("Request body must be valid JSON.", []);
  }
}

/**
 * Read a body that must be a JSON object. `null`, arrays and primitives are a
 * client error, not an internal one: parsing succeeds but field access would
 * throw. Field-level validation still belongs to the route.
 */
export async function readJsonObject(
  request: Request,
  maxBytes = 512_000,
): Promise<Record<string, unknown>> {
  const body = await readJson(request, maxBytes);
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    throw new ValidationError("Request body must be a JSON object.", []);
  }
  return body as Record<string, unknown>;
}

/**
 * Same-origin check for cookie-authenticated mutations (keys, login, billing).
 *
 * Compares against the public origin rather than the URL the Node process sees,
 * because behind a proxy (Vercel, a preview tunnel, `next dev -H 0.0.0.0`) the
 * internal request URL can carry an internal host and port.
 *
 * Two independent signals are accepted:
 *   1. `Sec-Fetch-Site: same-origin` — set by the browser, not settable by
 *      cross-site JavaScript, and preserved by every proxy.
 *   2. The Origin matches a known host — covers older browsers and lets a
 *      correctly configured deployment (NEXT_PUBLIC_APP_URL) stay strict.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // non-browser clients (curl, server-to-server)

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "same-origin" || fetchSite === "none") return true;

  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  const allowed = new Set<string>();
  try {
    allowed.add(new URL(appUrl()).origin);
  } catch (error) {
    logSuppressed("app URL parse for same-origin check", error);
  }
  try {
    allowed.add(new URL(request.url).origin);
  } catch (error) {
    logSuppressed("request URL parse for same-origin check", error);
  }

  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (host) {
    const proto = request.headers.get("x-forwarded-proto") ?? parsed.protocol.replace(":", "");
    allowed.add(`${proto}://${host}`);
    allowed.add(`https://${host}`);
    allowed.add(`http://${host}`);
  }

  const ok = allowed.has(parsed.origin);
  if (!ok) {
    console.warn(
      "[taste] cross-origin rejected",
      JSON.stringify({
        origin,
        host: request.headers.get("host"),
        forwardedHost: request.headers.get("x-forwarded-host"),
        forwardedProto: request.headers.get("x-forwarded-proto"),
        url: request.url,
        allowed: [...allowed],
      }),
    );
  }
  return ok;
}

export { AuthError };

