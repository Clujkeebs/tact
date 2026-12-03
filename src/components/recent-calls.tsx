import Link from "next/link";
import type { UsageRecord } from "@/lib/types";
import { EmptyState } from "./empty-state";

/** The dashboard's call history, shared by the activating and activated layouts. */
export function RecentCalls({ recent }: { recent: UsageRecord[] }) {
  return (
    <section className="card p-5" aria-labelledby="recent-heading">
      <div className="flex items-center justify-between">
        <h2 id="recent-heading" className="font-heading text-lg font-semibold tracking-tight">
          Recent completed calls
        </h2>
        <Link href="/docs" className="font-mono text-[10px] uppercase tracking-wide text-muted hover:text-ink">
          API docs
        </Link>
      </div>
      <p className="mt-1 text-xs text-muted">Newest first. In-flight calls appear after they finish.</p>
      {recent.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            compact
            title="No completed calls"
            body="The first successful tool call — cached or billable — shows up here with its latency and billing status."
          />
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line/30 font-mono text-[10px] uppercase tracking-wide text-muted">
                <th scope="col" className="pb-2 pr-3 font-normal">
                  Tool
                </th>
                <th scope="col" className="pb-2 pr-3 font-normal">
                  When
                </th>
                <th scope="col" className="pb-2 pr-3 font-normal">
                  Latency
                </th>
                <th scope="col" className="pb-2 font-normal">
                  Billed
                </th>
              </tr>
            </thead>
            <tbody>
              {recent.map((entry) => (
                <tr key={entry.id} className="border-b border-line/20 last:border-0">
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-ink">{entry.tool}</td>
                  <td className="py-2.5 pr-3 text-muted">
                    {new Date(entry.created_at).toISOString().slice(5, 16).replace("T", " ")}
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-muted">{entry.latency_ms}ms</td>
                  <td className="py-2.5">
                    {entry.cached ? (
                      <span className="rounded-full border border-line/40 px-2 py-0.5 font-mono text-[10px] text-muted">
                        cache
                      </span>
                    ) : entry.billable ? (
                      <span className="font-mono text-[10px] text-ink">1 call</span>
                    ) : (
                      <span className="font-mono text-[10px] text-muted">free</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
