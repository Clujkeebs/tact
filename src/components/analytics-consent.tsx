"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { parseConsentCookie } from "@/lib/analytics";
import { rememberConsent } from "@/lib/analytics/client";
import { GA4_ID } from "@/lib/ga4-config";
import { X_PIXEL_ENABLED } from "@/lib/x-pixel-config";

const REOPEN_EVENT = "tact:consent-settings";

function subscribeToConsent(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(REOPEN_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(REOPEN_EVENT, onChange);
  };
}

function hasNoChoice(): boolean {
  const choice = parseConsentCookie(document.cookie);
  return choice === null || (!!GA4_ID && (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl !== true && choice === "granted" && !document.cookie.split(/;\s*/).includes(`tact_ga4_consent=${GA4_ID}`));
}

/**
 * A non-modal consent bar. It appears only when no choice is stored, and the
 * footer's "Cookie settings" button reopens it so a decision can be changed.
 */
export function AnalyticsConsent() {
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [reopened, setReopened] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const noChoice = useSyncExternalStore(subscribeToConsent, hasNoChoice, () => false);
  const visible = !dismissed && (reopened || noChoice);

  useEffect(() => {
    const reopen = () => {
      setDismissed(false);
      setReopened(true);
    };
    window.addEventListener(REOPEN_EVENT, reopen);
    return () => window.removeEventListener(REOPEN_EVENT, reopen);
  }, []);

  if (!visible) return null;

  async function decide(granted: boolean) {
    setSaving(true);
    setSaveError(false);
    const saved = await rememberConsent(granted);
    setSaving(false);
    if (saved) {
      if (GA4_ID) {
        const gpc = (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
        const secure = window.location.protocol === "https:" ? "; Secure" : "";
        const allowGoogle = granted && !gpc;
        document.cookie = `tact_ga4_consent=${allowGoogle ? GA4_ID : ""}; Path=/; Max-Age=${allowGoogle ? 15552000 : 0}; SameSite=Lax${secure}`;
        window.dispatchEvent(new Event("tact:consent-changed"));
      }
      setDismissed(true);
      setReopened(false);
    } else {
      setSaveError(true);
    }
  }

  return (
    <section
      aria-label="Analytics consent"
      // Below the header/menu on purpose: navigation must never be trapped
      // behind the banner.
      className="fixed inset-x-0 bottom-0 z-40 p-3 sm:p-4"
    >
      <div className="container-page">
        <div className="card max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain border-line/60 bg-surface/95 p-2.5 shadow-2xl backdrop-blur-md sm:p-4">
          <div className="flex items-center gap-2 sm:justify-between sm:gap-3">
            <div className="min-w-0 flex-1 sm:max-w-3xl">
              <p className="text-xs leading-relaxed text-ink sm:text-sm">
                <span className="sm:hidden">
                  {GA4_ID ? "Allow product analytics and Google Analytics?" : "Analytics? Four events, only with your OK."}{" "}
                  <Link href="/privacy" className="text-ink link-underline">
                    Details
                  </Link>
                  .
                </span>
                <span className="hidden sm:inline">
                  Four product events (signup, first API call, upgrade click, upgrade success), only if you allow it.{" "}
                  {X_PIXEL_ENABLED
                    ? "Allowing also loads the X (Twitter) ads pixel so we can measure our X ads; declining loads nothing."
                    : GA4_ID ? "" : "No third-party trackers or ad pixels."}{" "}
                  {GA4_ID ? "Allowing also lets Google Analytics measure views of a few public pages." : ""} Tact works the same either way. Details in the{" "}
                  <Link href="/privacy" className="text-ink link-underline">
                    privacy page
                  </Link>
                  .
                </span>
              </p>
              {saveError ? (
                <p role="alert" className="mt-2 text-[11px] leading-relaxed text-accent">
                  We could not save your choice. Check your connection and try again.
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                aria-label="No thanks"
                disabled={saving}
                onClick={() => decide(false)}
                className="btn-ghost !px-3 !py-2 text-[13px] disabled:opacity-60 sm:!px-4"
              >
                <span className="sm:hidden">No</span>
                <span className="hidden sm:inline">No thanks</span>
              </button>
              <button
                type="button"
                aria-label="Allow analytics"
                disabled={saving}
                onClick={() => decide(true)}
                className="btn-primary !px-3 !py-2 text-[13px] disabled:opacity-60 sm:!px-4"
              >
                <span className="sm:hidden">{saving ? "Saving…" : "Allow"}</span>
                <span className="hidden sm:inline">{saving ? "Saving…" : "Allow analytics"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Footer control: reopen the banner without clearing the current choice. */
export function ConsentSettingsButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(REOPEN_EVENT))}
      className="inline-flex min-h-10 items-center transition hover:text-ink"
    >
      Cookie settings
    </button>
  );
}
