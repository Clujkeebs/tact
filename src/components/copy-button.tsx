"use client";

import { useEffect, useRef, useState } from "react";

type State = "idle" | "copied" | "failed";

export function CopyButton({
  value,
  label = "Copy",
  className = "",
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const [state, setState] = useState<State>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  function resetLater() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 1800);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      setState("failed");
    }
    resetLater();
  }

  return (
    <>
      <button
        type="button"
        onClick={copy}
        className={`inline-flex items-center gap-1.5 rounded-control border border-line/50 bg-background/70 px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide text-muted transition hover:border-ink/40 hover:text-ink ${className}`}
      >
        {state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : label}
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {state === "copied" ? "Copied to clipboard" : state === "failed" ? "Copy failed. Select the text to copy it." : ""}
      </span>
    </>
  );
}
