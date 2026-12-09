"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { markUpgradePending, trackEvent } from "@/lib/analytics/client";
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
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function checkout() {
    // A click on an upgrade CTA is the funnel event, even when this deployment
    // has not configured Stripe yet. Consent-gated and never blocks checkout.
    trackEvent("upgrade_click", { plan });
    if (!billingEnabled) {
      setError("Billing is not configured on this deployment. See the README to add Stripe keys.");
      return;
    }
    setLoading(true);
    setError(null);
    markUpgradePending();
    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const payload = (await response.json()) as { url?: string; error?: { message?: string } };
      if (response.status === 401) {
        router.push("/login?next=/pricing");
        return;
      }
      if (!response.ok || !payload.url) {
        setError(payload.error?.message ?? "Checkout is unavailable right now.");
        setLoading(false);
        return;
      }
      window.location.assign(payload.url);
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
      {error ? (
        <p role="alert" className="mt-2 text-center text-[11px] leading-snug text-muted">
          {error}
        </p>
      ) : null}
    </div>
  );
}
