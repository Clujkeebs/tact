import server from "../../../../../server.json";

/** Served at /.well-known/mcp.json (a rewrite in next.config.mjs). */
export function GET() {
  return Response.json(server, { headers: { "Cache-Control": "public, max-age=3600", "Access-Control-Allow-Origin": "*" } });
}
