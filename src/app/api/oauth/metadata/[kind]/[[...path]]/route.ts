import { CORS_HEADERS, json, preflight } from "@/lib/api/http";
import { appUrl } from "@/lib/env";
import { requestOrigin } from "@/lib/hosts";
import { authorizationServerMetadata, protectedResourceMetadata } from "@/lib/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * OAuth discovery documents, reached through rewrites from
 * /.well-known/oauth-protected-resource[/mcp|/api/mcp] (RFC 9728) and
 * /.well-known/oauth-authorization-server (RFC 8414).
 */
export async function GET(request: Request, context: { params: Promise<{ kind: string; path?: string[] }> }) {
  const { kind, path } = await context.params;
  const base = appUrl().replace(/\/$/, "");
  // The answer depends on the host asked (www or the bare domain), so shared caches must key on it.
  const headers = { ...CORS_HEADERS, "Cache-Control": "public, max-age=300", Vary: "Host" };
  if (kind === "server") return json(authorizationServerMetadata(base), 200, headers);
  if (kind === "resource") {
    // The resource a client asks about is the MCP URL it was given: /mcp, /mcp/lean or /api/mcp, on the
    // host it used. Sign-in stays on the configured address (the authorization server).
    const suffix = `/${(path ?? []).join("/")}`;
    const resourcePath = suffix === "/api/mcp" || suffix === "/mcp/lean" ? suffix : "/mcp";
    return json(protectedResourceMetadata(requestOrigin(request), resourcePath, base), 200, headers);
  }
  return json({ error: "not_found" }, 404);
}

export async function OPTIONS() {
  return preflight();
}
