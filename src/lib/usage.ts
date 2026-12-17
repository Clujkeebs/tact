import { activateIfDue, referralStanding } from "./referrals";
import { unmeteredDeployment } from "./env";
import { planLabel, planLimits, upgradeOptions, upgradeMessage } from "./plans";
import { isUnlimitedTool } from "./tool-plans";
import type { Plan } from "./types";
import type { Store } from "./store/types";

/** Quota accounting. Monthly windows are UTC calendar months. */

export class UsageLimitError extends Error {
  readonly status = 429;
  readonly code = "usage_limit_exceeded";
  constructor(
    message: string,
    readonly details: {
      tool: string;
      plan: Plan;
      used: number;
      limit: number;
      period: string;
      resets_at: string;
      upgrade: ReturnType<typeof buildUpgradeBlock>;
    },
  ) {
    super(message);
    this.name = "UsageLimitError";
  }
}

export function currentPeriod(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function nextPeriodStart(period: string): string {
  const [year, month] = period.split("-").map(Number);
  const next = new Date(Date.UTC(year, month, 1));
  return next.toISOString();
}

export interface QuotaState {
  plan: Plan;
  period: string;
  used: number;
  limit: number;
  remaining: number;
  unlimited: boolean;
  allowed: boolean;
  resets_at: string;
}

export function buildUpgradeBlock(opts: {
  plan: Plan;
  used: number;
  limit: number;
  period: string;
  appUrl: string;
  tool?: string;
}) {
  const options = upgradeOptions(opts.plan);
  const next = options[0] ?? null;
  const resetsAt = nextPeriodStart(opts.period);
  const base = opts.appUrl.replace(/\/+$/, "");
  return {
    needed: true,
    recommended_plan: next?.plan ?? null,
    message: upgradeMessage({
      current: opts.plan,
      appUrl: base,
      used: opts.used,
      limit: opts.limit,
      resetsAt,
    }),
    // `?buy=` is what the pricing page reads to open checkout for that plan.
    url: next ? `${base}/pricing?buy=${next.plan}` : `${base}/pricing`,
    resets_at: resetsAt,
    plans: options.map((p) => ({
      plan: p.plan,
      price_monthly_usd: p.price_monthly_usd,
      calls_per_month: p.calls_per_month,
    })),
  };
}

export async function getQuota(
  store: Store,
  userId: string,
  plan: Plan,
  tool: string,
  now: Date = new Date(),
  options: { unmetered?: boolean } = {},
): Promise<QuotaState> {
  const period = currentPeriod(now);
  const used = await store.countBillableUsage(userId, period);
  let bonus = 0;
  try {
    await activateIfDue(store, userId, used);
    bonus = (await referralStanding(store, userId)).bonus_calls;
  } catch (error) {
    // A referral read must never block a call; the account keeps its plan quota.
    console.warn("[tact] referral bonus skipped", error);
  }
  const limit = planLimits(plan).callsPerMonth + bonus;
  const unlimited = options.unmetered === true || unmeteredDeployment() || isUnlimitedTool(plan, tool);
  return {
    plan,
    period,
    used,
    limit,
    remaining: Math.max(0, limit - used),
    unlimited,
    allowed: unlimited || used < limit,
    resets_at: nextPeriodStart(period),
  };
}

/** Build the structured 429 shared by the pre-check and the atomic reservation. */
export function quotaLimitError(opts: {
  plan: Plan;
  tool: string;
  appUrl: string;
  used: number;
  limit: number;
  period: string;
}): UsageLimitError {
  const upgrade = buildUpgradeBlock({
    plan: opts.plan,
    used: opts.used,
    limit: opts.limit,
    period: opts.period,
    appUrl: opts.appUrl,
    tool: opts.tool,
  });
  return new UsageLimitError(upgrade.message, {
    tool: opts.tool,
    plan: opts.plan,
    used: opts.used,
    limit: opts.limit,
    period: opts.period,
    resets_at: nextPeriodStart(opts.period),
    upgrade,
  });
}

/**
 * Throw a structured 429 when the account is out of quota for this tool.
 * `known` lets the caller pass the quota it already read, avoiding a second COUNT.
 */
export async function assertQuota(
  store: Store,
  userId: string,
  plan: Plan,
  tool: string,
  appUrl: string,
  now: Date = new Date(),
  known?: QuotaState,
): Promise<QuotaState> {
  const quota = known ?? (await getQuota(store, userId, plan, tool, now));
  if (quota.allowed) return quota;
  throw quotaLimitError({
    plan,
    tool,
    appUrl,
    used: quota.used,
    limit: quota.limit,
    period: quota.period,
  });
}

/** Share of the monthly quota from which a response starts to mention it. */
const NOTICE_FROM = 0.8;

/**
 * One line an agent can pass on once most of the month's calls are used, e.g.
 * "40 of 50 calls used this month. Resets 2027-01-01." or "1,600 of 2,000 ...",
 * the way the dashboard writes it. Empty below 80% and for unmetered accounts,
 * so a response never warns about a limit that is far away.
 */
export function usageNotice(quota: Pick<QuotaState, "used" | "limit" | "unlimited" | "resets_at">): string {
  if (quota.unlimited || quota.limit <= 0 || quota.used < quota.limit * NOTICE_FROM) return "";
  return `${quota.used.toLocaleString("en-US")} of ${quota.limit.toLocaleString("en-US")} calls used this month. Resets ${quota.resets_at.slice(0, 10)}.`;
}

/** Usage payload attached to every successful tool response. */
export function usageMeta(quota: QuotaState) {
  return {
    plan: quota.plan,
    plan_name: planLabel(quota.plan),
    period: quota.period,
    used: quota.used,
    limit: quota.limit,
    remaining: quota.remaining,
    unlimited: quota.unlimited,
    resets_at: quota.resets_at,
    // `used` is the monthly cap, not a completed-call count: it includes
    // billable rows that have not completed (in flight or stranded). Callers
    // must not present it as "calls".
    basis: "quota" as const,
    window: "month" as const,
  };
}

