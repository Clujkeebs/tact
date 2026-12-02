"use client";

import { useState } from "react";

export function PortalButton({ disabled }: { disabled?: boolean }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/stripe/portal", { method: "POST" });
      const payload = (await response.json()) as { url?: string; error?: { message?: string } };
      if (!response.ok || !payload.url) {
        setError(payload.error?.message ?? "The billing portal is unavailable.");
        return;
      }
      window.location.href = payload.url;
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={open}
        disabled={loading || disabled}
        className="w-full rounded-full border border-line/60 py-2.5 text-sm text-ink transition hover:border-ink/40 hover:bg-elevated/60 disabled:opacity-50"
      >
        {loading ? "Opening…" : "Manage billing"}
      </button>
      {error ? <p className="mt-2 text-[11px] leading-snug text-muted">{error}</p> : null}
    </div>
  );
}
