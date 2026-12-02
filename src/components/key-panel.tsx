"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CopyButton } from "./copy-button";

interface KeyInfo {
  masked: string | null;
  createdAt: string | null;
}

export function KeyPanel({ initial }: { initial: KeyInfo }) {
  const router = useRouter();
  const [masked, setMasked] = useState(initial.masked);
  const [createdAt, setCreatedAt] = useState(initial.createdAt);
  const [plain, setPlain] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRotate, setConfirmRotate] = useState(false);

  async function call(endpoint: "keys" | "keys/rotate") {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const payload = (await response.json()) as {
        key?: { plain: string; masked: string; created_at: string };
        error?: { message?: string };
      };
      if (!response.ok || !payload.key) {
        setError(payload.error?.message ?? "Could not create a key.");
        return;
      }
      setPlain(payload.key.plain);
      setMasked(payload.key.masked);
      setCreatedAt(payload.key.created_at);
      setConfirmRotate(false);
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card p-5" aria-labelledby="key-heading">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="key-heading" className="font-heading text-lg font-semibold tracking-tight">
            API key
          </h2>
          <p className="mt-1 text-sm text-muted">
            Hashed at rest. Shown once. Use it as a Bearer token for REST and MCP.
          </p>
        </div>
        <span className="rounded-full border border-line/50 px-2 py-1 font-mono text-[10px] uppercase tracking-wide text-muted">
          tsk_live
        </span>
      </div>

      <div className="mt-5 rounded-xl border border-line/40 bg-background/50 p-4">
        {masked ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-sm text-ink">{masked}</p>
              {createdAt ? (
                <p className="mt-1 font-mono text-[10px] uppercase tracking-wide text-muted">
                  created {new Date(createdAt).toISOString().slice(0, 10)}
                </p>
              ) : null}
            </div>
            {confirmRotate ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => call("keys/rotate")}
                  disabled={loading}
                  className="rounded-full bg-danger px-3 py-1.5 text-xs font-medium text-background disabled:opacity-60"
                >
                  {loading ? "Rotating…" : "Yes, revoke and create"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRotate(false)}
                  className="rounded-full border border-line/50 px-3 py-1.5 text-xs text-muted"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmRotate(true)}
                className="rounded-full border border-line/60 px-3 py-1.5 text-xs text-ink transition hover:border-ink/40"
              >
                Rotate key
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">No active key yet.</p>
            <button
              type="button"
              onClick={() => call("keys")}
              disabled={loading}
              className="rounded-full bg-accent px-4 py-2 text-xs font-medium text-accent-ink disabled:opacity-60"
            >
              {loading ? "Creating…" : "Create API key"}
            </button>
          </div>
        )}
      </div>

      {plain ? (
        <div className="mt-4 rounded-xl border border-accent/40 bg-accent/5 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="font-mono text-[10px] uppercase tracking-wide text-accent">Copy this now</p>
            <CopyButton value={plain} label="Copy key" />
          </div>
          <p className="mt-2 break-all font-mono text-sm text-ink">{plain}</p>
          <p className="mt-2 text-xs text-muted">
            This is the only time the key is shown. Store it in your agent&apos;s MCP config or a secret manager.
          </p>
        </div>
      ) : null}

      {error ? <p className="mt-3 text-xs text-danger">{error}</p> : null}
    </section>
  );
}
