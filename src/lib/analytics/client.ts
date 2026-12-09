"use client";

import { logSuppressed } from "../suppressed";
import type { AnalyticsEventName } from "../types";
import {
  ANALYTICS_CONSENT_COOKIE,
  ANALYTICS_CONSENT_MAX_AGE_SECONDS,
  UPGRADE_PENDING_KEY,
  parseConsentCookie,
} from "./index";

/**
 * Browser-side event helpers. Every call checks the consent cookie first, so a
 * visitor who declined is never measured — and there is no queue replaying
 * events after consent either, because nothing is buffered before it.
 */

export function hasAnalyticsConsent(): boolean {
  if (typeof document === "undefined") return false;
  return parseConsentCookie(document.cookie) === "granted";
}

export function trackEvent(
  name: Extract<AnalyticsEventName, "upgrade_click" | "upgrade_success">,
  properties: Record<string, string | number | boolean> = {},
): void {
  if (typeof window === "undefined" || !hasAnalyticsConsent()) return;
  try {
    void fetch("/api/analytics/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      keepalive: true,
      body: JSON.stringify({ name, properties }),
    }).catch((error) => logSuppressed("analytics event delivery", error));
  } catch (error) {
    logSuppressed("analytics event dispatch", error);
  }
}

export function markUpgradePending(): void {
  try {
    window.sessionStorage.setItem(UPGRADE_PENDING_KEY, "1");
  } catch (error) {
    logSuppressed("upgrade session-storage write", error);
  }
}

export function takeUpgradePending(): boolean {
  try {
    const pending = window.sessionStorage.getItem(UPGRADE_PENDING_KEY) === "1";
    if (pending) window.sessionStorage.removeItem(UPGRADE_PENDING_KEY);
    return pending;
  } catch (error) {
    logSuppressed("upgrade session-storage read", error);
    return false;
  }
}

function cookieHeader(granted: boolean): string {
  const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? " Secure;" : "";
  return `${ANALYTICS_CONSENT_COOKIE}=${granted ? "granted" : "denied"}; Path=/; Max-Age=${ANALYTICS_CONSENT_MAX_AGE_SECONDS}; SameSite=Lax;${secure}`;
}

function previousConsentCookie(): string | null {
  try {
    const match = document.cookie.match(
      new RegExp(`(?:^|; )${ANALYTICS_CONSENT_COOKIE}=([^;]*)`),
    );
    return match ? decodeURIComponent(match[1]) : null;
  } catch (error) {
    logSuppressed("analytics consent cookie read", error);
    return null;
  }
}

function restoreConsentCookie(previous: string | null): void {
  try {
    if (previous === "granted" || previous === "denied") {
      document.cookie = cookieHeader(previous === "granted");
    } else {
      document.cookie = `${ANALYTICS_CONSENT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
    }
  } catch (error) {
    logSuppressed("consent cookie restore", error);
  }
}

/**
 * Save a choice locally and on the account. The cookie is set optimistically so
 * the banner can close immediately, but a failed server write restores the
 * previous cookie and returns false: the UI must not claim a choice was saved
 * when the account still holds the old one.
 */
export async function rememberConsent(granted: boolean): Promise<boolean> {
  const previous = previousConsentCookie();
  try {
    document.cookie = cookieHeader(granted);
  } catch (error) {
    logSuppressed("consent cookie write", error);
  }

  try {
    // keepalive lets the choice reach the account even if the visitor
    // navigates immediately after clicking. Without it, the browser can abort
    // the request while the cookie already says granted.
    const response = await fetch("/api/analytics/consent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      keepalive: true,
      body: JSON.stringify({ granted }),
    });
    if (!response.ok) throw new Error(`consent save failed (${response.status})`);
    // Attribution capture listens for this so an "Allow" on a campaign landing
    // page can store the labels still present in the current URL.
    window.dispatchEvent(new Event("tact:consent-changed"));
    return true;
  } catch (error) {
    logSuppressed("analytics consent save", error);
    restoreConsentCookie(previous);
    return false;
  }
}
