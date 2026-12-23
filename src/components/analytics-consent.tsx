"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { parseConsentCookie } from "@/lib/analytics";
import { rememberConsent } from "@/lib/analytics/client";
import { GA4_ID } from "@/lib/ga4-config";
import { useHydrated } from "@/lib/use-hydrated";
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

// The script in the root layout's <head> asks the same question before the
// first paint, to hold the bar's row open. Change one, change the other.
function hasNoChoice(): boolean {
  const choice = parseConsentCookie(document.cookie);
  return choice === null || (!!GA4_ID && (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl !== true && choice === "granted" && !document.cookie.split(/;\s*/).includes(`tact_ga4_consent=${GA4_ID}`));
}

// What a yes switches on besides Tact's own four events, in full and in short.
const THIRD_PARTIES = [
  ...(GA4_ID ? [{ full: "Google Analytics on a few public pages", short: "Google Analytics" }] : []),
  ...(X_PIXEL_ENABLED ? [{ full: "the X (Twitter) ads pixel that measures our X ads", short: "the X ads pixel" }] : []),
];
const WIDE_TEXT = THIRD_PARTIES.length
  ? `Four product events, plus ${THIRD_PARTIES.map((party) => party.full).join(" and ")}. Declining loads none of it. Tact works the same either way.`
  : "Four product events, with no third-party trackers or ad pixels. Tact works the same either way.";
const NARROW_TEXT = THIRD_PARTIES.length
  ? `Four events, plus ${THIRD_PARTIES.map((party) => party.short).join(" and ")}.`
  : "Four events, only with your OK.";

/** The bar's one row: the question, where to read more, and the two answers. */
function ConsentRow({
  saving = false,
  saveError = false,
  onDecide,
}: {
  saving?: boolean;
  saveError?: boolean;
  onDecide?: (granted: boolean) => void;
}) {
  return (
    <div className="container-page flex min-h-12 items-center gap-3 py-1">
      <p className="min-w-0 flex-1">
        <span className="font-medium text-ink">Allow analytics?</span>{" "}
        {saveError ? (
          <span role="alert" className="text-warning">
            We could not save your choice. Check your connection and try again.
          </span>
        ) : (
          <>
            <span className="sm:hidden">{NARROW_TEXT}</span>
            <span className="hidden sm:inline">{WIDE_TEXT}</span>
          </>
        )}{" "}
        {/* The link's target reaches above and below its line of text. */}
        <Link href="/privacy" className="link-underline relative whitespace-nowrap text-ink before:absolute before:-inset-x-2 before:-inset-y-3 before:content-['']">
          Details
        </Link>
      </p>
      <div className="flex shrink-0 gap-2">
        <button
          type="button"
          aria-label="No thanks"
          disabled={saving}
          onClick={() => onDecide?.(false)}
          className="btn-ghost btn-sm !px-3 sm:!px-4"
        >
          <span className="sm:hidden">No</span>
          <span className="hidden sm:inline">No thanks</span>
        </button>
        <button
          type="button"
          aria-label="Allow analytics"
          disabled={saving}
          onClick={() => onDecide?.(true)}
          className="btn-primary btn-sm !px-3 sm:!px-4"
        >
          <span className="sm:hidden">{saving ? "Saving…" : "Allow"}</span>
          <span className="hidden sm:inline">{saving ? "Saving…" : "Allow analytics"}</span>
        </button>
      </div>
    </div>
  );
}

/**
 * The analytics question, as one slim row above the header. It sits in the page
 * flow rather than floating over it, so it never covers a control. It shows
 * only while no choice is stored, and the footer's "Cookie settings" button
 * brings it back so a decision can be changed.
 */
export function AnalyticsConsent() {
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [reopened, setReopened] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [outcome, setOutcome] = useState<"granted" | "denied" | null>(null);
  const hydrated = useHydrated();
  const noChoice = useSyncExternalStore(subscribeToConsent, hasNoChoice, () => false);
  const visible = !dismissed && (reopened || noChoice);
  const bar = useRef<HTMLElement>(null);
  const saved = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const reopen = () => {
      setDismissed(false);
      setReopened(true);
      setOutcome(null);
      // The bar lives at the top of the page and the button that asks for it
      // at the bottom: once it is back, take the visitor to it.
      requestAnimationFrame(() => {
        bar.current?.focus({ preventScroll: true });
        window.scrollTo({ top: 0 });
      });
    };
    window.addEventListener(REOPEN_EVENT, reopen);
    return () => window.removeEventListener(REOPEN_EVENT, reopen);
  }, []);

  async function decide(granted: boolean) {
    const focusWasInside = bar.current?.contains(document.activeElement) ?? false;
    // The answer takes effect at once, as the cookie does: the bar leaves now,
    // not whenever the request returns, so the page moves up once, under the
    // press that caused it. A failed save brings the bar back with the reason.
    flushSync(() => {
      setSaving(true);
      setSaveError(false);
      setOutcome(granted ? "granted" : "denied");
      setDismissed(true);
    });
    // The pressed button left the page with the bar. Park focus where the bar
    // was, so the next Tab goes on into the header and not back to the skip
    // link at the very top.
    if (focusWasInside) saved.current?.focus({ preventScroll: true });

    const stored = await rememberConsent(granted);
    if (!stored) {
      const focusWasParked = document.activeElement === saved.current;
      flushSync(() => {
        setSaving(false);
        setSaveError(true);
        setOutcome(null);
        setDismissed(false);
      });
      if (focusWasParked) bar.current?.focus({ preventScroll: true });
      return;
    }
    if (GA4_ID) {
      const gpc = (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      const allowGoogle = granted && !gpc;
      document.cookie = `tact_ga4_consent=${allowGoogle ? GA4_ID : ""}; Path=/; Max-Age=${allowGoogle ? 15552000 : 0}; SameSite=Lax${secure}`;
      window.dispatchEvent(new Event("tact:consent-changed"));
    }
    setSaving(false);
    setReopened(false);
  }

  return (
    <>
      {visible ? (
        <section ref={bar} tabIndex={-1} aria-label="Analytics consent" className="consent-bar">
          <ConsentRow saving={saving} saveError={saveError} onDecide={decide} />
        </section>
      ) : hydrated ? null : (
        // Server HTML cannot know the visitor's choice. It ships the row empty
        // of meaning and out of sight; the <head> script shows the space only to
        // a visitor who has not chosen, so the page does not jump when the
        // real bar arrives.
        <div className="consent-slot consent-bar" aria-hidden="true" inert>
          <ConsentRow />
        </div>
      )}
      {outcome ? (
        <p ref={saved} tabIndex={-1} className="sr-only focus:outline-none">
          {outcome === "granted" ? "Analytics allowed." : "Analytics off."} Cookie settings in the footer changes this.
        </p>
      ) : null}
    </>
  );
}

/** Footer control: reopen the bar without clearing the current choice. */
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
