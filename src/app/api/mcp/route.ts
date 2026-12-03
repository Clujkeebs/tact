import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { authenticateApiRequest, CORS_HEADERS, preflight } from "@/lib/api/http";
import { appUrl } from "@/lib/env";
import { logSuppressed } from "@/lib/suppressed";
import { createTasteMcpServer } from "@/lib/mcp/server";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * MCP endpoint — Streamable HTTP, stateless.
 *
 * Claude Desktop / Cursor / Claude Code connect here with a bearer key:
 *   { "url": "https://your-app/api/mcp", "headers": { "Authorization": "Bearer tsk_live_…" } }
 *
 * Stateless mode means no session table and no sticky routing: each POST builds a
 * fresh server, handles one request, and returns JSON.
 */

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) headers.set(key, value);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function handle(request: Request): Promise<Response> {
  const store = getStore();
  const auth = await authenticateApiRequest(request, store);
  if (!auth.ok) return withCors(auth.response);

  const server = createTasteMcpServer({
    store,
    userId: auth.user.id,
    apiKeyId: auth.key.id,
    plan: auth.account.plan,
    appUrl: appUrl(),
    analyticsConsent: auth.user.analytics_consent === true,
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

export async function GET(request: Request) {
  return handle(request);
}

export async function DELETE(request: Request) {
  return handle(request);
}

export async function OPTIONS() {
  return preflight();
}
