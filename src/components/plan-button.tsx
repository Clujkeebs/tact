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
  inverse = false,
}: {
  plan: Plan;
  label: string;
  billingEnabled: boolean;
  highlight?: boolean;
  /** For a button that sits on the accent colour. */
  inverse?: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function checkout() {
    // A click on an upgrade CTA is the funnel event, even when this deployment
    // has not configured Stripe yet. Consent-gated and never blocks checkout.
    trackEvent("upgrade_click", { plan });
    if (!billingEnabled) {
      setError("Paid plans open shortly. Start free now and upgrade from your dashboard.");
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
    <div>
      <button
        type="button"
        onClick={checkout}
        disabled={loading}
        className={`w-full rounded-full py-3 text-sm font-medium transition disabled:opacity-60 ${
          inverse
            ? "bg-accent-ink text-accent hover:opacity-90"
            : highlight
            ? "bg-accent text-accent-ink hover:brightness-105"
            : "border border-line/60 text-ink hover:border-ink/40 hover:bg-elevated/60"
        }`}
      >
        {loading ? "Opening checkout…" : label}
      </button>
      {error ? (
        <p role="alert" className="mt-2 text-center text-xs leading-snug opacity-80">
          {error}
        </p>
      ) : null}
    </div>
  );
}
