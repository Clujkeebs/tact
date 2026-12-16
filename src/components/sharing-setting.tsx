"use client";

import Link from "next/link";
import { useState } from "react";

/**
 * Shared lessons on or off. On: this account's solved problems are added, scrubbed and without the
 * account, to the lessons every account shares, and start shows lessons other accounts found. Off:
 * neither. The switch saves at once; a failed save puts it back and says so.
 */
export function SharingSetting({ initial }: { initial: boolean }) {
  const [sharing, setSharing] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    const next = !sharing;
    setSharing(next);
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/account/sharing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sharing: next }),
      });
      if (!response.ok) throw new Error("save failed");
    } catch {
      setSharing(!next);
      setError("The setting could not be saved. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="sharing-heading" className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-muted">
            New: privacy policy updated 16 December 2026 to add this.
          </p>
          <h2 id="sharing-heading" className="mt-1 font-heading text-lg tracking-tight">
            Shared lessons
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            When your agent reports a problem it fixed, a scrubbed copy (no emails, links, paths, keys or project names, and
            nothing that names your account) helps other Tact users, and your agent gets the fixes they found. A lesson is
            only shown to others once at least two accounts hit the same problem.{" "}
            <Link href="/privacy#shared-lessons" className="text-ink link-underline">
              What is shared
            </Link>
            .
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={sharing}
          aria-labelledby="sharing-heading"
          onClick={toggle}
          disabled={saving}
          className="min-h-10 rounded-full border border-line/60 px-4 py-2 text-xs font-medium text-ink transition hover:bg-ink/5 disabled:opacity-60"
        >
          {sharing ? "On" : "Off"}
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-xs text-danger">
          {error}
        </p>
      ) : null}
    </section>
  );
}
