"use client";

import { useState } from "react";
import type { Plan } from "@/lib/types";

/**
 * Starts Stripe Checkout. Signed-out visitors are sent to /login first; if billing
 * is not configured on this deployment the button explains that instead of failing
 * silently.
 */
export function PlanButton({
  plan,
  label,
  billingEnabled,
  highlight = false,
}: {
  plan: Plan;
  label: string;
  billingEnabled: boolean;
  highlight?: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function checkout() {
    if (!billingEnabled) {
      setError("Billing is not configured on this deployment. See the README to add Stripe keys.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const payload = (await response.json()) as { url?: string; error?: { message?: string } };
      if (response.status === 401) {
        window.location.href = "/login?next=/pricing";
        return;
      }
      if (!response.ok || !payload.url) {
        setError(payload.error?.message ?? "Checkout is unavailable right now.");
        setLoading(false);
        return;
      }
      window.location.href = payload.url;
    } catch {
      setError("Network error. Try again.");
      setLoading(false);
    }
  }

  return (
    <div className="mt-6">
      <button
        type="button"
        onClick={checkout}
        disabled={loading}
        className={`w-full rounded-full py-2.5 text-sm font-medium transition disabled:opacity-60 ${
          highlight
            ? "bg-accent text-accent-ink hover:brightness-105"
            : "border border-line/60 text-ink hover:border-ink/40 hover:bg-elevated/60"
        }`}
      >
        {loading ? "Opening checkout…" : label}
      </button>
      {error ? <p className="mt-2 text-center text-[11px] leading-snug text-muted">{error}</p> : null}
    </div>
  );
}
