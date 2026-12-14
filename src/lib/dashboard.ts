import { ACTIVATION_TOOL, toActivationCall, type ActivationSnapshot } from "./activation";
import { readInventory } from "./agent/inventory";
import { readMemories, type Memory } from "./agent/memory";
import { listRuns } from "./agent/run";
import { listUserSkills } from "./agent/user-skills";
import { getStore } from "./store";
import { currentPeriod, getQuota } from "./usage";
import type { Plan, UsageDay, UsageRecord } from "./types";

/** How many dashboard rows the recent-calls list shows. */
const RECENT_ROWS = 8;

/**
 * How far back the activation check reads. An account that is not connected
 * yet has few rows; the window only has to reach past the design tool calls
 * someone may have made by hand before their agent's first `start`.
 */
const ACTIVATION_WINDOW = 50;

/**
 * One predicate for "has this account's agent started a task", used by both
 * readers: the newest completed `start` call in the usage log. A design tool
 * call on its own proves a key works, not that an agent runs through Tact.
 */
function activationFrom(rows: UsageRecord[]): ActivationSnapshot {
  const start = rows.find((row) => row.tool === ACTIVATION_TOOL);
  return {
    activated: start !== undefined,
    latest: start ? toActivationCall(start) : null,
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
    store.recentUsage(userId, ACTIVATION_WINDOW),
  ]);

  // `recentUsage` only returns completed calls, so a quota hold cannot activate
  // the dashboard before its handler succeeds. The month's summary counts
  // completed calls too, and covers a `start` older than the recent window.
  const activated = activationFrom(recent).activated || (summary.by_tool[ACTIVATION_TOOL] ?? 0) > 0;
  return { quota, summary, days, keys, recent: recent.slice(0, RECENT_ROWS), activated };
}

/**
 * What the dashboard's "Your agent" section shows: the setup each client
 * synced, the run log, the memories and the saved skills. All four are read
 * for the one account whose id is passed in, and a part that cannot be read
 * comes back empty, so one bad document cannot take the dashboard down.
 */
export async function loadAgentData(userId: string) {
  const store = getStore();
  const [inventory, runs, memories, skills] = await Promise.all([
    readInventory(store, userId),
    // The whole kept log: the plan already bounds it, and the record line counts all of it.
    listRuns(store, userId, Number.MAX_SAFE_INTEGER),
    readMemories(store, userId).catch((): Memory[] => []),
    listUserSkills(store, userId),
  ]);
  return { inventory, runs, memories, skills };
}

/** The live first-run check. Same completed-call definition as the dashboard. */
export async function loadActivation(userId: string): Promise<ActivationSnapshot> {
  return activationFrom(await getStore().recentUsage(userId, ACTIVATION_WINDOW));
}
