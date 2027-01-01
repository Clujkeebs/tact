import { aiCatalog, CATALOG_TYPE, publicJson } from "@/lib/mcp/server-card";

/** Served at /.well-known/ai-catalog.json (a rewrite in next.config.mjs). */
export function GET(request: Request) {
  return publicJson(request, aiCatalog(), CATALOG_TYPE);
}
