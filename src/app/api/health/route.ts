import { anthropicConfig, authMode, driver, isProduction, stripeConfig, appUrl } from "@/lib/env";
import { json } from "@/lib/api/http";
import { TOOL_VERSION } from "@/lib/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Configuration probe for launch checks. Never returns secret values. */
export async function GET() {
  const storageMisconfigured =
    isProduction && driver() === "local" && process.env.ALLOW_LOCAL_STORE !== "true";

  return json(
    {
      ok: !storageMisconfigured,
      name: "taste",
      version: TOOL_VERSION,
      app_url: appUrl(),
      storage: driver(),
      auth: authMode(),
      features: {
        claude: Boolean(anthropicConfig()),
        stripe: Boolean(stripeConfig()),
        demo: true,
        mcp: true,
      },
      timestamp: new Date().toISOString(),
      ...(storageMisconfigured
        ? {
            warnings: [
              "Production is using the local JSON store, which is read-only on serverless hosts. Configure Supabase or set ALLOW_LOCAL_STORE=true.",
            ],
          }
        : {}),
    },
    storageMisconfigured ? 503 : 200,
  );
}
