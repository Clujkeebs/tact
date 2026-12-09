import { toActivationCall, type ActivationSnapshot } from "./activation";
import { getStore } from "./store";
import { currentPeriod, getQuota } from "./usage";
import type { Plan, UsageDay, UsageRecord } from "./types";

/** One predicate for "has this account made a call", used by both readers. */
function activationFrom(latest: UsageRecord | undefined): ActivationSnapshot {
  return {
    activated: latest !== undefined,
    latest: latest ? toActivationCall(latest) : null,
  };
}

/** Sum the completed-call buckets the 14-day chart already filters. */
export function windowTotals(days: UsageDay[]): { total: number; billable: number } {
  return days.reduce(
    (totals, day) => ({ total: totals.total + day.calls, billable: totals.billable + day.billable }),
    { total: 0, billable: 0 },
  );
}

/**
 * Dashboard read models. Pages and the activation endpoint call this instead of
 * the Store so "what is a call" and the quota period stay in one service.
 */
export async function loadDashboardData(userId: string, plan: Plan, options: { unmetered?: boolean } = {}) {
  const store = getStore();
  const period = currentPeriod();

  const [quota, summary, days, keys, recent] = await Promise.all([
    getQuota(store, userId, plan, "pick_fonts", undefined, options),
    store.usageSummary(userId, period),
    store.usageByDay(userId, 14),
    store.listApiKeys(userId),
    store.recentUsage(userId, 8),
  ]);

  // `recentUsage` only returns completed calls, so a quota hold cannot activate
  // the dashboard before its handler succeeds.
  return { quota, summary, days, keys, recent, activated: activationFrom(recent[0]).activated };
}

/** The live first-call check. Same completed-call definition as the dashboard. */
export async function loadActivation(userId: string): Promise<ActivationSnapshot> {
  const [latest] = await getStore().recentUsage(userId, 1);
  return activationFrom(latest);
}
