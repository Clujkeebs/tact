import { appUrl } from "@/lib/env";
import { buildLlmsTxt } from "@/lib/llms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public llms.txt, generated from the tool registry and plans. */
export function GET() {
  return new Response(buildLlmsTxt(appUrl()), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
