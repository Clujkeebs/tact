"use client";

import Link from "next/link";
import { useState } from "react";

/**
 * Danger zone. Deleting an account is irreversible, so it takes two explicit
 * steps and a typed email — the same "prove you meant it" pattern as rotating a
 * key, but stricter because the whole account goes.
 */
export function DeleteAccount({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [incomplete, setIncomplete] = useState(false);
  const [deleted, setDeleted] = useState<{ revokedKeys: number } | null>(null);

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

  if (incomplete) {
    return (
      <section aria-labelledby="danger-heading" className="card border-danger/40 p-5">
        <h2 id="danger-heading" className="font-heading text-lg tracking-tight">Saved skills need follow-up</h2>
        <p role="alert" className="mt-2 text-sm leading-relaxed">{error} Do not retry deletion.</p>
        <a href="/privacy" className="mt-4 inline-block text-sm text-accent link-underline">
          Find the privacy contact for cleanup
        </a>
      </section>
    );
  }

  if (deleted) {
    return (
      <section aria-labelledby="danger-heading" className="card border-danger/40 p-5">
        <h2 id="danger-heading" className="font-heading text-lg tracking-tight">
          Account deleted
        </h2>
        <p role="status" aria-live="polite" className="mt-2 text-sm leading-relaxed text-muted">
          Your account has been deleted
          {deleted.revokedKeys > 0
            ? `, and ${deleted.revokedKeys} API key${deleted.revokedKeys === 1 ? "" : "s"} stopped working immediately`
            : ""}
          . If you had a subscription it has been cancelled.
        </p>
        <Link href="/" className="mt-4 inline-block text-sm text-accent link-underline">
          Back to the home page
        </Link>
      </section>
    );
  }

  return (
    <section aria-labelledby="danger-heading" className="card border-danger/30 p-5">
      <h2 id="danger-heading" className="font-heading text-lg tracking-tight">
        Delete account
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        Deletes your account, revokes every API key immediately and removes your usage history. If you are on a paid
        plan the subscription is cancelled at once, so nothing further is billed.
      </p>

      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-4 min-h-10 rounded-full border border-danger/50 px-4 py-2 text-xs font-medium text-danger transition hover:bg-danger/10"
        >
          Delete my account
        </button>
      ) : (
        <div className="mt-4 rounded-card border border-danger/30 bg-danger/5 p-4">
          <label htmlFor="delete-account-confirmation" className="block text-xs font-medium text-ink">
            Type <span className="font-mono text-[12px]">{email}</span> to confirm
          </label>
          <input
            id="delete-account-confirmation"
            type="email"
            autoComplete="off"
            spellCheck={false}
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            aria-describedby="delete-account-help"
            className="mt-2 w-full rounded-control border border-line/60 bg-background/60 px-3 py-2 text-sm text-ink outline-none transition focus:border-danger"
          />
          <p id="delete-account-help" className="mt-2 text-[11px] leading-relaxed text-muted">
            This cannot be undone from here. Keys stop authenticating as soon as the request completes.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={remove}
              disabled={!matches || loading}
              className="rounded-full bg-danger px-4 py-2 text-xs font-medium text-background disabled:opacity-50"
            >
              {loading ? "Deleting…" : "Permanently delete account"}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setConfirmation("");
                setError(null);
              }}
              className="rounded-full border border-line/50 px-4 py-2 text-xs text-muted"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {error ? (
        <p role="alert" className="mt-3 text-xs text-danger">
          {error}
        </p>
      ) : null}
    </section>
  );
}
