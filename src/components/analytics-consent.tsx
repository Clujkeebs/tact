"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { parseConsentCookie } from "@/lib/analytics";
import { rememberConsent } from "@/lib/analytics/client";

const REOPEN_EVENT = "taste:consent-settings";

function subscribeToConsent(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(REOPEN_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(REOPEN_EVENT, onChange);
  };
}

function hasNoChoice(): boolean {
  return parseConsentCookie(document.cookie) === null;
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
      setDismissed(true);
      setReopened(false);
    } else {
      setSaveError(true);
    }
  }

  return (
    <section
      aria-label="Analytics consent"
      className="fixed inset-x-0 bottom-0 z-50 p-3 sm:p-4"
    >
      <div className="container-page">
        <div className="card border-line/60 bg-surface/95 p-4 shadow-2xl backdrop-blur-md sm:p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-2xl">
              <p className="eyebrow text-accent">Your call</p>
              <p className="mt-1 text-sm leading-relaxed text-ink">
                We record four product events — signup, first API call, upgrade click, upgrade success — to see where
                the funnel leaks. Only if you allow it. No third-party trackers, no ad pixels, no cross-site cookies.
              </p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                The API and your account work exactly the same either way. Details in the{" "}
                <Link href="/privacy" className="text-ink link-underline">
                  privacy page
                </Link>
                .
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
                disabled={saving}
                onClick={() => decide(false)}
                className="btn-ghost !px-4 !py-2 text-[13px] disabled:opacity-60"
              >
                No thanks
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => decide(true)}
                className="btn-primary !px-4 !py-2 text-[13px] disabled:opacity-60"
              >
                {saving ? "Saving…" : "Allow analytics"}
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
      className="transition hover:text-ink"
    >
      Cookie settings
    </button>
  );
}
