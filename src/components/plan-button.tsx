"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { markUpgradePending, trackEvent } from "@/lib/analytics/client";
import type { Plan } from "@/lib/types";

/** One automatic checkout per page load, however many buttons a page shows for the plan. */
let autoStarted = false;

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
        // Come straight back to this plan's checkout after signing in, without a second click.
        router.push(`/login?next=${encodeURIComponent(`/pricing?buy=${plan}`)}`);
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

  // Arriving with ?buy=<plan> (after sign-in, or from an upgrade link) opens checkout at once.
  // ?plan=<plan> is the older spelling of the same link and still works.
  useEffect(() => {
    const url = new URL(window.location.href);
    const asked = url.searchParams.get("buy") ?? url.searchParams.get("plan");
    if (asked !== plan) return;
    const timer = window.setTimeout(() => {
      if (autoStarted) return;
      autoStarted = true;
      url.searchParams.delete("buy");
      url.searchParams.delete("plan");
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
      void checkout();
    }, 0);
    return () => window.clearTimeout(timer);
    // Runs once on arrival; `checkout` is recreated every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
