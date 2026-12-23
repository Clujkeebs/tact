import type { ActivationCallSummary } from "@/lib/activation";
import { formatTime } from "@/lib/format";

/** The call this page saw arrive, as Tact recorded it: the proof the connection works. */
export function CallReceipt({ call }: { call: ActivationCallSummary }) {
  const rows: Array<[string, string, boolean]> = [
    ["Tool", call.tool, true],
    ["Received", `${formatTime(call.created_at)} UTC`, false],
    ["Took", `${Math.round(call.latency_ms)} ms`, false],
    ["Counted as", call.billable ? "1 call" : call.cached ? "Free, from cache" : "Free", false],
  ];
  return (
    <dl className="mt-4 grid max-w-2xl grid-cols-2 gap-x-6 gap-y-3 rounded-card border border-accent/30 bg-accent/5 p-4 sm:grid-cols-4">
      {rows.map(([term, value, mono]) => (
        <div key={term} className="min-w-0">
          <dt className="meta">{term}</dt>
          <dd className={`mt-0.5 text-sm text-ink [overflow-wrap:anywhere] ${mono ? "font-mono" : ""}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
