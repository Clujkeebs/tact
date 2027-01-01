import { createHash } from "node:crypto";
import { SUPPORTED_PROTOCOL_VERSIONS } from "@modelcontextprotocol/sdk/types.js";
import server from "../../../server.json";

/**
 * MCP Server Card and AI Catalog: how a directory or an app finds this server from the domain alone, before it
 * connects (modelcontextprotocol/experimental-ext-server-card, docs/discovery.md). Both are built from
 * server.json, the file the official registry has, so the three cannot disagree.
 */
export const CARD_TYPE = "application/mcp-server-card+json";
export const CATALOG_TYPE = "application/ai-catalog+json";
/** The handshake protocol's versions, and the one without a handshake that createModernTactMcpServer answers. */
const PROTOCOLS = ["2026-07-28", ...SUPPORTED_PROTOCOL_VERSIONS];

export function serverCard() {
  const site = server.websiteUrl;
  return {
    ...server,
    $schema: "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
    icons: [
      { src: `${site}/apple-icon.png`, mimeType: "image/png", sizes: ["180x180"] },
      { src: `${site}/icon.svg`, mimeType: "image/svg+xml", sizes: ["any"] },
    ],
    remotes: server.remotes.map((remote) => ({ ...remote, supportedProtocolVersions: PROTOCOLS })),
  };
}

export function aiCatalog() {
  return {
    specVersion: "1.0",
    entries: [{ identifier: "urn:air:tactmcp.com:mcp:tact", type: CARD_TYPE, url: `${server.remotes[0].url}/server-card` }],
  };
}

/** A public JSON file: readable from any site, kept for an hour, and not sent again while it is unchanged. */
export function publicJson(request: Request, body: unknown, type: string): Response {
  const text = JSON.stringify(body);
  const etag = `"${createHash("sha256").update(text).digest("hex").slice(0, 16)}"`;
  const headers = {
    "Content-Type": type,
    "Cache-Control": "public, max-age=3600",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET",
    "Access-Control-Allow-Headers": "Content-Type, If-None-Match",
    "Access-Control-Expose-Headers": "ETag",
    ETag: etag,
  };
  const seen = (request.headers.get("if-none-match") ?? "").split(",").map((tag) => tag.trim().replace(/^W\//, ""));
  return seen.includes(etag) ? new Response(null, { status: 304, headers }) : new Response(text, { headers });
}
