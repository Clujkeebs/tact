import { formatShortDate } from "@/lib/format";
import type { UsageDay } from "@/lib/types";

/** A dependency-free bar chart: 14 days of calls, billable highlighted. */
export function UsageChart({ days }: { days: UsageDay[] }) {
  const max = Math.max(1, ...days.map((day) => day.calls));
  return (
    <div>
      <div
        className="flex h-32 items-stretch gap-1.5"
        role="img"
        aria-label="Completed calls per day, last 14 days"
      >
        {days.map((day) => {
          const height = Math.max(2, Math.round((day.calls / max) * 100));
          return (
            <div key={day.date} className="group relative flex h-full flex-1 flex-col justify-end">
              <div
                className={`w-full rounded-sm ${day.calls > 0 ? "bg-accent/80" : "bg-line/40"}`}
                style={{ height: `${height}%` }}
                title={`${day.date}: ${day.calls} completed calls`}
              />
              <span className="pointer-events-none absolute -top-7 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-control bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-ink group-hover:block">
                {day.calls}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10px] text-muted">
        <span>{days[0] ? formatShortDate(days[0].date) : ""}</span>
        <span>today</span>
      </div>
    </div>
  );
}
