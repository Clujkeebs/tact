import type { Finding, ImproveReport, Moved, WeekTable } from "@/lib/agent/improve";

const TYPE_NAMES: Record<Finding["type"], string> = {
  falling: "Falling",
  rewrite: "Rewrite",
  retire: "Retire",
  gap: "Gap",
  lesson_check: "Lesson to check",
};

const total = (week: WeekTable, field: "runs" | "done" | "proven") => Object.values(week.kinds).reduce((sum, row) => sum + row[field], 0);
const share = (part: number, whole: number) => (whole > 0 ? `${Math.min(100, Math.round((part / whole) * 100))}%` : "None yet");

/** The owner's weekly review: what to change next, and what the ranking already changed. Counts only, so no account can be picked out here. */
export function AdminImprove({ report }: { report: ImproveReport | null }) {
  if (!report) return <p className="text-sm">The weekly review is unavailable. Refresh to retry.</p>;
  const { review, weeks } = report;
  const { already } = review;
  return (
    <section aria-labelledby="improve">
      <h2 id="improve" className="font-heading text-xl tracking-tight">Weekly self-review</h2>
      <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">
        <span className="text-ink">{review.say}</span>
        {review.runs_before !== null && review.status === "ready" ? ` The week before had ${review.runs_before}.` : ""}
      </p>

      {review.findings.length > 0 && (
        <ol className="mt-4 divide-y divide-line/30 rounded-card border border-line/40">
          {review.findings.map((finding) => (
            <li key={`${finding.type}:${finding.kind ?? ""}:${finding.subject}`} className="grid gap-x-6 gap-y-2 p-4 text-sm sm:grid-cols-[minmax(0,1fr)_10rem]">
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <p className="text-muted">{TYPE_NAMES[finding.type]}</p>
                <h3 className="font-medium text-ink">{finding.title}</h3>
                <p className="mt-1 max-w-prose leading-relaxed text-muted">{finding.evidence}</p>
                <p className="mt-1 max-w-prose leading-relaxed text-ink">{finding.change}</p>
              </div>
              <dl className="flex gap-6 sm:justify-end sm:text-right">
                <div>
                  <dt className="text-muted">Last week</dt>
                  <dd className="tabular-nums text-ink"><span className="font-heading text-lg">{finding.now}</span> <span className="block text-muted">{finding.measure}</span></dd>
                </div>
                <div>
                  <dt className="text-muted">Before</dt>
                  <dd className="tabular-nums text-muted">{finding.before ?? "No data"}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ol>
      )}
      {review.left_out > 0 && <p className="mt-3 text-sm text-muted">{review.left_out} smaller {review.left_out === 1 ? "finding is" : "findings are"} not listed.</p>}
      {review.notes.map((note) => <p key={note} className="mt-3 max-w-prose text-sm leading-relaxed text-muted">{note}</p>)}

      <h3 className="mt-8 text-sm font-medium text-ink">What Tact already changed by itself</h3>
      {already.lifted_total + already.sunk_total + already.lessons_hidden === 0 ? (
        <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">Nothing yet. A skill moves once three accounts have reported on it.</p>
      ) : (
        <>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <MovedList title="Offered earlier" list={already.lifted} count={already.lifted_total} />
            <MovedList title="Offered later" list={already.sunk} count={already.sunk_total} />
          </div>
          <p className="mt-3 text-sm text-muted">{already.lessons_hidden} shared {already.lessons_hidden === 1 ? "lesson is" : "lessons are"} no longer shown, because the problem kept coming back.</p>
        </>
      )}

      {weeks.length > 0 && (
        <div className="mt-8 overflow-x-auto" tabIndex={0} role="region" aria-label="Finished runs by week">
          <table className="w-full max-w-xl text-sm">
            <caption className="pb-2 text-left text-sm font-medium text-ink">Last {weeks.length === 1 ? "week" : `${weeks.length} weeks`}</caption>
            <thead>
              <tr className="text-muted">
                <th scope="col" className="py-2 pr-4 text-left font-normal">Week of</th>
                <th scope="col" className="py-2 pr-4 text-right font-normal">Accounts</th>
                <th scope="col" className="py-2 pr-4 text-right font-normal">Runs</th>
                <th scope="col" className="py-2 pr-4 text-right font-normal">Done</th>
                <th scope="col" className="py-2 text-right font-normal">With proof</th>
              </tr>
            </thead>
            <tbody>
              {weeks.map((week) => (
                <tr key={week.week} className="border-t border-line/40">
                  <th scope="row" className="py-2 pr-4 text-left font-normal tabular-nums text-ink">{week.week}</th>
                  <td className="py-2 pr-4 text-right tabular-nums text-ink">{week.accounts}</td>
                  <td className="py-2 pr-4 text-right tabular-nums text-ink">{total(week, "runs")}</td>
                  <td className="py-2 pr-4 text-right tabular-nums text-muted">{share(total(week, "done"), total(week, "runs"))}</td>
                  <td className="py-2 text-right tabular-nums text-muted">{share(total(week, "proven"), total(week, "runs"))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 max-w-prose text-sm leading-relaxed text-muted">
        Outcomes are what agents reported. One account counts for at most ten runs per kind of work a week, and the owner&apos;s runs are left out.
      </p>
    </section>
  );
}

function MovedList({ title, list, count }: { title: string; list: Moved[]; count: number }) {
  return (
    <div className="card p-4">
      <h4 className="text-sm font-medium text-ink">{title} <span className="tabular-nums text-muted">{count}</span></h4>
      {list.length === 0 ? (
        <p className="mt-2 text-sm text-muted">None.</p>
      ) : (
        <ul className="mt-2 space-y-2 text-sm">
          {list.map((entry) => (
            <li key={`${entry.kind}:${entry.id}`} className="border-t border-line/40 pt-2 [overflow-wrap:anywhere]">
              <span className="text-ink">{entry.id}</span> <span className="text-muted">on {entry.kind} work: {entry.evidence}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
