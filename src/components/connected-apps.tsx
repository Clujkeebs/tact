"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { formatDate } from "@/lib/format";
import { AccountRow, DANGER_BUTTON, QUIET_BUTTON } from "./account-row";

interface Grant {
  id: string;
  client_name: string;
  created_at: string;
}

/** Apps the user approved through OAuth sign-in, with a way to cut each one off. */
export function ConnectedApps({ grants }: { grants: Grant[] }) {
  const router = useRouter();
  const baseId = useId();
  const [busy, setBusy] = useState<string | null>(null);
  // Disconnecting takes effect at once, so it asks first and names the app.
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function disconnect(id: string) {
    setBusy(id);
    setError(null);
    try {
      const response = await fetch("/api/oauth/grants", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!response.ok) throw new Error("failed");
      setAsking(null);
      router.refresh();
    } catch {
      setError("Could not disconnect. Try again.");
    } finally {
      setBusy(null);
    }
  }

  function keep(index: number) {
    setAsking(null);
    // The button that opened the question comes back; hand focus back to it.
    requestAnimationFrame(() => document.getElementById(`${baseId}-${index}`)?.focus());
  }

  return (
    <AccountRow
      id="apps-heading"
      title="Connected apps"
      about="Apps you signed in to Tact from, without pasting a key."
    >
      {grants.length === 0 ? (
        <p className="max-w-prose text-sm leading-relaxed text-muted">
          None yet. An app is listed here after you add Tact to it and sign in, for example the Claude app, Claude
          Code or the Codex CLI.
        </p>
      ) : (
        <ul className="divide-y divide-line/40 border-y border-line/40">
          {grants.map((grant, index) => (
            <li key={grant.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <p className="text-sm text-ink [overflow-wrap:anywhere]">
                    <bdi>{grant.client_name}</bdi>
                  </p>
                  <p className="meta">Connected {formatDate(grant.created_at)}</p>
                </div>
                {asking === grant.id ? null : (
                  <button
                    id={`${baseId}-${index}`}
                    type="button"
                    onClick={() => {
                      setError(null);
                      setAsking(grant.id);
                    }}
                    className={`${QUIET_BUTTON} shrink-0`}
                  >
                    Disconnect
                  </button>
                )}
              </div>
              {asking === grant.id ? (
                <div
                  role="group"
                  aria-labelledby={`${baseId}-${index}-ask`}
                  className="mt-3 rounded-control border border-danger/30 bg-danger/5 p-3"
                  onKeyDown={(event) => {
                    if (event.key === "Escape" && busy !== grant.id) keep(index);
                  }}
                >
                  <p id={`${baseId}-${index}-ask`} className="max-w-prose text-sm leading-relaxed text-ink">
                    Disconnect <bdi>{grant.client_name}</bdi>? It loses access to this account at once. To use it
                    again, sign in from the app.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => disconnect(grant.id)}
                      disabled={busy === grant.id}
                      className={DANGER_BUTTON}
                    >
                      {busy === grant.id ? "Disconnecting…" : "Disconnect"}
                    </button>
                    {/* Focus lands on the safe choice. */}
                    <button
                      type="button"
                      autoFocus
                      onClick={() => keep(index)}
                      disabled={busy === grant.id}
                      className={QUIET_BUTTON}
                    >
                      Keep connected
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </AccountRow>
  );
}
