import { randomUUID } from "node:crypto";
import { ApiError, ValidationError } from "../errors";
import { TOOL_VERSION, TOOLS, type ToolName } from "./index";
import type { Plan } from "../types";
import type { Store } from "../store/types";
import { hashInput } from "../keys";
import { logSuppressed } from "../suppressed";
import { getQuota, type QuotaState } from "../usage";
import { recordCompletedCall } from "./complete-usage";
import { releaseReservation, reserveToolQuota } from "./quota";

/**
 * Tool execution pipeline:
 *
 *   validate → cache lookup → reserve quota → run → validate output → cache → complete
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
  /** Account-level consent. Without it, no analytics event is written. */
  analyticsConsent?: boolean;
  /** Demo calls are metered against the demo key, not a user account. */
  skipQuota?: boolean;
  skipMetering?: boolean;
  /** Admin accounts: calls are recorded but never count against the monthly cap. */
  unmetered?: boolean;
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

// Dedupe first-call events within this process. The database has a unique
// dedupe_key as the durable guard; this just avoids a write on every later call
// for a plan where quota never advances (Builder's unlimited audit_page).
const firstCallTracked = new Set<string>();

async function trackFirstCall(
  options: ExecuteOptions,
  properties: Record<string, string | number | boolean>,
): Promise<void> {
  if (!options.analyticsConsent || options.skipMetering || options.skipQuota) return;
  if (firstCallTracked.has(options.userId)) return;
  firstCallTracked.add(options.userId);
  try {
    await options.store.recordAnalyticsEvent({
      name: "first_api_call",
      userId: options.userId,
      dedupeKey: `first_api_call:${options.userId}`,
      properties,
    });
  } catch (error) {
    firstCallTracked.delete(options.userId);
    console.warn("[tact] first_api_call analytics failed", error);
  }
}

function formatZodIssues(error: {
  issues: readonly { path: PropertyKey[]; message: string; code: string }[];
}) {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join(".") || "(root)",
    message: issue.message,
    code: issue.code,
  }));
}

export async function executeTool(options: ExecuteOptions): Promise<ExecutionResult> {
  const definition = TOOLS[options.tool];
  if (!definition) throw new ApiError(404, "unknown_tool", `Unknown tool: ${options.tool}`);
  if (options.skipMetering && !options.skipQuota) {
    throw new ApiError(400, "invalid_options", "skipMetering is only valid together with skipQuota.");
  }

  const parsed = definition.inputSchema.safeParse(options.input);
  if (!parsed.success) {
    throw new ValidationError(
      `Invalid input for ${options.tool}: ${parsed.error.issues
        .map((issue) => `${issue.path.map(String).join(".") || "body"}: ${issue.message}`)
        .join("; ")}`,
      formatZodIssues(parsed.error),
    );
  }

  const now = options.now ?? new Date();
  const requestId = randomUUID();
  // Demo/unmetered calls must not fall back to the read-only quota pre-check:
  // that would make skipMetering a second, non-atomic quota path. The pair is
  // required above, so there is exactly one atomic quota path for real calls.
  const quotaSkipped = options.skipQuota === true;
  const cacheKey = hashInput({ tool: options.tool, version: TOOL_VERSION, input: parsed.data });
  const useCache = options.useCache !== false;

  // Quota is read before execution so the meta block is accurate even on a cache hit.
  const quotaBefore = quotaSkipped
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
    : await getQuota(options.store, options.userId, options.plan, options.tool, now, { unmetered: options.unmetered });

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
        if (quotaBefore.used === 0) {
          await trackFirstCall(options, { tool: options.tool, plan: options.plan, cached: true });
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
      console.warn(`[tact] discarding invalid cache entry for ${options.tool}`);
    }
  }

  let reservationId: string | null = null;
  let reservedUsed: number | null = null;
  if (!quotaSkipped) {
    if (!quotaBefore.unlimited) {
      // Count and insert happen under one lock in the store, so two concurrent
      // calls cannot both take the final unit of quota.
      const reservation = await reserveToolQuota({
        store: options.store,
        userId: options.userId,
        apiKeyId: options.apiKeyId,
        tool: options.tool,
        plan: options.plan,
        appUrl: options.appUrl,
        quota: quotaBefore,
        now,
      });
      reservationId = reservation.id;
      reservedUsed = reservation.used;
    }
  }

  cacheOps += 1;
  if (cacheOps % 50 === 0) {
    void options.store.purgeExpiredCache(now).catch((error) => logSuppressed("cache purge", error));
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
    if (reservationId) await releaseReservation(options.store, reservationId);
    if (error instanceof ApiError) throw error;
    console.error(`[tact] ${options.tool} failed`, error);
    throw new ApiError(500, "tool_failed", `The ${options.tool} tool failed. Retry once.`, undefined, true);
  }
  const latencyMs = Date.now() - started;

  const outputValidation = definition.outputSchema.safeParse(result.output);
  if (!outputValidation.success) {
    console.error(
      `[tact] ${options.tool} produced an invalid response`,
      outputValidation.error.issues.slice(0, 5),
    );
    if (reservationId) await releaseReservation(options.store, reservationId);
    throw new ApiError(500, "tool_contract_violation", "The tool produced an invalid response.", undefined, true);
  }

  const ttlSeconds = result.cacheTtlSeconds ?? definition.cacheTtlSeconds;
  if (useCache && ttlSeconds > 0) {
    try {
      await options.store.cacheSet({
        key: cacheKey,
        tool: options.tool,
        output: outputValidation.data,
        ttlSeconds,
      });
    } catch (error) {
      if (reservationId) await releaseReservation(options.store, reservationId);
      throw error;
    }
  }

  const billable = !quotaBefore.unlimited;

  if (!options.skipMetering) {
    if (reservationId) {
      await recordCompletedCall({
        store: options.store,
        reservationId,
        usage: {
          user_id: options.userId,
          api_key_id: options.apiKeyId,
          tool: options.tool,
          tokens_in: 0,
          tokens_out: 0,
          latency_ms: 0,
          cached: false,
          billable: true,
          period_month: quotaBefore.period,
          created_at: now.toISOString(),
        },
        completion: { tokensIn: result.tokensIn, tokensOut: result.tokensOut, latencyMs },
      });
    } else {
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
    if (quotaBefore.used === 0) {
      await trackFirstCall(options, { tool: options.tool, plan: options.plan, cached: false });
    }
  }

  const used = reservedUsed ?? (billable ? quotaBefore.used + 1 : quotaBefore.used);
  const quota: QuotaState = billable
    ? {
        ...quotaBefore,
        used,
        remaining: Math.max(0, quotaBefore.limit - used),
        allowed: quotaBefore.unlimited || used < quotaBefore.limit,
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
