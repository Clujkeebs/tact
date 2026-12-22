import { formatUsd } from "./format";
import type { Plan } from "./types";

/**
 * Plans and quotas.
 *
 * Quotas are monthly, per account, and attributed to the API key that made the
 * call (see usage_logs). The numbers here are the single source of truth for
 * enforcement, the pricing page, the docs and the upgrade message an agent sees.
 * Tool-specific gates live on the registry and are derived in `tool-plans.ts`.
 */
export interface PlanLimits {
  id: Plan;
  name: string;
  priceMonthly: number;
  callsPerMonth: number;
  rateLimitPerMinute: number;
  priority: boolean;
  tagline: string;
  features: string[];
  /** Hourly caps for the network-reaching research tools (find_mcp_servers, check_sources). */
  research: { mcpSearchesPerHour: number; sourceChecksPerHour: number };
  /**
   * What the agent manager keeps per account: finished runs in the log, skills
   * the user saved, clients with a synced setup, and items per client setup.
   */
  agent: { runHistory: number; savedSkills: number; setups: number; setupItems: number };
}

export const PLANS: Record<Plan, PlanLimits> = {
  free: {
    id: "free",
    name: "Free",
    priceMonthly: 0,
    callsPerMonth: 50,
    rateLimitPerMinute: 30,
    priority: false,
    tagline: "Try it on real work",
    features: [
      "50 calls a month. A run is one call",
      "Your rules, lessons and preferences: 25 memories",
      "3 saved skills",
      "1 agent setup (your servers, skills, plugins, connectors)",
      "The built-in skills library",
      "Design tools included",
    ],
    research: { mcpSearchesPerHour: 20, sourceChecksPerHour: 10 },
    agent: { runHistory: 20, savedSkills: 3, setups: 1, setupItems: 80 },
  },
  pro: {
    id: "pro",
    name: "Pro",
    priceMonthly: 7,
    callsPerMonth: 2000,
    rateLimitPerMinute: 120,
    priority: false,
    tagline: "For one person and their agents",
    features: [
      "2,000 calls a month",
      "300 memories",
      "100 saved skills",
      "5 agent setups (one per client)",
      "Run history: last 200 runs",
      "Email support, 2 business days",
    ],
    research: { mcpSearchesPerHour: 60, sourceChecksPerHour: 30 },
    agent: { runHistory: 200, savedSkills: 100, setups: 5, setupItems: 600 },
  },
  builder: {
    id: "builder",
    name: "Builder",
    priceMonthly: 19,
    callsPerMonth: 10000,
    rateLimitPerMinute: 300,
    priority: true,
    tagline: "For heavy daily use",
    features: [
      "10,000 calls a month",
      "1,000 memories",
      "500 saved skills",
      "20 agent setups",
      "Run history: last 1,000 runs",
      "Priority rate limit (300/min) and support",
    ],
    research: { mcpSearchesPerHour: 300, sourceChecksPerHour: 150 },
    agent: { runHistory: 1000, savedSkills: 500, setups: 20, setupItems: 3000 },
  },
};

export const PLAN_ORDER: Plan[] = ["free", "pro", "builder"];

/** True once the 14-day trial has been switched on, by a date in TRIAL_STARTS_AT. Unset or unreadable means off. */
export function trialIsLive(now: Date = new Date()): boolean {
  const from = Date.parse(process.env.TRIAL_STARTS_AT?.trim() ?? "");
  return Number.isFinite(from) && from <= now.getTime();
}

/** Plans a new buyer can choose. With the trial on there is one price: Pro stays for whoever already has it. */
export const forSale = (plan: Plan, now?: Date): boolean => plan !== "free" && !(plan === "pro" && trialIsLive(now));

/** How long the trial lasts, and the plan whose limits it runs at. Its monthly calls are the fair-use cap. */
export const TRIAL_DAYS = 14;
export const TRIAL_PLAN: Plan = "pro";

/** Plans a page lists: Free, what is for sale, and the plan the reader already pays for. */
export const plansShown = (current?: Plan): Plan[] => PLAN_ORDER.filter((plan) => plan === "free" || plan === current || forSale(plan));

/** The trial in one sentence, or null while it is switched off. */
export function trialSentence(): string | null {
  if (!trialIsLive()) return null;
  return `Every tool free for ${TRIAL_DAYS} days, up to ${PLANS[TRIAL_PLAN].callsPerMonth.toLocaleString("en-US")} calls a month. No card needed.`;
}

export function planLimits(plan: Plan): PlanLimits {
  return PLANS[plan] ?? PLANS.free;
}

export function isPlan(value: unknown): value is Plan {
  return value === "free" || value === "pro" || value === "builder";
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
  return PLAN_ORDER.filter((p) => PLAN_ORDER.indexOf(p) > startIndex && forSale(p)).map((p) => {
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
  const { current, used, limit, resetsAt } = opts;
  const options = upgradeOptions(current);
  const base = opts.appUrl.replace(/\/+$/, "");
  // "2,000/2,000", written the way the plan table and the other limit messages write numbers.
  const reached =
    `Monthly quota reached: ${used.toLocaleString("en-US")}/${limit.toLocaleString("en-US")} ` +
    `on the ${planLabel(current)} plan (resets ${resetsAt.slice(0, 10)}). `;

  // Builder is the top self-serve plan: there is nothing to upgrade to, so it says who to ask.
  // Every link ends its message: punctuation right after a URL gets swept into it by clients that auto-link.
  if (!opts.required && options.length === 0) {
    return (
      reached +
      `${planLabel(current)} is the highest self-serve plan. Tell your user they can wait for next month, ` +
      `or contact support for a higher limit: ${base}/contact`
    );
  }

  const next = opts.required ? planLimits(opts.required) : planLimits(options[0].plan);
  return (
    reached +
    `Tell your user they can upgrade to ${next.name} (${formatUsd(next.priceMonthly)} a month, ${next.callsPerMonth.toLocaleString("en-US")} calls) ` +
    `or wait for next month. Upgrade: ${base}/pricing?buy=${next.id}`
  );
}

/**
 * One sentence for a per-plan limit that was just hit (memory full, saved
 * skills full, setup truncated). Written to be quoted to the user as it is: it
 * names the next plan, its price, what it keeps, and a link that opens
 * checkout. On Builder there is nothing to upgrade to, so it says who to ask
 * instead: support, with the contact page.
 *
 * `what` finishes the sentence "<Plan> (<price> a month) ...", for example
 * "keeps 100 saved skills". Pass a function to read the number from the next
 * plan's limits.
 */
export function limitUpgradeNote(plan: Plan, appUrl: string, what: string | ((next: PlanLimits) => string)): string {
  const option = upgradeOptions(plan)[0];
  const base = appUrl.replace(/\/+$/, "");
  if (!option) return `Tell the user: ${planLabel(plan)} is the highest self-serve plan. For a higher limit, contact support: ${base}/contact`;
  const next = planLimits(option.plan);
  const phrase = (typeof what === "function" ? what(next) : what).trim().replace(/[.\s]+$/, "");
  return `Tell the user: ${next.name} (${formatUsd(next.priceMonthly)} a month) ${phrase}. Upgrade: ${base}/pricing?buy=${next.id}`;
}
