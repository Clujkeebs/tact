import { checkRateLimit, refundRateLimit } from "@/lib/ratelimit";
import { clientIp, errorResponse, json, preflight, readJson } from "@/lib/api/http";
import { appUrl, demoDailyLimit } from "@/lib/env";
import { PLANS } from "@/lib/plans";
import { NotFoundError } from "@/lib/errors";
import { DEMO_BODY_LIMIT } from "@/lib/demo-tools";
import { getStore } from "@/lib/store";
import { buildReprompt } from "@/lib/prompts/reprompt";
import { executeTool } from "@/lib/tools/execute";
import { hashInput } from "@/lib/keys";
import { TOOL_NAMES, TOOL_VERSION, TOOLS, type ToolName } from "@/lib/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Public landing-page demo: real tool output, no key, no account.
 *
 * Restricted to the deterministic tools (no LLM cost), capped per IP per day, and
 * cached by the same cache as the paid API. This is the best conversion surface on
 * the site: the visitor sees the exact JSON their agent will get.
 *
 * An answer served from cache does not count towards the day's calls, so a
 * visitor who repeats a call someone already made still has every call left,
 * and gets the answer even after the day's calls are used. A request the tool
 * cannot read is answered with what is wrong with it, and does not count.
 * The pages open on saved results and call nothing until a visitor asks. A
 * per-minute ceiling covers cached and uncached calls alike.
 */
const DEMO_CALLS_PER_MINUTE = 30;

const DEMO_TOOLS = new Set<ToolName>([
  "pick_fonts",
  "pick_colors",
  "get_layout_patterns",
  "choose_images",
  "design_logo",
  "make_creatives",
  // Deterministic, but it fetches the page: same SSRF-safe fetcher and the
  // same daily per-IP cap as everything else here.
  "audit_page",
]);

function millisecondsUntilUtcMidnight(now: Date): number {
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(60_000, end - now.getTime());
}

export async function POST(request: Request, context: { params: Promise<{ tool: string }> }) {
  try {
    const tool = (await context.params).tool;
    if (!TOOL_NAMES.includes(tool as ToolName)) {
      throw new NotFoundError(`Unknown tool "${tool}".`);
    }
    if (!DEMO_TOOLS.has(tool as ToolName)) {
      return json(
        {
          ok: false,
          error: {
            code: "demo_not_available",
            message: `${tool} needs an API key. Create a free key at ${appUrl()}/login: ${PLANS.free.callsPerMonth} calls a month, no card.`,
          },
        },
        403,
      );
    }

    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const limit = demoDailyLimit();
    const ip = clientIp(request);
    const burst = checkRateLimit(`demo-burst:${ip}`, DEMO_CALLS_PER_MINUTE, 60_000, now.getTime());
    if (!burst.allowed) {
      return json(
        { ok: false, error: { code: "rate_limited", message: `Too many demo calls in a minute. Try again in ${burst.retryAfterSeconds} seconds.` } },
        429,
        { "Retry-After": String(burst.retryAfterSeconds) },
      );
    }

    const body = await readJson(request, DEMO_BODY_LIMIT);
    const store = getStore();
    const parsed = TOOLS[tool as ToolName].inputSchema.safeParse(body);
    const saved = parsed.success && (await store.cacheGet(hashInput({ tool, version: TOOL_VERSION, input: parsed.data })));

    const dayKey = `demo:${ip}:${day}`;
    const rate = checkRateLimit(dayKey, limit, millisecondsUntilUtcMidnight(now), now.getTime());
    // Unreadable input goes on to executeTool, which says what is wrong with it.
    if (!parsed.success) refundRateLimit(dayKey, now.getTime());
    if (!rate.allowed && parsed.success && !saved) {
      return json(
        {
          ok: false,
          error: {
            code: "demo_limit_reached",
            message: `That is ${limit} demo calls today. A free API key gives ${PLANS.free.callsPerMonth} calls a month, no card.`,
            upgrade: `${appUrl()}/login`,
          },
        },
        429,
        { "Retry-After": String(rate.retryAfterSeconds) },
      );
    }

    const result = await executeTool({
      tool: tool as ToolName,
      input: body,
      store,
      userId: "demo",
      apiKeyId: null,
      plan: "free",
      appUrl: appUrl(),
      now,
      skipQuota: true,
      skipMetering: true,
    });
    if (result.cached) refundRateLimit(dayKey, now.getTime());

    return json(
      {
        ok: true,
        tool: result.tool,
        version: TOOL_VERSION,
        data: result.output,
        meta: {
          cached: result.cached,
          latency_ms: result.latencyMs,
          request_id: result.requestId,
          ...(result.tool === "audit_page" || result.tool === "verify_fix"
            ? { reprompt: buildReprompt({ result: result.output }) }
            : {}),
          demo: {
            calls_remaining_today: Math.min(limit, rate.remaining + (result.cached && rate.allowed ? 1 : 0)),
            calls_limit_per_day: limit,
            upgrade: `${appUrl()}/login`,
          },
        },
      },
      200,
      { "X-Robots-Tag": "noindex" },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function OPTIONS() {
  return preflight();
}
