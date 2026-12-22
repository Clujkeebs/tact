import Link from "next/link";
import type { ReactNode } from "react";
import { MEMORY_LIMITS } from "@/lib/agent/memory";
import { formatUsd } from "@/lib/format";
import { PLANS, PLAN_ORDER, TRIAL_DAYS, TRIAL_PLAN, plansShown, trialIsLive, type PlanLimits } from "@/lib/plans";
import type { Plan } from "@/lib/types";
import { PlanButton } from "./plan-button";

const count = (value: number) => value.toLocaleString("en-US");

/** What 1,000 calls cost on a paid plan, from its own price and quota. */
function perThousand(plan: PlanLimits): string {
  return `$${((plan.priceMonthly / plan.callsPerMonth) * 1000).toFixed(2)}`;
}

/**
 * The plan whose action is the filled button, so a screen has one primary
 * action: starting free for a visitor, the next plan up for an account, and
 * the account's own plan when there is nothing above it to buy.
 */
function primaryPlan(currentPlan: Plan | undefined, billingEnabled: boolean): Plan {
  if (!currentPlan) return "free";
  const shown = plansShown(currentPlan);
  const next = shown[shown.indexOf(currentPlan) + 1];
  return billingEnabled && next ? next : currentPlan;
}

interface PlanAction {
  link?: { href: string; label: string };
  checkout?: { label: string; busyNote?: string };
  /** One line under the action: what pressing it does, or why there is nothing to press. */
  note?: ReactNode;
}

function planAction(planId: Plan, currentPlan: Plan | undefined, billingEnabled: boolean): PlanAction {
  const plan = PLANS[planId];
  const rank = PLAN_ORDER.indexOf(planId);
  const currentRank = currentPlan ? PLAN_ORDER.indexOf(currentPlan) : -1;

  if (currentPlan === planId) {
    return planId === "free"
      ? { link: { href: "/dashboard", label: "Open dashboard" } }
      : {
          link: { href: "/dashboard", label: "Manage plan" },
          note: "Change or cancel it in Manage billing.",
        };
  }

  if (currentPlan && rank < currentRank) {
    return {
      note:
        planId === "free"
          ? "To return to Free, cancel in Manage billing."
          : `To move down to ${plan.name}, use Manage billing.`,
    };
  }

  if (planId === "free") {
    return { link: { href: "/login?mode=signup&next=/dashboard", label: "Start free" }, note: "No card needed." };
  }

  if (!billingEnabled) {
    return {
      checkout: { label: `Join ${plan.name} waitlist` },
      note: "Not open yet. We write to you once, when it is.",
    };
  }

  // An account that already pays is moved at once: there is no checkout page to back out of.
  if (currentPlan && currentPlan !== "free") {
    return {
      checkout: { label: `Choose ${plan.name}`, busyNote: `Switching to ${plan.name}…` },
      note: "Switches your plan at once. Stripe prorates the difference on your next invoice.",
    };
  }

  return {
    // Without a plan the visitor may be signed out, or on a page that did not look: say what holds for both.
    checkout: { label: `Choose ${plan.name}`, busyNote: currentPlan ? "Opening Stripe's checkout page…" : undefined },
    note: currentPlan ? "Opens Stripe's checkout page." : "You pay on Stripe's checkout page, after you sign in.",
  };
}

/**
 * The plans as one price sheet. Name, price, the line under the name and the
 * feature rows all come from `PLANS`, so a change to a limit shows here without
 * an edit. On a phone the three prices come first, one short row each, and the
 * feature lists follow; on a wide screen each plan is a column.
 *
 * `children` is shown on a phone only, between the prices and the feature
 * lists: the place for what a page shows beside its title on a wide screen.
 */
export function PricingCards({
  currentPlan,
  billingEnabled,
  children,
}: {
  currentPlan?: Plan;
  billingEnabled: boolean;
  children?: ReactNode;
}) {
  const primary = primaryPlan(currentPlan, billingEnabled);
  const shown = plansShown(currentPlan);
  const trial = trialIsLive();
  const taglineOf = (plan: PlanLimits) => (trial && plan.id === "free" ? `Everything for ${TRIAL_DAYS} days, then a small free plan` : plan.tagline);
  const featuresOf = (plan: PlanLimits) =>
    trial && plan.id === "free"
      ? [`First ${TRIAL_DAYS} days: ${count(PLANS[TRIAL_PLAN].callsPerMonth)} calls a month and ${count(MEMORY_LIMITS[TRIAL_PLAN])} memories`, "After that, everything it learned is kept", ...plan.features]
      : plan.features;

  return (
    <div className="overflow-hidden rounded-panel border border-line/60 bg-surface/50">
      <div className={`grid ${shown.length === 2 ? "lg:grid-cols-2" : "lg:grid-cols-3"}`}>
        {shown.map((planId, index) => {
          const plan = PLANS[planId];
          const isCurrent = currentPlan === planId;
          const action = planAction(planId, currentPlan, billingEnabled);
          const filled = primary === planId;
          return (
            <div
              key={plan.id}
              className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-5 py-3.5 sm:px-6 lg:block lg:px-7 lg:pb-6 lg:pt-7 ${
                index > 0 ? "border-t border-line/40 lg:border-l lg:border-t-0" : ""
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h3 className="font-heading text-xl tracking-tight lg:text-2xl">{plan.name}</h3>
                  {isCurrent ? (
                    <span className="rounded-pill border border-accent/60 px-2 py-0.5 text-xs text-ink">Your plan</span>
                  ) : null}
                </div>
                <p className="mt-1 hidden text-sm text-muted lg:block">{taglineOf(plan)}</p>
                <p className="mt-0.5 flex items-baseline gap-1.5 lg:mt-6 lg:gap-2">
                  <span className="text-sm font-medium tabular-nums text-ink lg:font-heading lg:text-5xl lg:font-normal lg:leading-none lg:tracking-tight">
                    {formatUsd(plan.priceMonthly)}
                  </span>
                  <span className="text-sm text-muted">a month</span>
                </p>
                <p className="text-sm tabular-nums text-ink lg:mt-3 lg:text-base">
                  {trial && plan.id === "free" ? `${TRIAL_DAYS} days of everything, then ` : ""}
                  {count(plan.callsPerMonth)} calls a month
                </p>
                <p className="mt-0.5 hidden text-sm tabular-nums text-muted lg:block">
                  {plan.priceMonthly > 0
                    ? `${perThousand(plan)} for every 1,000 calls`
                    : trial
                      ? "No card. A trial that ends is never a bill"
                      : "Not a trial. The calls come back every month"}
                </p>
              </div>

              {/* On a phone the button sits beside the price and the line about it goes under the whole row. */}
              <div className="contents lg:mt-6 lg:block">
                {action.checkout ? (
                  <PlanButton
                    plan={plan.id}
                    label={action.checkout.label}
                    busyNote={action.checkout.busyNote}
                    billingEnabled={billingEnabled}
                    highlight={filled}
                    note={action.note}
                  />
                ) : (
                  <>
                    {action.link ? (
                      <Link
                        href={action.link.href}
                        className={`${filled ? "btn-primary" : "btn-ghost"} w-full min-w-[8.75rem] whitespace-nowrap !px-4`}
                      >
                        {action.link.label}
                      </Link>
                    ) : null}
                    {action.note ? (
                      <p className="col-span-2 text-xs leading-relaxed text-muted lg:mt-2.5">{action.note}</p>
                    ) : null}
                  </>
                )}
              </div>
            </div>
          );
        })}

        {children ? <div className="border-t border-line/40 px-5 py-4 sm:px-6 lg:hidden">{children}</div> : null}

        {shown.map((planId, index) => {
          const plan = PLANS[planId];
          return (
            <div
              key={plan.id}
              className={`border-t border-line/40 px-5 pb-5 pt-4 sm:px-6 lg:border-t-0 lg:px-7 lg:pb-7 lg:pt-0 ${
                index > 0 ? "lg:border-l" : ""
              }`}
            >
              {/* On a phone the list sits apart from its price, so it says whose it is. */}
              <p id={`plan-${plan.id}-includes`} className="text-sm lg:hidden">
                <span className="font-medium text-ink">{plan.name}.</span>{" "}
                <span className="text-muted">{taglineOf(plan)}</span>
              </p>
              <ul
                role="list"
                aria-labelledby={`plan-${plan.id}-includes`}
                className="mt-3 divide-y divide-line/30 border-t border-line/30 text-sm leading-snug lg:mt-0"
              >
                {featuresOf(plan).map((feature, featureIndex) => (
                  <li key={feature} className={`py-2.5 ${featureIndex === 0 ? "text-ink" : "text-muted"}`}>
                    {feature}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <p className="border-t border-line/40 px-5 py-3.5 text-sm leading-relaxed text-muted sm:px-6 lg:px-7">
        Every plan has every tool. A bigger plan lets you use and keep more.
      </p>
    </div>
  );
}

interface ComparisonRow {
  label: string;
  /** A few words on what the row counts, for a visitor who has not used Tact yet. */
  hint?: string;
  value: (plan: PlanLimits) => string;
}

export interface ComparisonExtraRow {
  label: string;
  hint?: string;
  values: Record<Plan, string>;
}

const COMPARISON: { title: string; rows: ComparisonRow[] }[] = [
  {
    title: "Calls",
    rows: [
      { label: "Price a month", value: (plan) => formatUsd(plan.priceMonthly) },
      { label: "Calls a month", value: (plan) => count(plan.callsPerMonth) },
      {
        label: "Price for 1,000 calls",
        value: (plan) => (plan.priceMonthly > 0 ? perThousand(plan) : "Not sold"),
      },
      { label: "Rate limit", hint: "Calls a minute, at most", value: (plan) => count(plan.rateLimitPerMinute) },
    ],
  },
  {
    title: "What Tact keeps for you",
    rows: [
      { label: "Memories", hint: "Your rules, lessons and preferences", value: (plan) => count(MEMORY_LIMITS[plan.id]) },
      { label: "Saved skills", hint: "Ways of working you asked it to keep", value: (plan) => count(plan.agent.savedSkills) },
      { label: "Runs in your history", value: (plan) => count(plan.agent.runHistory) },
      { label: "Agent setups", hint: "One for each app you connect", value: (plan) => count(plan.agent.setups) },
      {
        label: "Items in one setup",
        hint: "Servers, skills, plugins and connectors",
        value: (plan) => count(plan.agent.setupItems),
      },
    ],
  },
  {
    title: "Lookups an hour, not counted as calls",
    rows: [
      { label: "MCP server searches", value: (plan) => count(plan.research.mcpSearchesPerHour) },
      { label: "Source checks", value: (plan) => count(plan.research.sourceChecksPerHour) },
    ],
  },
];

/**
 * Every limit that differs between plans, side by side. Each cell is read from
 * `PLANS` or `MEMORY_LIMITS` when the page renders; `extraRows` lets a page add
 * what lives outside them (which tools a plan does not count).
 */
export function PlanComparison({
  currentPlan,
  extraRows = [],
}: {
  currentPlan?: Plan;
  extraRows?: ComparisonExtraRow[];
}) {
  const shown = plansShown(currentPlan);
  const groups = COMPARISON.map((group, index) => ({
    title: group.title,
    rows: [
      ...group.rows.map((row) => ({
        label: row.label,
        hint: row.hint,
        values: shown.map((planId) => row.value(PLANS[planId])),
      })),
      ...(index === 0
        ? extraRows.map((row) => ({
            label: row.label,
            hint: row.hint,
            values: shown.map((planId) => row.values[planId]),
          }))
        : []),
    ],
  }));

  return (
    <table className="w-full table-fixed border-collapse text-left text-sm">
      <caption className="sr-only">Plan limits side by side</caption>
      <colgroup>
        <col className="w-[40%] sm:w-[43%]" />
        {shown.map((planId) => (
          <col key={planId} />
        ))}
      </colgroup>
      <thead>
        <tr className="border-b border-line/60">
          <td className="py-3" />
          {shown.map((planId) => (
            <th key={planId} scope="col" className="px-2 py-3 align-bottom font-heading text-lg font-normal tracking-tight sm:px-4 sm:text-xl">
              {PLANS[planId].name}
              {currentPlan === planId ? (
                <span className="mt-1 block font-body text-xs tracking-normal text-muted">Your plan</span>
              ) : null}
            </th>
          ))}
        </tr>
      </thead>
      {groups.map((group) => (
        <tbody key={group.title}>
          <tr>
            <th scope="rowgroup" colSpan={shown.length + 1} className="pb-2 pt-7 text-sm font-medium text-ink">
              {group.title}
            </th>
          </tr>
          {group.rows.map((row) => (
            <tr key={row.label} className="border-t border-line/30">
              <th scope="row" className="py-3 pr-3 align-top font-normal text-muted">
                <span className="text-ink">{row.label}</span>
                {row.hint ? <span className="mt-0.5 block break-words text-xs leading-snug">{row.hint}</span> : null}
              </th>
              {row.values.map((value, index) => (
                <td
                  key={shown[index]}
                  className={`px-2 py-3 align-top tabular-nums sm:px-4 ${
                    currentPlan === shown[index] ? "text-ink" : "text-ink/85"
                  }`}
                >
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  );
}
