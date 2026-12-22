import type { ReactNode } from "react";

/**
 * Empty state for panels whose data can legitimately be zero. The title says
 * what is missing, the body says how it gets there, and the action starts it.
 */
export function EmptyState({
  title,
  body,
  action,
  compact = false,
}: {
  title: string;
  body: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 rounded-card border border-dashed border-line/40 bg-background/30 px-5 text-center ${
        compact ? "py-6" : "py-10"
      }`}
    >
      <span className="grid h-8 w-8 grid-cols-2 gap-1" aria-hidden="true">
        <span className="rounded bg-accent/60" />
        <span className="rounded bg-accent/20" />
        <span className="rounded bg-accent/20" />
        <span className="rounded bg-accent/60" />
      </span>
      <div>
        <p className="text-[15px] font-medium leading-snug text-ink">{title}</p>
        <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted">{body}</p>
      </div>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
