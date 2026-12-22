"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { DANGER_BUTTON, QUIET_BUTTON } from "./account-row";

const SHELL = "rounded-card border border-danger/40 p-5 sm:p-6";

/**
 * Deleting an account cannot be undone, so it takes two explicit steps and a
 * typed email: the same "prove you meant it" pattern as rotating a key, but
 * stricter because the whole account goes.
 */
export function DeleteAccount({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [incomplete, setIncomplete] = useState(false);
  const [deleted, setDeleted] = useState<{ revokedKeys: number } | null>(null);
  const opener = useRef<HTMLButtonElement>(null);

  const matches = confirmation.trim().toLowerCase() === email.trim().toLowerCase();

  async function remove() {
    if (!matches) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm_email: email }),
      });
      const payload = (await response.json().catch(() => null)) as {
        revoked_keys?: number;
        deleted?: boolean;
        error?: { code?: string; message?: string };
      } | null;
      if (response.status === 409 && payload?.error?.code === "saved_skill_cleanup_incomplete") {
        setIncomplete(true);
        setError(payload.deleted === true
          ? "Your account was deleted. We could not confirm removal of your saved skills."
          : "We could not confirm account deletion or removal of your saved skills.");
        return;
      }
      if (!response.ok || !payload) {
        setError(payload?.error?.message ?? "The account could not be deleted. Try again.");
        return;
      }
      setDeleted({ revokedKeys: payload.revoked_keys ?? 0 });
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  }

  function cancel() {
    setOpen(false);
    setConfirmation("");
    setError(null);
    requestAnimationFrame(() => opener.current?.focus());
  }

  if (incomplete) {
    return (
      <section aria-labelledby="danger-heading" className={SHELL}>
        <h3 id="danger-heading" className="font-heading text-lg tracking-tight">Saved skills need follow-up</h3>
        <p role="alert" className="mt-2 max-w-prose text-sm leading-relaxed">{error} Do not retry deletion.</p>
        <a href="/privacy" className="mt-2 inline-flex min-h-10 items-center text-sm text-accent link-underline">
          Find the privacy contact for cleanup
        </a>
      </section>
    );
  }

  if (deleted) {
    return (
      <section aria-labelledby="danger-heading" className={SHELL}>
        <h3 id="danger-heading" className="font-heading text-lg tracking-tight">
          Account deleted
        </h3>
        <p role="status" aria-live="polite" className="mt-2 max-w-prose text-sm leading-relaxed text-muted">
          Your account has been deleted
          {deleted.revokedKeys > 0
            ? `, and ${deleted.revokedKeys} API key${deleted.revokedKeys === 1 ? "" : "s"} stopped working immediately`
            : ""}
          . If you had a subscription it has been cancelled.
        </p>
        <Link href="/" className="mt-2 inline-flex min-h-10 items-center text-sm text-accent link-underline">
          Back to the home page
        </Link>
      </section>
    );
  }

  return (
    <section aria-labelledby="danger-heading" className={`${SHELL} grid gap-x-10 gap-y-4 lg:grid-cols-[19rem_minmax(0,1fr)]`}>
      <div className="min-w-0">
        <h3 id="danger-heading" className="font-heading text-lg tracking-tight">
          Delete account
        </h3>
        <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">
          Deletes your account, revokes every API key immediately and removes your usage history. If you are on a paid
          plan the subscription is cancelled at once, so nothing further is billed.
        </p>
      </div>

      <div className="min-w-0">
        {!open ? (
          <button
            ref={opener}
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex min-h-10 items-center justify-center rounded-control border border-danger/60 px-4 text-[13px] font-medium text-danger transition hover:bg-danger/10"
          >
            Delete my account
          </button>
        ) : (
          <div
            className="max-w-xl rounded-control border border-danger/30 bg-danger/5 p-4"
            onKeyDown={(event) => {
              if (event.key === "Escape" && !loading) cancel();
            }}
          >
            <label htmlFor="delete-account-confirmation" className="block text-sm font-medium text-ink">
              Type <span className="font-mono text-[13px] [overflow-wrap:anywhere]">{email}</span> to confirm
            </label>
            <input
              id="delete-account-confirmation"
              type="email"
              autoComplete="off"
              autoFocus
              spellCheck={false}
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              aria-describedby="delete-account-help"
              className="mt-2 min-h-10 w-full rounded-control border border-line/60 bg-background/60 px-3 py-2 text-sm text-ink outline-none transition focus:border-danger"
            />
            <p id="delete-account-help" className="mt-2 text-xs leading-relaxed text-muted">
              This cannot be undone from here. Keys stop authenticating as soon as the request completes.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" onClick={remove} disabled={!matches || loading} className={DANGER_BUTTON}>
                {loading ? "Deleting…" : "Permanently delete account"}
              </button>
              <button type="button" onClick={cancel} disabled={loading} className={QUIET_BUTTON}>
                Keep my account
              </button>
            </div>
          </div>
        )}

        {error ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
