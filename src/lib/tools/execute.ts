import { randomUUID } from "node:crypto";
import { ApiError, ValidationError } from "../errors";
import { TOOL_VERSION, TOOLS, type ToolName } from "./index";
import type { Plan } from "../types";
import type { Store } from "../store/types";
import { hashInput } from "../keys";
import { assertQuota, getQuota, type QuotaState } from "../usage";

/**
 * Tool execution pipeline:
 *
 *   validate → cache lookup → quota check → run → validate output → cache → meter
 *
 * Cache hits are logged but are never billable: they cost no tokens and no CPU
 * worth charging for, and making them free is what keeps the free tier viable.
 */

export interface ExecuteOptions {
  tool: ToolName;
  input: unknown;
  store: Store;
  userId: string;
  apiKeyId: string | null;
  plan: Plan;
  appUrl: string;
  now?: Date;
  useCache?: boolean;
  allowLlm?: boolean;
  /** Demo calls are metered against the demo key, not a user account. */
  skipQuota?: boolean;
  skipMetering?: boolean;
}

export interface ExecutionResult {
  tool: ToolName;
  output: unknown;
  cached: boolean;
  latencyMs: number;
  tokensIn: number;
  tokensOut: number;
  model: string | null;
  quota: QuotaState;
  requestId: string;
  version: string;
}

// Opportunistic GC: every 50 cache misses, drop expired rows. Keeps the Supabase
// cache table bounded without a separate cron service.
let cacheOps = 0;

function formatZodIssues(error: { issues: { path: (string | number)[]; message: string; code: string }[] }) {
  return error.issues.map((issue) => ({
    path: issue.path.join(".") || "(root)",
    message: issue.message,
    code: issue.code,
  }));
}

export async function executeTool(options: ExecuteOptions): Promise<ExecutionResult> {
  const definition = TOOLS[options.tool];
  if (!definition) throw new ApiError(404, "unknown_tool", `Unknown tool: ${options.tool}`);

  const parsed = definition.inputSchema.safeParse(options.input);
  if (!parsed.success) {
    throw new ValidationError(
      `Invalid input for ${options.tool}: ${parsed.error.issues
        .map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`)
        .join("; ")}`,
      formatZodIssues(parsed.error),
    );
  }

  const now = options.now ?? new Date();
  const requestId = randomUUID();
  const cacheKey = hashInput({ tool: options.tool, version: TOOL_VERSION, input: parsed.data });
  const useCache = options.useCache !== false;

  // Quota is read before execution so the meta block is accurate even on a cache hit.
  const quotaBefore = options.skipQuota
    ? ({
        plan: options.plan,
        period: "",
        used: 0,
        limit: 0,
        remaining: 0,
        unlimited: true,
        allowed: true,
        resets_at: "",
      } as QuotaState)
    : await getQuota(options.store, options.userId, options.plan, options.tool, now);

  if (useCache) {
    const started = Date.now();
    const cached = await options.store.cacheGet(cacheKey);
    if (cached) {
      const validation = definition.outputSchema.safeParse(cached.output);
      if (validation.success) {
        const latencyMs = Date.now() - started;
        if (!options.skipMetering) {
          await options.store.recordUsage({
            user_id: options.userId,
            api_key_id: options.apiKeyId,
            tool: options.tool,
            tokens_in: 0,
            tokens_out: 0,
            latency_ms: latencyMs,
            cached: true,
            billable: false,
            period_month: quotaBefore.period,
            created_at: now.toISOString(),
          });
        }
        return {
          tool: options.tool,
          output: validation.data,
          cached: true,
          latencyMs,
          tokensIn: 0,
          tokensOut: 0,
          model: null,
          quota: quotaBefore,
          requestId,
          version: TOOL_VERSION,
        };
      }
      // Corrupt/incompatible cache entry: ignore and recompute.
      console.warn(`[taste] discarding invalid cache entry for ${options.tool}`);
    }
  }

  if (!options.skipQuota) {
    // Reuse the quota already read above: one COUNT per call, not two.
    await assertQuota(options.store, options.userId, options.plan, options.tool, options.appUrl, now, quotaBefore);
  }

  cacheOps += 1;
  if (cacheOps % 50 === 0) {
    void options.store.purgeExpiredCache(now).catch(() => {});
  }

  const started = Date.now();
  let result;
  try {
    result = await definition.run(parsed.data, {
      appUrl: options.appUrl,
      now,
      allowLlm: options.allowLlm,
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error(`[taste] ${options.tool} failed`, error);
    throw new ApiError(500, "tool_failed", `The ${options.tool} tool failed. Retry once.`, undefined, true);
  }
  const latencyMs = Date.now() - started;

  const outputValidation = definition.outputSchema.safeParse(result.output);
  if (!outputValidation.success) {
    console.error(
      `[taste] ${options.tool} produced an invalid response`,
      outputValidation.error.issues.slice(0, 5),
    );
    throw new ApiError(500, "tool_contract_violation", "The tool produced an invalid response.", undefined, true);
  }

  if (useCache) {
    await options.store.cacheSet({
      key: cacheKey,
      tool: options.tool,
      output: outputValidation.data,
      ttlSeconds: definition.cacheTtlSeconds,
    });
  }

  const billable = !quotaBefore.unlimited;

  if (!options.skipMetering) {
    await options.store.recordUsage({
      user_id: options.userId,
      api_key_id: options.apiKeyId,
      tool: options.tool,
      tokens_in: result.tokensIn,
      tokens_out: result.tokensOut,
      latency_ms: latencyMs,
      cached: false,
      billable,
      period_month: quotaBefore.period,
      created_at: now.toISOString(),
    });
  }

  const quota: QuotaState = billable
    ? {
        ...quotaBefore,
        used: quotaBefore.used + 1,
        remaining: Math.max(0, quotaBefore.limit - (quotaBefore.used + 1)),
        allowed: quotaBefore.unlimited || quotaBefore.used + 1 < quotaBefore.limit,
      }
    : quotaBefore;

  return {
    tool: options.tool,
    output: outputValidation.data,
    cached: false,
    latencyMs,
    tokensIn: result.tokensIn,
    tokensOut: result.tokensOut,
    model: result.model,
    quota,
    requestId,
    version: TOOL_VERSION,
  };
}
