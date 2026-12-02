import type { Plan } from "./types";

/**
 * Plans and quotas.
 *
 * Quotas are monthly, per account, and attributed to the API key that made the
 * call (see usage_logs). The numbers here are the single source of truth for
 * enforcement, the pricing page, the docs and the upgrade message an agent sees.
 */
export interface PlanLimits {
  id: Plan;
  name: string;
  priceMonthly: number;
  callsPerMonth: number;
  rateLimitPerMinute: number;
  /** Builder gets unlimited audit_page */
  unlimitedTools: string[];
  priority: boolean;
  tagline: string;
  features: string[];
}

export const PLANS: Record<Plan, PlanLimits> = {
  free: {
    id: "free",
    name: "Free",
    priceMonthly: 0,
    callsPerMonth: 50,
    rateLimitPerMinute: 30,
    unlimitedTools: [],
    priority: false,
    tagline: "Evaluate the whole toolkit",
    features: [
      "50 calls / month",
      "All six tools",
      "Full JSON + MCP access",
      "Community support",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    priceMonthly: 9,
    callsPerMonth: 2000,
    rateLimitPerMinute: 120,
    unlimitedTools: [],
    priority: false,
    tagline: "For one agent, in production",
    features: [
      "2,000 calls / month",
      "All six tools",
      "Cache hits are free",
      "Email support, 2 business days",
    ],
  },
  builder: {
    id: "builder",
    name: "Builder",
    priceMonthly: 29,
    callsPerMonth: 10000,
    rateLimitPerMinute: 300,
    unlimitedTools: ["audit_page"],
    priority: true,
    tagline: "For teams shipping with agents",
    features: [
      "10,000 calls / month",
      "audit_page unlimited",
      "Priority rate limit (300/min) + support",
      "All tools, all endpoints",
    ],
  },
};

export const PLAN_ORDER: Plan[] = ["free", "pro", "builder"];

export function planLimits(plan: Plan): PlanLimits {
  return PLANS[plan] ?? PLANS.free;
}

export function isPlan(value: unknown): value is Plan {
  return value === "free" || value === "pro" || value === "builder";
}

/** Tools that never consume quota on a given plan. */
export function isUnlimitedTool(plan: Plan, tool: string): boolean {
  return planLimits(plan).unlimitedTools.includes(tool);
}

/** Human label used in emails, the dashboard and tool responses. */
export function planLabel(plan: Plan): string {
  return planLimits(plan).name;
}

export interface UpgradePlanOption {
  plan: Plan;
  name: string;
  price_monthly_usd: number;
  calls_per_month: number;
}

export function upgradeOptions(current: Plan): UpgradePlanOption[] {
  const startIndex = PLAN_ORDER.indexOf(current);
  return PLAN_ORDER.filter((p) => PLAN_ORDER.indexOf(p) > startIndex).map((p) => {
    const limits = planLimits(p);
    return {
      plan: p,
      name: limits.name,
      price_monthly_usd: limits.priceMonthly,
      calls_per_month: limits.callsPerMonth,
    };
  });
}

/**
 * The exact sentence an agent should relay to its user. Written to be quoted
 * verbatim inside a chat message, so it names the price, the new quota and the URL.
 */
export function upgradeMessage(opts: {
  current: Plan;
  required?: Plan;
  appUrl: string;
  used: number;
  limit: number;
  resetsAt: string;
}): string {
  const { current, appUrl, used, limit, resetsAt } = opts;
  const options = upgradeOptions(current);

  // Builder is the top self-serve plan: there is nothing to upgrade to.
  if (!opts.required && options.length === 0) {
    return (
      `Monthly limit reached: ${used}/${limit} calls on the ${planLabel(current)} plan (resets ${resetsAt.slice(0, 10)}). ` +
      `${planLabel(current)} is the highest self-serve plan — tell your user to contact support for a higher limit, ` +
      `or wait for the next billing period.`
    );
  }

  const next = opts.required ? planLimits(opts.required) : planLimits(options[0].plan);
  return (
    `Monthly limit reached: ${used}/${limit} calls on the ${planLabel(current)} plan (resets ${resetsAt.slice(0, 10)}). ` +
    `Tell your user they can upgrade to ${next.name} ($${next.priceMonthly}/mo, ${next.callsPerMonth.toLocaleString("en-US")} calls) ` +
    `at ${appUrl}/pricing?plan=${next.id} — or wait for the next billing period.`
  );
}
