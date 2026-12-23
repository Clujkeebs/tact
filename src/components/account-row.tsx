import type { ReactNode } from "react";

/**
 * One setting in the dashboard's account list: what it is on the left, the
 * control on the right, stacked on a phone. The rows share one bordered list,
 * so the settings read as one group instead of a column of separate cards.
 */
export function AccountRow({
  id,
  title,
  about,
  children,
}: {
  /** The heading's id. The row is a region named by it. */
  id: string;
  title: ReactNode;
  about: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="grid gap-x-10 gap-y-4 p-5 sm:p-6 lg:grid-cols-[19rem_minmax(0,1fr)]">
      <div className="min-w-0">
        <h3 id={id} className="font-heading text-lg tracking-tight">
          {title}
        </h3>
        <div className="mt-1 max-w-prose text-sm leading-relaxed text-muted">{about}</div>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** A secondary button in the account list: 40px tall, bordered, never the page's main action. */
export const QUIET_BUTTON =
  "inline-flex min-h-10 items-center justify-center rounded-control border border-line/60 px-4 text-[13px] font-medium text-ink transition hover:border-ink/40 disabled:opacity-60";

/** The button that carries out a destructive action, shown only inside its confirm step. */
export const DANGER_BUTTON =
  "inline-flex min-h-10 items-center justify-center rounded-control bg-danger px-4 text-[13px] font-medium text-background transition disabled:opacity-50";
