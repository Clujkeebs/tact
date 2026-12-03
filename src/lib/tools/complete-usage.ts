import { ApiError } from "../errors";
import type { Store } from "../store/types";
import type { UsageRecord } from "../types";

export interface CompletionInput {
  tokensIn: number;
  tokensOut: number;
  latencyMs: number;
}

/** Two tries cover a lost response; the upsert makes the retry idempotent. */
const COMPLETION_ATTEMPTS = 2;

/**
 * Record a call that already succeeded and holds one unit of quota.
 *
 * The write is an upsert keyed by the reservation id, so a retry after a lost
 * response updates the same row instead of adding a second; a row missing after
 * an ambiguous write is recreated completed. If both attempts fail, throw a
 * retryable 503 instead of returning a 200 for an unrecorded call. The tool
 * result is already cached, so the retry is a free cache hit. The row is never
 * deleted here: a failed completion may still have committed, and deleting it
 * would erase a completed call.
 */
export async function recordCompletedCall(args: {
  store: Store;
  reservationId: string;
  usage: Omit<UsageRecord, "id" | "completed_at">;
  completion: CompletionInput;
}): Promise<void> {
  const record: Omit<UsageRecord, "completed_at"> = {
    id: args.reservationId,
    ...args.usage,
    tokens_in: args.completion.tokensIn,
    tokens_out: args.completion.tokensOut,
    latency_ms: args.completion.latencyMs,
  };

  let lastError: unknown;
  for (let attempt = 0; attempt < COMPLETION_ATTEMPTS; attempt += 1) {
    try {
      await args.store.completeUsage(record, args.completion);
      return;
    } catch (error) {
      lastError = error;
      if (attempt < COMPLETION_ATTEMPTS - 1) {
        console.warn("[taste] usage completion failed; retrying", error);
      }
    }
  }

  console.error("[taste] usage completion failed after retry", lastError);
  throw new ApiError(
    503,
    "usage_unrecorded",
    "The tool ran, but the call could not be recorded. Retry; the cached result is free.",
    undefined,
    true,
  );
}
