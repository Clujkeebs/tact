import Link from "next/link";
import { hasRecordedEvidence, type RunEntry } from "@/lib/agent/run";
import { formatDateTime } from "@/lib/format";
import { runFocusLink, runFocusView, type RunFocusFilter, type RunFocusQuery } from "./dashboard-run-focus";

const FILTERS = [
  { id: "unfinished", label: "Unfinished" },
  { id: "done", label: "Reported done" },
] as const satisfies { id: RunFocusFilter; label: string }[];

// Only render facts from this row. A client can report a simulation as its task,
// and the dashboard cannot infer execution or authenticate an external result.
function RunReceipt({ run }: { run: RunEntry }) {
  const finished = Number.isFinite(Date.parse(run.finished_at ?? "")) &&
    (run.outcome === "done" || run.outcome === "partial" || run.outcome === "failed");
  const proof = hasRecordedEvidence(run);
  const required = [
    run.optimize ? "A before and after comparison" : "A check and its observed result",
    run.delivery && "acceptance at the intended entry point",
    run.delivery?.visual && "visual review",
    run.delivery?.motion && "playback, reduced motion, fallback and mobile budget",
    run.delivery?.motion === "ui-motion" && "phone and tablet review",
    run.delivery?.site_goal === "service_intake" && "saved submission, access checks and independent review",
    run.delivery?.integration === "required" && "integration checks",
  ].filter(Boolean).join(", ");
  const next = !finished ? "Execution unknown. Check the original chat for a result before retrying."
    : run.outcome === "failed" ? "Client reported failure. Review the failed check before retrying."
    : run.outcome === "partial" ? "Client reported partial work. Confirm what remains before continuing."
    : proof ? "Client-reported evidence only. Confirm external results at their source."
    : "No qualifying proof on record. Check the result before relying on it.";
  return (
    <div role="group" aria-label="Run receipt" className="min-w-0 rounded-control bg-background p-3 text-sm sm:col-span-2">
      <dl className="grid gap-2 sm:grid-cols-3">
        <div><dt className="text-xs text-muted">Start</dt><dd>{Number.isFinite(Date.parse(run.started_at)) ? "Recorded" : "Unknown"}</dd></div>
        <div><dt className="text-xs text-muted">Finish</dt><dd>{finished ? "Recorded" : "Unknown"}</dd></div>
        <div><dt className="text-xs text-muted">Evidence recorded</dt><dd>{proof ? "Client report accepted" : "No qualifying record"}</dd></div>
      </dl>
      <p className="mt-3 text-muted"><span className="font-medium text-ink">Evidence required</span> · {required}</p>
      <p className="mt-1 font-medium">{next}</p>
    </div>
  );
}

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
            Receipts show what Tact recorded. Studio simulations do not create runs. Activity outside Tact is unknown.
          </p>
        </div>
        <nav aria-label="Filter saved runs" className="flex flex-wrap gap-2">
          {FILTERS.map(({ id, label }) => (
            <Link key={id} href={runFocusLink(id)} prefetch={false}
              aria-current={view.filter === id ? "page" : undefined}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm transition hover:text-ink ${view.filter === id ? "border-accent/60 bg-accent/10 text-ink" : "border-line/40 text-muted"}`}>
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
                  {!Number.isFinite(Date.parse(run.finished_at ?? "")) ? "No finish recorded" : view.filter === "done" ? "Reported done" : run.outcome === "failed" ? "Failed attempt · review or retry" : "Partly done"}
                </span>
                <span className="text-[11px]">Started {formatDateTime(run.started_at)}</span>
              </div>
              <RunReceipt run={run} />
            </li>
          ))}
        </ul>
      )}

      {view.pages > 1 ? (
        <nav aria-label="Saved run pages" className="mt-4 flex flex-wrap items-center gap-4 border-t border-line/30 pt-2 text-xs text-muted">
          <span>{view.offset + 1}–{view.offset + view.rows.length} of {view.count}</span>
          {view.page > 1 ? <Link className="inline-flex min-h-11 items-center link-underline" prefetch={false} href={runFocusLink(view.filter, view.page - 1)}>Newer runs</Link> : null}
          {view.page < view.pages ? <Link className="inline-flex min-h-11 items-center link-underline" prefetch={false} href={runFocusLink(view.filter, view.page + 1)}>Older runs</Link> : null}
        </nav>
      ) : null}
    </section>
  );
}
