import Link from "next/link";
import type { RunEntry } from "@/lib/agent/run";
import { formatDateTime } from "@/lib/format";
import { runFocusLink, runFocusView, type RunFocusFilter, type RunFocusQuery } from "./dashboard-run-focus";

const FILTERS = [
  { id: "unfinished", label: "Unfinished" },
  { id: "done", label: "Reported done" },
] as const satisfies { id: RunFocusFilter; label: string }[];

export function DashboardWorkFocus({
  runs, filter, page,
}: { runs: RunEntry[]; filter?: RunFocusQuery; page?: RunFocusQuery }) {
  const view = runFocusView(runs, filter, page);
  return (
    <section id="work-focus" className="card scroll-mt-24 p-5" aria-labelledby="work-focus-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="work-focus-title" className="font-heading text-lg tracking-tight">Work to revisit</h2>
          <p className="mt-1 max-w-lg text-sm leading-relaxed text-muted">
            Find unfinished work in your saved runs. A missing finish does not mean the agent is still running.
          </p>
        </div>
        <nav aria-label="Filter saved runs" className="flex flex-wrap gap-2">
          {FILTERS.map(({ id, label }) => (
            <Link key={id} href={runFocusLink(id)} prefetch={false}
              aria-current={view.filter === id ? "page" : undefined}
              className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm transition hover:text-ink ${view.filter === id ? "border-accent/60 bg-accent/10 text-ink" : "border-line/40 text-muted"}`}>
              {label} <span className="font-mono text-xs">{view.counts[id]}</span>
            </Link>
          ))}
        </nav>
      </div>

      {view.rows.length === 0 ? (
        <p className="mt-4 border-t border-line/30 pt-4 text-sm text-muted">
          {view.filter === "done" ? "No runs were reported done in this history." : "No unfinished runs in this history."}
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-line/30 border-t border-line/30">
          {view.rows.map((run) => (
            <li key={run.id} className="grid gap-2 py-3 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-w-0">
                <p className="break-words text-sm font-medium text-ink"><bdi>{run.goal}</bdi></p>
                {run.finished_at && run.outcome === "partial" && run.remaining?.length ? (
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-relaxed text-muted">
                    {run.remaining.map((step, index) => <li key={index} className="break-words"><bdi>{step}</bdi></li>)}
                  </ul>
                ) : null}
              </div>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-muted sm:justify-end">
                <span>
                  {view.filter === "done" ? "Reported done" : run.outcome === "failed" ? "Failed attempt · review or retry" : run.finished_at ? "Partly done" : "No finish recorded"}
                </span>
                <span className="text-[11px]">Started {formatDateTime(run.started_at)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}

      {view.pages > 1 ? (
        <nav aria-label="Saved run pages" className="mt-4 flex flex-wrap items-center gap-4 border-t border-line/30 pt-2 text-xs text-muted">
          <span>{view.offset + 1}–{view.offset + view.rows.length} of {view.count}</span>
          {view.page > 1 ? <Link className="inline-flex min-h-10 items-center link-underline" prefetch={false} href={runFocusLink(view.filter, view.page - 1)}>Newer runs</Link> : null}
          {view.page < view.pages ? <Link className="inline-flex min-h-10 items-center link-underline" prefetch={false} href={runFocusLink(view.filter, view.page + 1)}>Older runs</Link> : null}
        </nav>
      ) : null}
    </section>
  );
}
