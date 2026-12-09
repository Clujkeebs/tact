"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Plan } from "@/lib/types";

/** Local-dev only: switch plan without Stripe to exercise quotas in the UI. */
export function DevPlanSwitch({ current }: { current: Plan }) {
  const router = useRouter();
  const [loading, setLoading] = useState<Plan | null>(null);

  async function setPlan(plan: Plan) {
    setLoading(plan);
    try {
      await fetch("/api/dev/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      router.refresh();
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="rounded-card border border-dashed border-warning/40 bg-warning/5 p-3">
      <p className="font-mono text-[10px] uppercase tracking-wide text-warning">Dev only</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {(["free", "pro", "builder"] as Plan[]).map((plan) => (
          <button
            key={plan}
            type="button"
            onClick={() => setPlan(plan)}
            disabled={loading !== null}
            className={`rounded-full px-3 py-1 text-xs capitalize transition ${
              current === plan
                ? "bg-warning text-background"
                : "border border-line/50 text-muted hover:text-ink"
            } disabled:opacity-60`}
          >
            {loading === plan ? "…" : plan}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[10px] leading-snug text-muted">Switches the stored plan locally. Disabled in production.</p>
    </div>
  );
}
