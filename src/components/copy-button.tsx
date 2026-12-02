"use client";

import { useState } from "react";

export function CopyButton({
  value,
  label = "Copy",
  className = "",
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className={`inline-flex items-center gap-1.5 rounded-md border border-line/50 bg-background/70 px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide text-muted transition hover:border-ink/40 hover:text-ink ${className}`}
      aria-live="polite"
    >
      {copied ? "Copied" : label}
    </button>
  );
}
