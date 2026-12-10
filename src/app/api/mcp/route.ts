import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { authenticateApiRequest, CORS_HEADERS, preflight } from "@/lib/api/http";
import { appUrl } from "@/lib/env";
import { logSuppressed } from "@/lib/suppressed";
import { createTactMcpServer } from "@/lib/mcp/server";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * MCP endpoint — Streamable HTTP, stateless.
 *
 * Claude Desktop / Cursor / Claude Code connect here with a bearer key:
 *   { "url": "https://your-app/api/mcp", "headers": { "Authorization": "Bearer tct_live_…" } }
 *
 * Stateless mode means no session table and no sticky routing: each POST builds a
 * fresh server, handles one request, and returns JSON.
 */

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) headers.set(key, value);
  headers.set("Cache-Control", "no-store");
  // Browser-based MCP clients need to read the bearer challenge.
  headers.set("Access-Control-Expose-Headers", "WWW-Authenticate");
  // Every 401 from this endpoint is a bearer challenge, including a malformed or unknown key.
  if (response.status === 401 && !headers.has("WWW-Authenticate")) {
    headers.set("WWW-Authenticate", 'Bearer realm="tact"');
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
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

async function handle(request: Request): Promise<Response> {
  const store = getStore();
  const auth = await authenticateApiRequest(request, store);
  if (!auth.ok) return withCors(auth.response);

  const server = createTactMcpServer({
    store,
    userId: auth.user.id,
    apiKeyId: auth.key.id,
    plan: auth.account.plan,
    admin: auth.account.admin,
    appUrl: appUrl(),
    analyticsConsent: auth.user.analytics_consent === true,
    savedPrompts: (await wantsPrompts(request)) ? await store.listSavedPrompts(auth.user.id) : [],
  });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
    maxRequestBodySize: 4 * 1024 * 1024,
  });

  await server.connect(transport);
  try {
    const response = await transport.handleRequest(request);
    return withCors(response);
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
  const auth = await authenticateApiRequest(request, getStore());
  if (!auth.ok) return withCors(auth.response);
  return withCors(new Response(null, { status: 405, headers: { Allow: "POST, OPTIONS" } }));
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
