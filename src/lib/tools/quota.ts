import { quotaLimitError, type QuotaState } from "../usage";
import type { Store } from "../store/types";
import type { Plan } from "../types";

/**
 * Take one unit of monthly quota before the tool runs. The store performs the
 * count and insert under one lock, so two concurrent calls cannot both pass at
 * the limit. A caller that later fails must call `releaseReservation`.
 */
export async function reserveToolQuota(args: {
  store: Store;
  userId: string;
  apiKeyId: string | null;
  tool: string;
  plan: Plan;
  appUrl: string;
  quota: Pick<QuotaState, "period" | "limit">;
  now: Date;
}): Promise<{ id: string; used: number }> {
  const reservation = await args.store.reserveUsage(
    {
      user_id: args.userId,
      api_key_id: args.apiKeyId,
      tool: args.tool,
      tokens_in: 0,
      tokens_out: 0,
      latency_ms: 0,
      cached: false,
      billable: true,
      period_month: args.quota.period,
      created_at: args.now.toISOString(),
    },
    args.quota.limit,
  );

  if (!reservation.allowed || !reservation.id) {
    throw quotaLimitError({
      plan: args.plan,
      tool: args.tool,
      appUrl: args.appUrl,
      used: reservation.used,
      limit: args.quota.limit,
      period: args.quota.period,
    });
  }

  return { id: reservation.id, used: reservation.used };
}

/** Refund a unit after a failed call. A release failure is logged, never hidden. */
export async function releaseReservation(store: Store, id: string): Promise<void> {
  try {
    await store.releaseUsage(id);
  } catch (error) {
    // The row stays reserved, so the account is charged one unit for a failed
    // call. Log loudly; silently losing a unit is worse than a visible error.
    console.error("[taste] usage reservation release failed", error);
  }
}
