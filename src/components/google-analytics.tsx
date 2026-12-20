"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { hasAnalyticsConsent } from "@/lib/analytics/client";
import { GA4_ID, publicPageLocation } from "@/lib/ga4-config";

type GaWindow = Window & { dataLayer?: unknown[]; [key: `ga-disable-${string}`]: boolean | undefined };
let loaded = false;
let lastPage: string | null = null;

function update(path: string) {
  if (!GA4_ID) return;
  const win = window as unknown as GaWindow;
  const gpc = (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
  const consent = document.cookie.split(/;\s*/).includes(`tact_ga4_consent=${GA4_ID}`) && hasAnalyticsConsent() && !gpc;
  const location = publicPageLocation(path);
  win[`ga-disable-${GA4_ID}`] = !consent || !location;
  if (!consent || !location) {
    lastPage = null;
    return;
  }

  const dataLayer = win.dataLayer ??= [];
  function tag(...args: unknown[]): void;
  function tag() {
    // Google documents queueing the arguments object, not a rest array.
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments);
  }
  if (!loaded) {
    tag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    tag("js", new Date());
    tag("config", GA4_ID, {
      send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
      page_location: location, page_referrer: "", page_title: "",
    });
    const script = document.createElement("script");
    script.async = true;
    script.referrerPolicy = "no-referrer";
    script.src = `https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`;
    document.head.appendChild(script);
    loaded = true;
  }
  if (lastPage === location) return;
  lastPage = location;
  tag("event", "page_view", { send_to: GA4_ID, page_location: location, page_referrer: "", page_title: "" });
}

export function GoogleAnalytics() {
  const path = usePathname();
  useEffect(() => {
    if (!GA4_ID || !path) return;
    const sync = () => update(path);
    sync();
    window.addEventListener("tact:consent-changed", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("tact:consent-changed", sync);
      window.removeEventListener("focus", sync);
    };
  }, [path]);
  return null;
}
