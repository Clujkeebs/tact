"use client";

import { useEffect, useRef, useState } from "react";

/** The buttons go away this long before the server's deadline, so a press never arrives late. */
const MARGIN_MS = 30_000;
/** An app opened by its own link leaves this page on screen. After this long the visitor may press again. */
const RETRY_MS = 8_000;

const SPINNER = "inline-block h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-current border-r-transparent";

/**
 * The approval form on the consent page. It posts to the approve endpoint as a
 * plain form, so it works before the page's JavaScript has loaded; the script
 * adds the waiting state, the expired state and a guard against a second press.
 *
 * The two buttons are never given the disabled attribute: a disabled submit
 * button is left out of the post, and the server would read that as "deny".
 */
export function ConsentForm({
  fields,
  target,
  validForMs,
}: {
  /** The hidden fields, exactly as the approve endpoint reads them. */
  fields: { name: string; value: string }[];
  /** Where the visitor goes next, in words: a host, or "the cursor app on this device". */
  target: string;
  /** How long the approval stays valid, counted from when the server made the page. */
  validForMs: number;
}) {
  const [pending, setPending] = useState<"allow" | "deny" | null>(null);
  const [stalled, setStalled] = useState(false);
  const [expired, setExpired] = useState(false);
  const sent = useRef(false);
  const openedAt = useRef<number | null>(null);
  const minutes = Math.round(validForMs / 60_000);

  useEffect(() => {
    // Measured on this device's clock from the moment the page opened, so a
    // clock that is set wrong cannot expire the page early or keep it alive.
    const opened = Date.now();
    openedAt.current = opened;
    const check = () => {
      if (Date.now() - opened >= validForMs - MARGIN_MS) setExpired(true);
    };
    check();
    const timer = window.setInterval(check, 10_000);
    document.addEventListener("visibilitychange", check);
    // A page restored by the Back button comes back in the state it left in.
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      sent.current = false;
      setPending(null);
      setStalled(false);
      check();
    };
    window.addEventListener("pageshow", restore);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", restore);
    };
  }, [validForMs]);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => {
      sent.current = false;
      setPending(null);
      setStalled(true);
    }, RETRY_MS);
    return () => window.clearTimeout(timer);
  }, [pending]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    const tooLate = openedAt.current !== null && Date.now() - openedAt.current >= validForMs - MARGIN_MS;
    if (tooLate || sent.current) {
      event.preventDefault();
      if (tooLate) setExpired(true);
      return;
    }
    const pressed = (event.nativeEvent as SubmitEvent).submitter;
    sent.current = true;
    setStalled(false);
    setPending(pressed instanceof HTMLButtonElement && pressed.value === "deny" ? "deny" : "allow");
  }

  const locked = pending !== null;

  return (
    <form method="post" action="/api/oauth/authorize" onSubmit={submit} aria-busy={locked} className="mt-6">
      {fields.map((field) => (
        <input key={field.name} type="hidden" name={field.name} value={field.value} />
      ))}

      {expired ? (
        <div role="alert" className="border-l-2 border-warning pl-3 text-sm leading-relaxed text-ink">
          <p>
            This page was open for more than {minutes} minutes, so it expired. Nothing was shared. Reload it to decide
            again.
          </p>
          <button type="button" className="btn-primary mt-3 w-full sm:w-auto" onClick={() => window.location.reload()}>
            Reload this page
          </button>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="submit"
              name="decision"
              value="allow"
              aria-disabled={locked}
              className={`btn-primary w-full ${pending === "deny" ? "opacity-50" : ""} ${locked ? "cursor-wait" : ""}`}
            >
              {pending === "allow" ? (
                <>
                  <span aria-hidden="true" className={SPINNER} />
                  Allowing access…
                </>
              ) : (
                "Allow access"
              )}
            </button>
            <button
              type="submit"
              name="decision"
              value="deny"
              aria-disabled={locked}
              className={`btn-ghost w-full ${pending === "allow" ? "opacity-50" : ""} ${locked ? "cursor-wait" : ""}`}
            >
              {pending === "deny" ? (
                <>
                  <span aria-hidden="true" className={SPINNER} />
                  Denying access…
                </>
              ) : (
                "Deny access"
              )}
            </button>
          </div>
          <p role="status" className="mt-3 min-h-5 text-sm leading-relaxed text-muted">
            {pending ? (
              <span className="text-ink">Taking you back to {target}…</span>
            ) : stalled ? (
              <span className="text-ink">
                Still on this page? Tact sent you back to {target}. If nothing opened, press the button again.
              </span>
            ) : (
              <>Either button takes you back to {target}.</>
            )}
          </p>
        </>
      )}
    </form>
  );
}

/** Signs out and comes back to this same request, which then asks for the other account. */
export function SwitchAccount() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function switchAccount() {
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch("/api/auth/signout", { method: "POST" });
      if (!response.ok) throw new Error("sign-out refused");
      window.location.reload();
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={switchAccount}
        disabled={busy}
        aria-busy={busy}
        className="inline-flex min-h-10 items-center text-sm text-ink link-underline disabled:cursor-wait disabled:opacity-60"
      >
        {busy ? "Signing out…" : "Sign out and use another account"}
      </button>
      {failed ? (
        <span role="alert" className="block text-sm leading-relaxed text-danger">
          Could not sign you out. Check your connection and try again.
        </span>
      ) : null}
    </>
  );
}
