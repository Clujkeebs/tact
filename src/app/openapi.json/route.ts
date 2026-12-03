import { appUrl } from "@/lib/env";
import { buildOpenApi } from "@/lib/openapi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public OpenAPI 3.1 document, generated from the tool registry. */
export function GET() {
  return new Response(JSON.stringify(buildOpenApi(appUrl()), null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
