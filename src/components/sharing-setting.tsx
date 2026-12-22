"use client";

import Link from "next/link";
import { useState } from "react";
import { AccountRow } from "./account-row";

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
    <AccountRow
      id="sharing-heading"
      title="Shared lessons"
      about={
        <>
          When your agent reports a problem it fixed, a scrubbed copy helps other Tact users, and your agent gets the
          fixes they found.
        </>
      }
    >
      <button
        type="button"
        role="switch"
        aria-checked={sharing}
        aria-labelledby="sharing-heading"
        onClick={toggle}
        disabled={saving}
        className="group inline-flex min-h-10 items-center gap-3 rounded-control text-sm font-medium text-ink disabled:opacity-60"
      >
        {/* The thumb moves when the setting changes: the one motion here, and it follows the press. */}
        <span
          aria-hidden="true"
          className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${
            sharing ? "border-accent bg-accent" : "border-line bg-background"
          }`}
        >
          <span
            className={`absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full transition-[left] ${
              sharing ? "left-[22px] bg-accent-ink" : "left-[3px] bg-muted"
            }`}
          />
        </span>
        {sharing ? "On" : "Off"}
      </button>
      <ul className="mt-3 max-w-prose list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted marker:text-line">
        <li>The copy carries no emails, links, paths, keys or project names, and nothing that names your account.</li>
        <li>A lesson is shown to others only once at least two accounts hit the same problem.</li>
        <li>Off means your agent stops adding lessons and stops being shown them.</li>
      </ul>
      <p className="mt-3 max-w-prose text-xs leading-relaxed text-muted">
        The privacy policy was updated on 16 December 2026 to add this.{" "}
        <Link href="/privacy#shared-lessons" className="text-ink link-underline">
          What is shared
        </Link>
      </p>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </AccountRow>
  );
}
