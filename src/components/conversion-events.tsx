"use client";

import { useEffect } from "react";
import type { Plan } from "@/lib/types";
import { trackEvent, takeUpgradePending } from "@/lib/analytics/client";

/**
 * Upgrade confirmation. The dashboard renders this with the plan the server
 * just loaded. The event fires only when the account is actually paid and a
 * checkout was started in this browser, so a redirect that lands before the
 * Stripe webhook does not count as success — the next dashboard load does.
 */
export function ConversionEvents({ plan, checkoutSuccess }: { plan: Plan; checkoutSuccess: boolean }) {
  useEffect(() => {
    if (plan === "free") return;
    const pending = takeUpgradePending();
    if (!pending && !checkoutSuccess) return;
    trackEvent("upgrade_success", { plan });
  }, [plan, checkoutSuccess]);

  return null;
}
