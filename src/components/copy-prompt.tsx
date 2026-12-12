"use client";

import { useState } from "react";

/** Copies a ready-to-paste agent instruction. Falls back to a visible message if the clipboard is blocked. */
export function CopyPrompt({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2000);
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex items-center gap-2 self-start rounded-control border border-line/60 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-ink transition hover:border-ink/60 hover:bg-elevated"
      aria-label={`Copy the agent prompt for ${label}`}
    >
      {state === "copied" ? "Copied" : state === "failed" ? "Copy blocked" : "Copy agent prompt"}
    </button>
  );
}
