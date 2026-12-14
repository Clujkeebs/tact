import { json, preflight } from "@/lib/api/http";
import { appUrl } from "@/lib/env";
import { PLANS, PLAN_ORDER } from "@/lib/plans";
import { TOOL_LIST, TOOL_VERSION } from "@/lib/tools";
import { inputJsonSchema } from "@/lib/tools/json-schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public catalogue: agents can discover tools and schemas without a key. */
export async function GET() {
  const base = appUrl();
  return json({
    ok: true,
    name: "Tact",
    description:
      "Tact is the manager for your coding agent. This REST catalogue lists the design tools: fonts, colour, copy, imagery, layout and page audits as structured JSON. The run loop (start, finish, setup, save_skill), memory, skills and missions are served over MCP.",
    version: TOOL_VERSION,
    docs: `${base}/docs`,
    mcp: {
      endpoint: `${base}/api/mcp`,
      transport: "streamable-http",
      auth: "Authorization: Bearer tct_live_...",
    },
    rest: {
      base: `${base}/api/v1`,
      auth: "Authorization: Bearer tct_live_...",
      shape: "POST {base}/{tool} with the tool's input fields as the JSON body",
    },
    discovery: {
      openapi: `${base}/openapi.json`,
      llms: `${base}/llms.txt`,
      prompts: `${base}/api/v1/prompts`,
      reprompt: `POST ${base}/api/v1/reprompt`,
      changelog: `${base}/changelog.xml`,
    },
    plans: PLAN_ORDER.map((plan) => ({
      id: plan,
      name: PLANS[plan].name,
      price_monthly_usd: PLANS[plan].priceMonthly,
      calls_per_month: PLANS[plan].callsPerMonth,
      features: PLANS[plan].features,
    })),
    tools: TOOL_LIST.map((tool) => {
      const inputSchema = inputJsonSchema(tool.inputSchema);
      return {
        name: tool.name,
        title: tool.title,
        description: tool.description,
        engine: tool.engine,
        cache_ttl_seconds: tool.cacheTtlSeconds,
        rate_cost: tool.rateCost,
        unlimited_plans: tool.planGate.unlimitedFor,
        examples: tool.examples,
        input_schema: inputSchema,
        docs: `${base}/docs#${tool.name}`,
      };
    }),
  });
}

export async function OPTIONS() {
  return preflight();
}
