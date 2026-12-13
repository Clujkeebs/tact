"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface Grant {
  id: string;
  client_name: string;
  created_at: string;
}

/** Apps the user approved through OAuth sign-in, with a way to cut each one off. */
export function ConnectedApps({ grants }: { grants: Grant[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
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
      router.refresh();
    } catch {
      setError("Could not disconnect. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="card mt-4 p-5" aria-labelledby="apps-heading">
      <h2 id="apps-heading" className="font-heading text-lg tracking-tight">
        Connected apps
      </h2>
      <p className="mt-1 text-sm text-muted">
        Apps you signed in to Tact from, without pasting a key. Disconnecting takes effect at once.
      </p>
      {grants.length === 0 ? (
        <p className="mt-4 text-sm text-muted">
          None yet. Add <code className="font-mono text-[13px] text-ink">/mcp</code> as a connector in an app that
          supports sign-in and approve it here.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-line/40 border-y border-line/40">
          {grants.map((grant) => (
            <li key={grant.id} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm text-ink">{grant.client_name}</p>
                <p className="font-mono text-[11px] text-muted">Connected {grant.created_at.slice(0, 10)}</p>
              </div>
              <button
                type="button"
                onClick={() => disconnect(grant.id)}
                disabled={busy === grant.id}
                className="btn-ghost shrink-0 text-sm disabled:opacity-60"
              >
                {busy === grant.id ? "Disconnecting…" : "Disconnect"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </section>
  );
}
