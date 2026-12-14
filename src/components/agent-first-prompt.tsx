import type { ReactNode } from "react";
import { FIRST_PROMPT } from "@/lib/activation";
import { CopyButton } from "./copy-button";

/** A part the user replaces, written in angle brackets inside a prompt. */
const PLACEHOLDER = /(<[^<>]+>)/;

/**
 * A prompt the user pastes into their agent, with a copy button.
 *
 * The text is prose, so it is set in the body face and wraps instead of
 * scrolling like code. A part in angle brackets is marked as the one to
 * replace. No hooks: a server page can render it.
 */
export function AgentPrompt({
  text,
  label = "Paste into your agent",
  note,
  className = "",
}: {
  text: string;
  label?: string;
  note?: ReactNode;
  className?: string;
}) {
  // Splitting on a capturing group keeps the placeholders, at the odd indexes.
  const parts = text.split(PLACEHOLDER);

  return (
    <div className={`min-w-0 overflow-hidden rounded-card border border-line/40 bg-background/60 ${className}`}>
      <div className="flex items-center justify-between gap-3 border-b border-line/30 py-1.5 pl-4 pr-1.5">
        <span className="min-w-0 text-[13px] font-medium leading-snug text-muted">{label}</span>
        <CopyButton value={text} label="Copy prompt" />
      </div>
      <p className="px-4 py-3.5 text-sm leading-relaxed text-ink">
        {parts.map((part, index) =>
          index % 2 === 1 ? (
            <span key={index} className="rounded-[4px] bg-accent/10 px-1 py-0.5 text-accent">
              {part}
            </span>
          ) : (
            part
          ),
        )}
      </p>
      {note ? (
        <p className="border-t border-line/30 px-4 py-2.5 text-xs leading-relaxed text-muted">{note}</p>
      ) : null}
    </div>
  );
}

/**
 * The first thing to paste into a connected agent: report the setup once, then
 * run every task through start and finish. Shown under the install tabs, in
 * the activation panel and on the dashboard.
 */
export function AgentFirstPrompt({ className = "" }: { className?: string }) {
  return (
    <AgentPrompt
      className={className}
      label="First prompt"
      text={FIRST_PROMPT}
      note="Put your own task where the placeholder is. The agent reports what it has installed once, then starts and finishes every task through Tact."
    />
  );
}
