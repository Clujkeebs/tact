"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { markUpgradePending, trackEvent } from "@/lib/analytics/client";
import type { Plan } from "@/lib/types";
import { WAITLIST_EVENT } from "./lead-form";

/** One automatic checkout per page load, however many buttons a page shows for the plan. */
let autoStarted = false;

/**
 * Starts Stripe Checkout. Signed-out visitors are sent to /login first. While
 * paid plans are closed the button is named for the waitlist and goes there: it
 * brings the form on screen, chooses this plan in it and focuses the email field.
 *
 * The button keeps its name the whole way. The line under it carries the rest:
 * `note` (what pressing it does) before the press, what is happening while the
 * request runs, then what went wrong and what to do about it. Button and line
 * are plain siblings, so a parent grid can run the line under a whole row.
 */
export function PlanButton({
  plan,
  label,
  busyNote = "Starting checkout…",
  billingEnabled,
  highlight = false,
  note,
}: {
  plan: Plan;
  label: string;
  /** What the line under the button says while the request runs. */
  busyNote?: string;
  billingEnabled: boolean;
  /** The filled button: the one primary action on its screen. */
  highlight?: boolean;
  /** One line under the button, said before it is pressed. */
  note?: ReactNode;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<"checkout" | "signin" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function checkout() {
    // A click on an upgrade CTA is the funnel event, even when this deployment
    // has not configured Stripe yet. Consent-gated and never blocks checkout.
    trackEvent("upgrade_click", { plan });
    if (!billingEnabled) {
      const waitlist = document.getElementById("waitlist");
      if (!waitlist) {
        router.push(`/pricing?buy=${plan}#waitlist`);
        return;
      }
      waitlist.scrollIntoView({ block: "start", behavior: "instant" });
      window.dispatchEvent(new CustomEvent(WAITLIST_EVENT, { detail: plan }));
      return;
    }
    setBusy("checkout");
    setNotice(null);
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
        setBusy("signin");
        router.push(`/login?next=${encodeURIComponent(`/pricing?buy=${plan}`)}`);
        return;
      }
      if (!response.ok || !payload.url) {
        // The server's own message says what to do next; do not add to it.
        setNotice(payload.error?.message ?? "Checkout did not open. Try again in a minute.");
        setBusy(null);
        return;
      }
      window.location.assign(payload.url);
    } catch {
      setNotice("Could not reach Tact. Check your connection and try again.");
      setBusy(null);
    }
  }

  // Arriving with ?buy=<plan> (after sign-in, or from an upgrade link) opens checkout at once, or the waitlist while plans are closed.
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
    <>
      <button
        type="button"
        onClick={checkout}
        disabled={busy !== null}
        aria-busy={busy !== null}
        className={`${highlight ? "btn-primary" : "btn-ghost"} w-full min-w-[8.75rem] whitespace-nowrap !px-4 disabled:cursor-wait disabled:opacity-60`}
      >
        {label}
      </button>
      {notice ? (
        <p key="notice" role="alert" className="col-span-2 text-xs leading-relaxed text-ink lg:mt-2.5">
          {notice}
        </p>
      ) : busy || note ? (
        <p
          key="line"
          role="status"
          className={`col-span-2 text-xs leading-relaxed lg:mt-2.5 ${busy ? "text-ink" : "text-muted"}`}
        >
          {busy ? (
            <>
              <span
                aria-hidden="true"
                className="mr-1.5 inline-block h-3 w-3 animate-spin rounded-full border-[1.5px] border-current border-r-transparent align-[-2px]"
              />
              {busy === "signin" ? "Taking you to sign in first…" : busyNote}
            </>
          ) : (
            note
          )}
        </p>
      ) : null}
    </>
  );
}
