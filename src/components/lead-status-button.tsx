"use client";

import { useState } from "react";

/** Toggle a lead between new and done from the operator view. */
export function LeadStatusButton({ id, initial }: { id: string; initial: "new" | "done" }) {
  const [status, setStatus] = useState(initial);
  const [busy, setBusy] = useState(false);
  async function toggle() {
    const next = status === "new" ? "done" : "new";
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/leads/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (response.ok) setStatus(next);
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      className={`rounded-full border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide disabled:opacity-60 ${
        status === "new" ? "border-accent/50 text-accent" : "border-line/50 text-muted"
      }`}
    >
      {status === "new" ? "new · mark done" : "done"}
    </button>
  );
}
