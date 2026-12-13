import { CORS_HEADERS, json, preflight } from "@/lib/api/http";
import { appUrl } from "@/lib/env";
import { authorizationServerMetadata, protectedResourceMetadata } from "@/lib/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * OAuth discovery documents, reached through rewrites from
 * /.well-known/oauth-protected-resource[/mcp|/api/mcp] (RFC 9728) and
 * /.well-known/oauth-authorization-server (RFC 8414).
 */
export async function GET(_request: Request, context: { params: Promise<{ kind: string; path?: string[] }> }) {
  const { kind, path } = await context.params;
  const base = appUrl().replace(/\/$/, "");
  const headers = { ...CORS_HEADERS, "Cache-Control": "public, max-age=300" };
  if (kind === "server") return json(authorizationServerMetadata(base), 200, headers);
  if (kind === "resource") {
    // The resource a client asks about is the MCP URL it was given: /mcp or /api/mcp.
    const suffix = `/${(path ?? []).join("/")}`;
    return json(protectedResourceMetadata(base, suffix === "/api/mcp" ? "/api/mcp" : "/mcp"), 200, headers);
  }
  return json({ error: "not_found" }, 404);
}

export async function OPTIONS() {
  return preflight();
}
