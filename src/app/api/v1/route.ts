import { zodToJsonSchema } from "zod-to-json-schema";
import { json, preflight } from "@/lib/api/http";
import { appUrl } from "@/lib/env";
import { PLANS, PLAN_ORDER } from "@/lib/plans";
import { TOOL_LIST, TOOL_VERSION } from "@/lib/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public catalogue: agents can discover tools and schemas without a key. */
export async function GET() {
  const base = appUrl();
  return json({
    ok: true,
    name: "Taste",
    description:
      "Design and conversion intelligence for AI agents: fonts, colour, copy, imagery, layout and CRO audits as structured JSON.",
    version: TOOL_VERSION,
    docs: `${base}/docs`,
    mcp: {
      endpoint: `${base}/api/mcp`,
      transport: "streamable-http",
      auth: "Authorization: Bearer tsk_live_...",
    },
    rest: {
      base: `${base}/api/v1`,
      auth: "Authorization: Bearer tsk_live_...",
      shape: "POST {base}/{tool} with the tool's input fields as the JSON body",
    },
    plans: PLAN_ORDER.map((plan) => ({
      id: plan,
      name: PLANS[plan].name,
      price_monthly_usd: PLANS[plan].priceMonthly,
      calls_per_month: PLANS[plan].callsPerMonth,
      features: PLANS[plan].features,
    })),
    tools: TOOL_LIST.map((tool) => {
      let inputSchema: unknown = null;
      try {
        inputSchema = zodToJsonSchema(tool.inputSchema, {
          target: "jsonSchema7",
          $refStrategy: "none",
        });
      } catch {
        inputSchema = null;
      }
      return {
        name: tool.name,
        title: tool.title,
        description: tool.description,
        engine: tool.engine,
        cache_ttl_seconds: tool.cacheTtlSeconds,
        input_schema: inputSchema,
        docs: `${base}/docs#${tool.name}`,
      };
    }),
  });
}

export async function OPTIONS() {
  return preflight();
}
