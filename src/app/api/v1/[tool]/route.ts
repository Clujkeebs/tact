import { zodToJsonSchema } from "zod-to-json-schema";
import { authenticateApiRequest, errorResponse, json, preflight, readJson } from "@/lib/api/http";
import { toolEnvelope } from "@/lib/api/envelope";
import { NotFoundError } from "@/lib/errors";
import { appUrl } from "@/lib/env";
import { getStore } from "@/lib/store";
import { executeTool } from "@/lib/tools/execute";
import { isToolName, TOOL_NAMES, TOOLS, TOOL_VERSION } from "@/lib/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function unwrapInput(body: unknown): unknown {
  if (body && typeof body === "object" && !Array.isArray(body)) {
    const record = body as Record<string, unknown>;
    const keys = Object.keys(record);
    if (keys.length === 1 && (keys[0] === "input" || keys[0] === "arguments")) {
      return record[keys[0]];
    }
  }
  return body;
}

function rateHeaders(
  rate: { limit: number; remaining: number; resetAt: number } | undefined,
  extra: Record<string, string> = {},
): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (rate) {
    headers["X-RateLimit-Limit"] = String(rate.limit);
    headers["X-RateLimit-Remaining"] = String(rate.remaining);
    headers["X-RateLimit-Reset"] = String(Math.ceil(rate.resetAt / 1000));
  }
  return headers;
}

export async function POST(request: Request, context: { params: { tool: string } }) {
  try {
    const tool = context.params.tool;
    if (!isToolName(tool)) {
      throw new NotFoundError(
        `Unknown tool "${tool}". Available tools: ${TOOL_NAMES.join(", ")}.`,
      );
    }

    const store = getStore();
    const auth = await authenticateApiRequest(request, store);
    if (!auth.ok) return auth.response;

    // audit_page accepts up to 1MB of HTML; the generic 512KB cap would reject it.
    const body = await readJson(request, 1_100_000);
    const result = await executeTool({
      tool,
      input: unwrapInput(body),
      store,
      userId: auth.user.id,
      apiKeyId: auth.key.id,
      plan: auth.account.plan,
      appUrl: appUrl(),
    });

    return json(toolEnvelope(result, appUrl()), 200, {
      ...rateHeaders(auth.rate),
      "X-Taste-Cached": String(result.cached),
      "X-Taste-Latency-Ms": String(result.latencyMs),
      "X-Request-Id": result.requestId,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Public metadata for one tool, including its JSON schema. */
export async function GET(_request: Request, context: { params: { tool: string } }) {
  const tool = context.params.tool;
  if (!isToolName(tool)) {
    return json(
      { ok: false, error: { code: "not_found", message: `Unknown tool "${tool}".`, available: TOOL_NAMES } },
      404,
    );
  }
  const definition = TOOLS[tool];
  let inputSchema: unknown = null;
  try {
    inputSchema = zodToJsonSchema(definition.inputSchema, { target: "jsonSchema7", $refStrategy: "none" });
  } catch {
    inputSchema = null;
  }
  return json({
    ok: true,
    name: tool,
    title: definition.title,
    description: definition.description,
    version: TOOL_VERSION,
    engine: definition.engine,
    cache_ttl_seconds: definition.cacheTtlSeconds,
    input_schema: inputSchema,
    docs: `${appUrl()}/docs#${tool}`,
  });
}

export async function OPTIONS() {
  return preflight();
}
