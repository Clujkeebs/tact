import { CARD_TYPE, publicJson, serverCard } from "@/lib/mcp/server-card";

/** Served at /mcp/server-card (a rewrite in next.config.mjs). */
export function GET(request: Request) {
  return publicJson(request, serverCard(), CARD_TYPE);
}
