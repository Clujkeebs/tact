import Link from "next/link";
import { formatUsd } from "@/lib/format";
import { PLANS, PLAN_ORDER } from "@/lib/plans";
import type { Plan } from "@/lib/types";
import { PlanButton } from "./plan-button";

export function PricingCards({
  currentPlan,
  billingEnabled,
}: {
  currentPlan?: Plan;
  billingEnabled: boolean;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {PLAN_ORDER.map((planId) => {
        const plan = PLANS[planId];
        const highlighted = planId === "pro";
        const isCurrent = currentPlan === planId;
        return (
          <article
            key={plan.id}
            className={`relative flex flex-col rounded-panel border p-6 ${
              highlighted
                ? "border-accent/50 bg-elevated/80 ring-1 ring-accent/15"
                : "border-line/40 bg-surface/60"
            }`}
          >
            {highlighted ? (
              <span className="absolute -top-2.5 left-6 rounded-full bg-accent px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-wide text-accent-ink">
                Most popular
              </span>
            ) : null}
            <div className="flex items-baseline justify-between">
              <h3 className="font-heading text-lg tracking-tight">{plan.name}</h3>
              {isCurrent ? (
                <span className="rounded-full border border-line/50 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted">
                  Current
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-muted">{plan.tagline}</p>
            <p className="mt-5 flex items-baseline gap-1">
              <span className="font-heading text-4xl tabular-nums tracking-tight">
                {formatUsd(plan.priceMonthly)}
              </span>
              <span className="text-xs text-muted">/month</span>
            </p>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-wide text-muted">
              {plan.callsPerMonth.toLocaleString("en-US")} calls / month
            </p>
            <ul className="mt-5 flex-1 space-y-2 text-sm text-muted">
              {plan.features.map((feature) => (
                <li key={feature} className="flex gap-2">
                  <span className="mt-[3px] text-accent" aria-hidden="true">
                    ✓
                  </span>
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            {plan.id === "free" ? (
              <Link
                href={isCurrent ? "/dashboard" : "/login?next=/dashboard"}
                className="mt-6 block w-full rounded-full border border-line/60 py-2.5 text-center text-sm text-ink transition hover:border-ink/40 hover:bg-elevated/60"
              >
                {isCurrent ? "Open dashboard" : "Start free — no card"}
              </Link>
            ) : isCurrent ? (
              <Link
                href="/dashboard"
                className={`mt-6 block w-full rounded-full py-2.5 text-center text-sm font-medium ${
                  highlighted ? "bg-accent text-accent-ink" : "border border-line/60 text-ink"
                }`}
              >
                Manage plan
              </Link>
            ) : (
              <PlanButton
                plan={plan.id}
                label={`Choose ${plan.name}`}
                billingEnabled={billingEnabled}
                highlight={highlighted}
              />
            )}
          </article>
        );
      })}
    </div>
  );
}
