import Link from "next/link";
import { formatUsd } from "@/lib/format";
import { MEMORY_LIMITS } from "@/lib/agent/memory";
import { PLANS, PLAN_ORDER } from "@/lib/plans";
import type { Plan } from "@/lib/types";
import { PlanButton } from "./plan-button";

const SUPPORT: Record<Plan, string> = { free: "Community", pro: "Email, 2 business days", builder: "Priority email" };
const FOR: Record<Plan, string> = {
  free: "Try every tool on a real project.",
  pro: "One agent, working every day.",
  builder: "Several agents, or one that never stops.",
};

function rows(planId: Plan): [string, string][] {
  const plan = PLANS[planId];
  return [
    ["Calls each month", plan.callsPerMonth.toLocaleString("en-US")],
    ["Memories kept", MEMORY_LIMITS[planId].toLocaleString("en-US")],
    ["Rate limit", `${plan.rateLimitPerMinute} a minute`],
    ["MCP searches", `${plan.research.mcpSearchesPerHour} an hour`],
    ["Source checks", `${plan.research.sourceChecksPerHour} an hour`],
    ["Support", SUPPORT[planId]],
  ];
}

export function PricingCards({
  currentPlan,
  billingEnabled,
}: {
  currentPlan?: Plan;
  billingEnabled: boolean;
}) {
  return (
    <div>
      <div className="grid items-stretch gap-4 md:grid-cols-3">
        {PLAN_ORDER.map((planId) => {
          const plan = PLANS[planId];
          const highlighted = planId === "pro";
          const isCurrent = currentPlan === planId;
          const perThousand = plan.priceMonthly > 0 ? (plan.priceMonthly / plan.callsPerMonth) * 1000 : 0;
          return (
            <article
              key={plan.id}
              className={`relative flex flex-col rounded-panel border p-6 sm:p-7 ${
                highlighted ? "border-accent bg-accent text-accent-ink" : "border-line/50 bg-background"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-heading text-2xl tracking-tight">{plan.name}</h3>
                {isCurrent ? (
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs ${highlighted ? "border-accent-ink/40" : "border-line/60 text-muted"}`}>
                    Your plan
                  </span>
                ) : highlighted ? (
                  <span className="rounded-full bg-accent-ink px-2.5 py-0.5 text-xs text-accent">Recommended</span>
                ) : null}
              </div>
              <p className={`mt-1.5 text-sm ${highlighted ? "text-accent-ink/80" : "text-muted"}`}>{FOR[planId]}</p>

              <p className="mt-7 flex items-end gap-2">
                <span className="font-heading text-6xl leading-none tabular-nums tracking-tight">{formatUsd(plan.priceMonthly)}</span>
                <span className={`pb-1.5 text-sm ${highlighted ? "text-accent-ink/80" : "text-muted"}`}>a month</span>
              </p>
              <p className={`mt-2 text-sm ${highlighted ? "text-accent-ink/80" : "text-muted"}`}>
                {plan.priceMonthly > 0 ? `$${perThousand.toFixed(2)} for every 1,000 calls` : "No card needed"}
              </p>

              <dl className={`mt-7 flex-1 divide-y text-sm ${highlighted ? "divide-accent-ink/15" : "divide-line/40"}`}>
                {rows(planId).map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-4 py-2.5">
                    <dt className={highlighted ? "text-accent-ink/80" : "text-muted"}>{label}</dt>
                    <dd className="text-right font-medium tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>

              {plan.id === "free" ? (
                <Link
                  href={isCurrent ? "/dashboard" : "/login?next=/dashboard"}
                  className="mt-7 block w-full rounded-full border border-line/60 py-3 text-center text-sm font-medium text-ink transition hover:border-ink/50 hover:bg-elevated/60"
                >
                  {isCurrent ? "Open dashboard" : "Start free"}
                </Link>
              ) : isCurrent ? (
                <Link
                  href="/dashboard"
                  className={`mt-7 block w-full rounded-full py-3 text-center text-sm font-medium ${
                    highlighted ? "bg-accent-ink text-accent" : "border border-line/60 text-ink"
                  }`}
                >
                  Manage plan
                </Link>
              ) : (
                <div className="mt-7">
                  <PlanButton plan={plan.id} label={`Choose ${plan.name}`} billingEnabled={billingEnabled} inverse={highlighted} />
                </div>
              )}
            </article>
          );
        })}
      </div>
      <p className="mx-auto mt-6 max-w-[70ch] text-center text-sm text-muted">
        Every plan has every tool over MCP and REST: memory, plan review, rules export, mission mode, 200+ skills,
        design specs, templates and the quality gate. Mission steps and cache hits never use a call.
      </p>
    </div>
  );
}
