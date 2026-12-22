"use client";

import { useEffect, useRef, useState } from "react";

type State = "idle" | "copied" | "failed";

/**
 * Copies a value and says what happened: the label turns to "Copied" or
 * "Copy failed" and a status line tells a screen reader the same.
 */
export function CopyButton({
  value,
  label = "Copy",
  context,
  className = "",
}: {
  value: string;
  label?: string;
  /** What is being copied, read after the label by a screen reader only: "Copy" + " the install command". */
  context?: string;
  className?: string;
}) {
  const [state, setState] = useState<State>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  // A failure stays up longer: it is the one a visitor has to act on.
  function resetLater(next: State) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), next === "failed" ? 4000 : 1800);
  }

  async function copy() {
    let next: State = "copied";
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      next = "failed";
    }
    setState(next);
    resetLater(next);
  }

  return (
    <>
      <button
        type="button"
        onClick={copy}
        data-state={state}
        className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-control border border-line/60 bg-background/70 px-3 text-[13px] font-medium text-ink/80 transition-colors hover:border-ink/40 hover:text-ink data-[state=copied]:border-accent/60 data-[state=failed]:border-warning/60 data-[state=copied]:text-accent data-[state=failed]:text-warning ${className}`}
      >
        {state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : label}
        {state === "idle" && context ? <span className="sr-only"> {context}</span> : null}
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {state === "copied" ? "Copied to clipboard" : state === "failed" ? "Copy failed. Select the text to copy it." : ""}
      </span>
    </>
  );
}
