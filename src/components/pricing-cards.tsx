import Link from "next/link";
import { formatUsd } from "@/lib/format";
import { PLANS, PLAN_ORDER } from "@/lib/plans";
import type { Plan } from "@/lib/types";
import { PlanButton } from "./plan-button";

/**
 * The three plans. Name, price, the line under the name and the feature rows
 * all come from `PLANS`, so a change to a limit shows here without an edit.
 */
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
              <p className={`mt-1.5 text-sm ${highlighted ? "text-accent-ink/80" : "text-muted"}`}>{plan.tagline}</p>

              <p className="mt-7 flex items-end gap-2">
                <span className="font-heading text-6xl leading-none tabular-nums tracking-tight">{formatUsd(plan.priceMonthly)}</span>
                <span className={`pb-1.5 text-sm ${highlighted ? "text-accent-ink/80" : "text-muted"}`}>a month</span>
              </p>
              <p className={`mt-2 text-sm ${highlighted ? "text-accent-ink/80" : "text-muted"}`}>
                {plan.priceMonthly > 0 ? `$${perThousand.toFixed(2)} for every 1,000 calls` : "No card needed"}
              </p>

              <ul
                role="list"
                aria-label={`What ${plan.name} includes`}
                className={`mt-7 flex-1 divide-y border-t text-sm leading-snug ${
                  highlighted ? "divide-accent-ink/15 border-accent-ink/15" : "divide-line/40 border-line/40"
                }`}
              >
                {plan.features.map((feature, index) => (
                  <li key={feature} className={`py-2.5 ${index === 0 ? "font-medium" : ""}`}>
                    {feature}
                  </li>
                ))}
              </ul>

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
      <p className="mx-auto mt-6 max-w-[70ch] text-center text-sm leading-relaxed text-muted">
        Every plan has every tool. The loop runs over MCP, and the design tools also answer over REST. What changes
        between plans is volume: calls, how much Tact keeps, rate limits and support.
      </p>
    </div>
  );
}
