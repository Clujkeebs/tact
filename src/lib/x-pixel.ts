"use client";

import { hasAnalyticsConsent } from "./analytics/client";
import { logSuppressed } from "./suppressed";

/**
 * X (Twitter) ads pixel, off unless configured and consented.
 *
 * Set NEXT_PUBLIC_X_PIXEL_ID (and optionally the full `tw-<pixel>-<event>` ids
 * from X Events Manager in NEXT_PUBLIC_X_EVENT_SIGNUP / NEXT_PUBLIC_X_EVENT_PURCHASE)
 * before the build: NEXT_PUBLIC_ values are inlined at build time. The script
 * loads only after the visitor allows analytics, and the consent bar and
 * privacy page disclose it whenever it is configured.
 */

import { X_EVENT_IDS, X_PIXEL_ENABLED, X_PIXEL_ID, isValidXEventId, type XConversion } from "./x-pixel-config";

export { X_PIXEL_ENABLED };

type Twq = ((...args: unknown[]) => void) & { exe?: (...args: unknown[]) => void; queue?: unknown[]; version?: string };
declare global {
  interface Window {
    twq?: Twq;
  }
}

/** X's documented base code, as a function so it runs only after consent. */
export function loadXPixel(): boolean {
  if (typeof window === "undefined" || !X_PIXEL_ENABLED || !hasAnalyticsConsent()) return false;
  if (window.twq) return true;
  try {
    const twq: Twq = (...args: unknown[]) => {
      if (twq.exe) twq.exe(...args);
      else twq.queue!.push(args);
    };
    twq.version = "1.1";
    twq.queue = [];
    window.twq = twq;
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://static.ads-twitter.com/uwt.js";
    document.head.appendChild(script);
    twq("config", X_PIXEL_ID);
    return true;
  } catch (error) {
    logSuppressed("x pixel load", error);
    return false;
  }
}

/** Fire a conversion configured in X Events Manager. No-op without consent or an event id. */
export function trackXConversion(kind: XConversion, params: { value?: number; currency?: string; conversion_id?: string } = {}): void {
  const id = X_EVENT_IDS[kind];
  if (!isValidXEventId(id) || !loadXPixel()) return;
  try {
    window.twq?.("event", id, params);
  } catch (error) {
    logSuppressed("x pixel event", error);
  }
}
