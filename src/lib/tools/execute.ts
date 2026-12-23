import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { ApiError, ValidationError } from "../errors";
import { TOOL_VERSION, TOOLS, type ToolName } from "./index";
import { makeAllSeoParts, type MakeSeoFilesOutput, noSuchPart, SEO_TOKEN_EXPIRED } from "./seo-files";
import type { MakeSeoFilesInput } from "./schemas-seo-files";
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
 *
 * make_seo_files is the one tool that answers in parts, and all parts of one
 * input are one billed call. See openSeoParts.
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

const cacheKeyOf = (tool: ToolName, input: unknown) => hashInput({ tool, version: TOOL_VERSION, input });

/** How long a token from part 1 works. The texts of make_seo_files say 24 hours. */
const SEO_PASS_SECONDS = 24 * 60 * 60;

interface SeoParts {
  /** What this account sends for the later parts. Only shown once part 1 is billed. */
  token: string;
  /** The cache key of each part, in order, or null when part 1 was not billed to this account. */
  keys: string[] | null;
  /** This call is covered by an earlier billed one. */
  paid: boolean;
  byToken: boolean;
  passKey: (part: number) => string;
}

/**
 * Finds what an account already paid for in make_seo_files. A billed part 1
 * leaves a pass in the cache, under a key made from the account and the token,
 * so a token from another account finds nothing. The pass holds only the cache
 * keys of the parts, never the input. A later part billed on its own, without
 * part 1, leaves a pass for that part alone.
 */
async function openSeoParts(options: ExecuteOptions, input: z.output<typeof MakeSeoFilesInput>): Promise<SeoParts> {
  const { part, token: given, ...facts } = input;
  const account = { tool: "make_seo_files", version: TOOL_VERSION, user: options.userId };
  const token = given ?? hashInput({ ...account, facts }).slice(0, 24);
  const passKey = (number: number) => hashInput({ ...account, token, pass: number });
  const keys = ((await options.store.cacheGet(passKey(1)))?.output ?? null) as string[] | null;
  if (given && !keys) throw new ApiError(400, "seo_files_token_expired", SEO_TOKEN_EXPIRED);
  if (given && keys && part > keys.length) throw noSuchPart(keys.length);
  const paid = keys !== null || (part > 1 && (await options.store.cacheGet(passKey(part))) !== null);
  return { token, keys, paid, byToken: given !== undefined, passKey };
}

/** Saves what a billed call paid for: after part 1 every later part, then the pass that opens them. */
async function saveSeoParts(store: Store, seo: SeoParts, input: z.output<typeof MakeSeoFilesInput>, output: MakeSeoFilesOutput): Promise<void> {
  if (output.part.of === 1) return;
  const tool = "make_seo_files";
  if (output.part.number > 1) {
    await store.cacheSet({ key: seo.passKey(output.part.number), tool, output: [], ttlSeconds: SEO_PASS_SECONDS });
    return;
  }
  const parts = makeAllSeoParts(input);
  const keys = parts.map((_, index) => cacheKeyOf(tool, { ...input, part: index + 1 }));
  for (let from = 0; from < parts.length; from += 20) {
    await Promise.all(parts.slice(from, from + 20).map((part, index) => store.cacheSet({ key: keys[from + index], tool, output: part, ttlSeconds: SEO_PASS_SECONDS })));
  }
  await store.cacheSet({ key: seo.passKey(1), tool, output: keys, ttlSeconds: SEO_PASS_SECONDS });
  seo.keys = keys;
}

/** The cache is shared between accounts, so the token is added on the way out and never stored in it. */
function withSeoToken(seo: SeoParts | null, output: unknown): unknown {
  if (!seo?.keys) return output;
  const { part, ...rest } = output as MakeSeoFilesOutput;
  return { ...rest, part: part.number < part.of ? { ...part, token: seo.token } : part };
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
  const seoInput = options.tool === "make_seo_files" && !quotaSkipped ? (parsed.data as z.output<typeof MakeSeoFilesInput>) : null;
  const seo = seoInput && (await openSeoParts(options, seoInput));
  const cacheKey = seo?.byToken && seo.keys ? seo.keys[seoInput!.part - 1] : cacheKeyOf(options.tool, parsed.data);
  const useCache = options.useCache !== false || seo?.byToken === true;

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
      // A site in parts is free from the cache only to an account that paid for it: part 1 opens the rest.
      const covered = !seo || seo.paid || (cached.output as MakeSeoFilesOutput).part?.of === 1;
      if (validation.success && covered) {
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
          output: withSeoToken(seo, validation.data),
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
      if (!validation.success) console.warn(`[tact] discarding invalid cache entry for ${options.tool}`);
    }
    if (seo?.byToken) throw new ApiError(400, "seo_files_part_missing", "This part is no longer stored. Call again with the whole input and the same part number, without the token. That call is free.");
  }

  let reservationId: string | null = null;
  let reservedUsed: number | null = null;
  if (!quotaSkipped) {
    if (!quotaBefore.unlimited && !seo?.paid) {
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

  if (seo && seoInput && !seo.paid) {
    try {
      await saveSeoParts(options.store, seo, seoInput, outputValidation.data as MakeSeoFilesOutput);
    } catch (error) {
      if (reservationId) await releaseReservation(options.store, reservationId);
      throw error;
    }
  }

  const billable = !quotaBefore.unlimited && !seo?.paid;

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
    output: withSeoToken(seo, outputValidation.data),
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
