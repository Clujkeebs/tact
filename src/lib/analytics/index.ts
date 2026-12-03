import type { AnalyticsEventName } from "../types";

/**
 * Consent-gated, first-party product analytics.
 *
 * There is no third-party tag manager, no cookie from another domain and no
 * cross-site identifier. The only events are the four funnel steps the product
 * needs to see, and nothing is sent until the visitor presses "Allow analytics".
 * The choice lives in a first-party cookie and, for signed-in accounts, on the
 * account so server-side events can honour it too.
 */

export const ANALYTICS_CONSENT_COOKIE = "taste_analytics_consent";
export const ANALYTICS_CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 180;

export type ConsentValue = "granted" | "denied";

export const ANALYTICS_EVENT_NAMES: AnalyticsEventName[] = [
  "signup",
  "first_api_call",
  "upgrade_click",
  "upgrade_success",
];

import { logSuppressed } from "../suppressed";

/** Events the browser may submit. Signup and first_api_call are server-side. */
export const CLIENT_EVENT_NAMES = ["upgrade_click", "upgrade_success"] as const;
export type ClientEventName = (typeof CLIENT_EVENT_NAMES)[number];

/** Marks a checkout attempt so the dashboard can confirm the upgrade later. */
export const UPGRADE_PENDING_KEY = "taste_upgrade_pending";

export function parseConsentCookie(cookieHeader: string | null | undefined): ConsentValue | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() !== ANALYTICS_CONSENT_COOKIE) continue;
    let value = part.slice(index + 1).trim();
    try {
      value = decodeURIComponent(value);
    } catch (error) {
      logSuppressed("consent cookie decode", error);
    }
    if (value === "granted" || value === "denied") return value;
  }
  return null;
}

export function isClientEventName(value: unknown): value is ClientEventName {
  return typeof value === "string" && (CLIENT_EVENT_NAMES as readonly string[]).includes(value);
}

const PROPERTY_KEY = /^[a-z][a-z0-9_]{0,31}$/;

/**
 * Keep event payloads small, predictable and free of personal data. Anything
 * that does not fit is rejected rather than silently stored.
 */
export function sanitizeProperties(
  raw: unknown,
): Record<string, string | number | boolean> | null {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== "object" || Array.isArray(raw)) return null;
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > 8) return null;
  const clean: Record<string, string | number | boolean> = {};
  for (const [key, value] of entries) {
    if (!PROPERTY_KEY.test(key)) return null;
    if (typeof value === "boolean") {
      clean[key] = value;
      continue;
    }
    if (typeof value === "number") {
      if (!Number.isFinite(value)) return null;
      clean[key] = value;
      continue;
    }
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.length === 0 || trimmed.length > 120) return null;
      clean[key] = trimmed;
      continue;
    }
    return null;
  }
  return clean;
}

/** The cookie string the server writes when the banner is answered. */
export function consentCookie(granted: boolean, secure = false): string {
  return `${ANALYTICS_CONSENT_COOKIE}=${granted ? "granted" : "denied"}; Path=/; Max-Age=${ANALYTICS_CONSENT_MAX_AGE_SECONDS}; SameSite=Lax${secure ? "; Secure" : ""}`;
}
