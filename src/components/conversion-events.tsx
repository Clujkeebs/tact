"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { Plan } from "@/lib/types";
import { trackEvent, takeUpgradePending } from "@/lib/analytics/client";
import { trackXConversion } from "@/lib/x-pixel";
import { PLANS } from "@/lib/plans";

/**
 * Upgrade confirmation. The dashboard renders this with the plan the server
 * just loaded. The event fires only when the account is actually paid and a
 * checkout was started in this browser, so a redirect that lands before the
 * Stripe webhook does not count as success — the next dashboard load does.
 */
export function ConversionEvents({ plan, checkoutSuccess }: { plan: Plan; checkoutSuccess: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (plan === "free") return;
    const pending = takeUpgradePending();
    if (!pending && !checkoutSuccess) return;
    trackEvent("upgrade_success", { plan });
    trackXConversion("purchase", { value: PLANS[plan].priceMonthly, currency: "USD" });
  }, [plan, checkoutSuccess]);

  // The Stripe webhook usually lands seconds after the redirect. Without this,
  // a customer who just paid can sit on a dashboard still labelled Free until
  // they reload — the worst possible first paid impression. Refresh twice; the
  // effect stops once the plan is no longer free.
  useEffect(() => {
    if (!checkoutSuccess || plan !== "free") return;
    const timers = [2_000, 6_000].map((delay) =>
      window.setTimeout(() => router.refresh(), delay),
    );
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [checkoutSuccess, plan, router]);

  return null;
}
