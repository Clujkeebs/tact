import { isInternal, markJourney } from "@/lib/agent/journey";
import { isGuest, keepLink } from "@/lib/auth/guest";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { SUPPORTED_PROTOCOL_VERSIONS } from "@modelcontextprotocol/sdk/types.js";
import { createMcpHandler, isLegacyRequest } from "@modelcontextprotocol/server";
import { loadAccount } from "@/lib/account";
import { authenticateApiRequest, clientIp, CORS_HEADERS, json, preflight, type AuthResult } from "@/lib/api/http";
import { appUrl, sessionSecret } from "@/lib/env";
import { requestOrigin } from "@/lib/hosts";
import { extractApiKey } from "@/lib/keys";
import { ACCESS_PREFIX, verifyAccessToken } from "@/lib/oauth";
import { planLimits } from "@/lib/plans";
import { checkRateLimit } from "@/lib/ratelimit";
import type { Store } from "@/lib/store/types";
import { logSuppressed } from "@/lib/suppressed";
import { isDirectoryCheck } from "@/lib/mcp/directory-check";
import { createModernTactMcpServer, createTactMcpServer, type McpContext } from "@/lib/mcp/server";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * MCP endpoint: Streamable HTTP, stateless. Also served at /mcp (a rewrite in next.config.mjs).
 *
 * Claude Desktop / Cursor / Claude Code connect here with a bearer key:
 *   { "url": "https://your-app/api/mcp", "headers": { "Authorization": "Bearer tct_live_…" } }
 *
 * Add `?tools=lean` to the URL for the short tool list: the run loop plus one
 * `use` tool that reaches every other tool. Auth and discovery are the same.
 *
 * Stateless mode means no session table and no sticky routing: each POST builds a
 * fresh server, handles one request, and returns JSON.
 */

function withCors(response: Response, request: Request): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) headers.set(key, value);
  headers.set("Cache-Control", "no-store");
  // Browser-based MCP clients need to read the bearer challenge.
  headers.set("Access-Control-Expose-Headers", "WWW-Authenticate");
  // Every 401 from this endpoint is a bearer challenge, including a malformed or unknown key.
  // The challenge also tells OAuth-capable clients where to find the sign-in flow.
  if (response.status === 401) {
    // On the host the client used (www or the bare domain): see src/lib/hosts.ts.
    const suffix = new URL(request.url).pathname === "/mcp/lean" ? "/mcp/lean" : "";
    const metadata = `${requestOrigin(request)}/.well-known/oauth-protected-resource${suffix}`;
    headers.set("WWW-Authenticate", `Bearer realm="tact", resource_metadata="${metadata}"`);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

type McpAuth =
  | { ok: false; response: Response }
  | { ok: true; user: Extract<AuthResult, { ok: true }>["user"]; account: Extract<AuthResult, { ok: true }>["account"]; apiKeyId: string | null };

/**
 * Two ways in: an API key (`tct_live_...`), or an OAuth access token issued
 * after the user approved an app on /oauth/authorize. Both end at the same
 * account, plan and limits.
 */
async function authenticate(request: Request, store: Store): Promise<McpAuth> {
  const bearer = extractApiKey(request.headers);
  if (!bearer?.startsWith(ACCESS_PREFIX)) {
    const auth = await authenticateApiRequest(request, store);
    return auth.ok ? { ok: true, user: auth.user, account: auth.account, apiKeyId: auth.key.id } : auth;
  }

  const denied = (code: string, message: string) => ({
    ok: false as const,
    response: json({ ok: false, error: { code, message } }, 401),
  });
  const token = await verifyAccessToken(store, bearer, sessionSecret());
  if (!token) return denied("invalid_token", "This access token is expired or was disconnected. Connect again.");
  const user = await store.getUserById(token.userId);
  if (!user || user.deleted_at) return denied("invalid_token", "This connection no longer has an account.");

  const account = await loadAccount(store, user);
  const rate = checkRateLimit(`grant:${token.grantId}`, planLimits(account.plan).rateLimitPerMinute, 60_000);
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
  return { ok: true, user, account, apiKeyId: null };
}

// Bound the body before prompt discovery. Cloning and calling json() first
// would buffer an unlimited chunked request before the transport's own cap.
const MAX_BODY = 4 * 1024 * 1024;
async function boundedRequest(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_BODY) return;
  if (!request.body) return request;
  const reader = request.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) {
      void reader.cancel().catch(() => {});
      return;
    }
    chunks.push(new Uint8Array(value));
  }
  return new Request(request.url, { method: request.method, headers: request.headers, body: new Blob(chunks), signal: request.signal });
}

/**
 * Saved prompts cost a database read, so load them only when the JSON-RPC
 * message (or batch) is a prompts request.
 */
async function wantsPrompts(request: Request): Promise<boolean> {
  if (request.method !== "POST") return false;
  try {
    const body = (await request.clone().json()) as unknown;
    const messages = Array.isArray(body) ? body : [body];
    return messages.some(
      (message) =>
        message !== null &&
        typeof message === "object" &&
        typeof (message as { method?: unknown }).method === "string" &&
        (message as { method: string }).method.startsWith("prompts/"),
    );
  } catch {
    return false;
  }
}

/** `?tools=lean` on the endpoint URL asks for the short tool list. The dedicated path always lists lean. */
function wantsLean(request: Request): boolean {
  try {
    const url = new URL(request.url);
    return url.pathname === "/mcp/lean" || url.searchParams.get("tools") === "lean";
  } catch {
    return false;
  }
}

async function handle(request: Request): Promise<Response> {
  const store = getStore();
  if (await isDirectoryCheck(request)) {
    const rate = checkRateLimit(`directory:${clientIp(request)}`, 30, 60_000);
    if (!rate.allowed) return withCors(json({ ok: false, error: { code: "rate_limited", message: "Too many checks. Try again in a minute." } }, 429, { "Retry-After": String(rate.retryAfterSeconds) }), request);
    // No account behind it: only the tool list can be read (see directory-check.ts), and nothing is stored.
    return answer(request, { store, userId: "directory-check", apiKeyId: null, plan: "free", appUrl: appUrl(), lean: wantsLean(request) });
  }
  const auth = await authenticate(request, store);
  if (!auth.ok) return withCors(auth.response, request);

  const bounded = await boundedRequest(request);
  if (!bounded) return withCors(json({ error: "Request exceeds 4 MiB. Select one smaller task locally." }, 413), request);
  request = bounded;
  if (request.method === "POST") await markJourney(store, auth.user.id, ["connected"]);
  return answer(request, {
    store,
    userId: auth.user.id,
    apiKeyId: auth.apiKeyId,
    plan: auth.account.plan,
    admin: auth.account.admin,
    internal: isInternal(auth.user.email),
    ...(isGuest(auth.user.email) ? { keepUrl: keepLink(appUrl(), auth.user.id, sessionSecret()) } : {}),
    appUrl: appUrl(),
    analyticsConsent: auth.user.analytics_consent === true,
    savedPrompts: (await wantsPrompts(request)) ? await store.listSavedPrompts(auth.user.id) : [],
    lean: wantsLean(request),
  });
}

/**
 * Whether a request is for the new protocol. Its clients must name the version in the header, so a request whose
 * header is missing or names an older version, and any initialize, stays on the path that has always answered it.
 */
async function speaksModern(request: Request): Promise<boolean> {
  const version = request.headers.get("mcp-protocol-version");
  if (request.method !== "POST" || !version || SUPPORTED_PROTOCOL_VERSIONS.includes(version)) return false;
  const body = (await request.clone().json().catch(() => null)) as { method?: unknown } | null;
  if (body?.method === "initialize") return false;
  return !(await isLegacyRequest(request, undefined, { maxRequestBodySize: MAX_BODY }));
}

/**
 * Protocol 2026-07-28 has no handshake: a client sends the call itself, once. Older clients open with initialize
 * and are answered as they always were. Claude and ChatGPT ask for the new version first.
 */
async function answer(request: Request, context: McpContext): Promise<Response> {
  if (await speaksModern(request)) {
    const modern = createMcpHandler(() => createModernTactMcpServer(context), {
      legacy: "reject",
      maxRequestBodySize: MAX_BODY,
      // Tact never pushes messages, so no stream is held open.
      maxSubscriptions: 0,
      onerror: (error) => console.warn("[tact] mcp modern", { agent: (request.headers.get("user-agent") ?? "").slice(0, 60), reason: error.message.slice(0, 200) }),
    });
    return withCors(await modern.fetch(request), request);
  }
  const server = createTactMcpServer(context);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
    maxRequestBodySize: MAX_BODY,
  });

  await server.connect(transport);
  try {
    const response = await transport.handleRequest(request);
    if (response.status === 400) {
      // Why a client was turned away (an unsupported protocol version, a bad message): the reason only, no body or key.
      const reason = await response.clone().text().catch(() => "");
      console.warn("[tact] mcp 400", {
        protocol: request.headers.get("mcp-protocol-version"),
        session: request.headers.has("mcp-session-id"),
        agent: (request.headers.get("user-agent") ?? "").slice(0, 60),
        reason: reason.slice(0, 300),
      });
    }
    return withCors(response, request);
  } finally {
    // JSON responses are fully constructed by now; close to release handlers.
    await server.close().catch((error) => logSuppressed("MCP server close", error));
  }
}

export async function POST(request: Request) {
  return handle(request);
}

/**
 * The server is stateless and never pushes messages, so it offers no server-to-client
 * SSE stream (GET) and has no session to terminate (DELETE). The spec answers both
 * with 405. Authenticate first, so an unauthenticated probe still gets the challenge.
 */
async function notOffered(request: Request): Promise<Response> {
  const auth = await authenticate(request, getStore());
  if (!auth.ok) return withCors(auth.response, request);
  return withCors(new Response(null, { status: 405, headers: { Allow: "POST, OPTIONS" } }), request);
}

export async function GET(request: Request) {
  return notOffered(request);
}

export async function DELETE(request: Request) {
  return notOffered(request);
}

export async function OPTIONS() {
  return preflight();
}
