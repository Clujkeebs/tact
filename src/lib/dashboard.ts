import { getStore } from "./store";
import { currentPeriod, getQuota } from "./usage";
import type { Plan } from "./types";

/**
 * Dashboard read model. Pages call this instead of the Store so query shapes and
 * the quota period stay in one service, not in the UI layer.
 */
export async function loadDashboardData(userId: string, plan: Plan) {
  const store = getStore();
  const period = currentPeriod();

  const [quota, summary, days, keys, recent] = await Promise.all([
    getQuota(store, userId, plan, "pick_fonts"),
    store.usageSummary(userId, period),
    store.usageByDay(userId, 14),
    store.listApiKeys(userId),
    store.recentUsage(userId, 8),
  ]);

  return { quota, summary, days, keys, recent };
}
