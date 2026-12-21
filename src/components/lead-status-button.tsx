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
      className={`min-h-11 rounded-full border px-3 py-2 text-sm tracking-wide disabled:opacity-60 ${
        status === "new" ? "border-accent/50 text-accent" : "border-line/50 text-muted"
      }`}
    >
      {status === "new" ? "New · Mark done" : "Done · Reopen"}
    </button>
  );
}
