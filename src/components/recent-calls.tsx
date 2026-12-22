import { formatDateTime } from "@/lib/format";
import type { UsageRecord } from "@/lib/types";

/**
 * The dashboard's call history: the newest completed calls and what each one
 * counted as. The column headings stay when there is nothing to list, so a new
 * account sees what a row will hold.
 */
export function RecentCalls({ recent }: { recent: UsageRecord[] }) {
  return (
    <section className="card p-5 sm:p-6" aria-labelledby="recent-heading">
      <h2 id="recent-heading" className="font-heading text-xl tracking-tight">
        Recent completed calls
      </h2>
      <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">
        Newest first. A call shows up here once it has finished.
      </p>
      {/* Four short columns, three on a phone: the table never scrolls sideways. */}
      <table className="mt-4 w-full text-left text-[13px]">
        <thead>
          <tr className="border-b border-line/30 text-xs text-muted">
            <th scope="col" className="pb-2 pr-4 font-normal sm:w-[30%]">
              Tool
            </th>
            <th scope="col" className="pb-2 pr-4 font-normal sm:w-[26%]">
              When (UTC)
            </th>
            <th scope="col" className="hidden w-[16%] pb-2 pr-10 text-right font-normal sm:table-cell">
              Took
            </th>
            <th scope="col" className="pb-2 font-normal">
              Counted as
            </th>
          </tr>
        </thead>
        <tbody>
          {recent.length === 0 ? (
            <tr>
              <td colSpan={4} className="pb-1 pt-5">
                <p className="font-heading text-base text-ink">No completed calls</p>
                <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">
                  Your first call lands here with the time it took and whether it counted against your quota.
                </p>
              </td>
            </tr>
          ) : (
            recent.map((entry) => (
              <tr key={entry.id} className="border-b border-line/20 last:border-0">
                <td className="py-2.5 pr-4 font-mono text-xs text-ink [overflow-wrap:anywhere]">{entry.tool}</td>
                <td className="py-2.5 pr-4 text-muted">{formatDateTime(entry.created_at)}</td>
                <td className="hidden whitespace-nowrap py-2.5 pr-10 text-right tabular-nums text-muted sm:table-cell">
                  {entry.latency_ms.toLocaleString("en-US")} ms
                </td>
                <td className={`py-2.5 ${entry.billable && !entry.cached ? "text-ink" : "text-muted"}`}>
                  {entry.cached ? "Free, from cache" : entry.billable ? "1 call" : "Free"}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </section>
  );
}
