import { appUrl } from "@/lib/env";
import { buildLlmsFullTxt } from "@/lib/llms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public llms-full.txt: the long-form product reference, generated from the registries. */
export function GET() {
  return new Response(buildLlmsFullTxt(appUrl()), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
