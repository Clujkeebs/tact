"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { formatShortDate } from "@/lib/format";
import type { UsageDay } from "@/lib/types";

/** Height of the plot in pixels, without the room above it for the value of a tall bar. */
const PLOT = 128;

function plural(count: number, word: string): string {
  return `${count.toLocaleString("en-US")} ${word}${count === 1 ? "" : "s"}`;
}

/** The date axis under the plot: the first day, the middle day and today. */
function DateAxis({ days }: { days: UsageDay[] }) {
  const middle = Math.floor(days.length / 2);
  return (
    <div aria-hidden="true" className="relative mt-2 h-4 text-[11px] leading-4 text-muted">
      <span className="absolute left-0">{days[0] ? formatShortDate(days[0].date) : ""}</span>
      {days.length > 6 ? (
        <span className="absolute -translate-x-1/2" style={{ left: `${((middle + 0.5) / days.length) * 100}%` }}>
          {formatShortDate(days[middle].date)}
        </span>
      ) : null}
      <span className="absolute right-0">Today</span>
    </div>
  );
}

/**
 * Completed calls a day for the last 14 days: one series, one colour.
 *
 * Each day is a column you can point at or reach with the arrow keys (the
 * chart is one tab stop), and the same numbers sit in a table under it, so
 * no value is only in a tooltip.
 *
 * With no calls in the window, `empty` is shown inside the same frame and
 * date axis, so the place the bars will appear is already on the page.
 */
export function UsageChart({ days, empty }: { days: UsageDay[]; empty?: ReactNode }) {
  const last = days.length - 1;
  const max = Math.max(1, ...days.map((day) => day.calls));
  const peak = days.reduce((best, day, index) => (day.calls > days[best].calls ? index : best), 0);
  const [stop, setStop] = useState(last);
  const [shown, setShown] = useState<number | null>(null);
  const columns = useRef<Array<HTMLDivElement | null>>([]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>, index: number) {
    const next =
      event.key === "ArrowRight"
        ? Math.min(last, index + 1)
        : event.key === "ArrowLeft"
          ? Math.max(0, index - 1)
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : -1;
    if (next < 0) return;
    event.preventDefault();
    setStop(next);
    columns.current[next]?.focus();
  }

  /** Above the bar it describes, and kept inside the plot at both ends. */
  function tipStyle(index: number): CSSProperties {
    const top = PLOT - (days[index].calls / max) * PLOT - 6;
    const left = (index / days.length) * 100;
    const right = ((index + 1) / days.length) * 100;
    if (index < 4) return { top, left: `${left}%` };
    if (index > last - 4) return { top, right: `${100 - right}%` };
    return { top, left: `${(left + right) / 2}%`, transform: "translate(-50%, -100%)" };
  }

  const active = shown === null ? null : days[shown];

  if (empty && days.every((day) => day.calls === 0)) {
    return (
      <div className="flex h-full gap-2">
        <div
          aria-hidden="true"
          className="flex w-6 shrink-0 flex-col justify-end pb-6 text-right text-[11px] leading-none text-muted"
        >
          <span className="translate-y-1/2">0</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex min-h-[11rem] flex-1 flex-col items-center justify-center border-b border-t border-b-line/70 border-t-line/20 px-3 py-5 text-center">
            {empty}
          </div>
          <DateAxis days={days} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex gap-2 pt-9">
        {/* The scale: the busiest day at the top, zero at the baseline. */}
        <div
          aria-hidden="true"
          className="flex w-6 shrink-0 flex-col justify-between text-right text-[11px] leading-none text-muted"
          style={{ height: PLOT }}
        >
          <span className="-translate-y-1/2">{max.toLocaleString("en-US")}</span>
          <span className="translate-y-1/2">0</span>
        </div>

        <div className="min-w-0 flex-1">
          <div
            role="group"
            aria-label="Completed calls per day, last 14 days"
            className="relative flex items-stretch gap-0.5 border-b border-t border-b-line/70 border-t-line/20"
            style={{ height: PLOT }}
          >
            {days.map((day, index) => (
              <div
                key={day.date}
                ref={(node) => {
                  columns.current[index] = node;
                }}
                role="img"
                aria-label={`${formatShortDate(day.date)}: ${plural(day.calls, "completed call")}, ${day.billable.toLocaleString("en-US")} counted`}
                tabIndex={index === stop ? 0 : -1}
                onFocus={() => setShown(index)}
                onBlur={() => setShown((current) => (current === index ? null : current))}
                onMouseEnter={() => setShown(index)}
                onMouseLeave={() => setShown((current) => (current === index ? null : current))}
                onKeyDown={(event) => onKeyDown(event, index)}
                className="relative flex min-w-0 flex-1 items-end justify-center rounded-[2px] outline-offset-1"
              >
                {day.calls > 0 ? (
                  <div
                    className={`w-full max-w-6 rounded-t-[4px] ${shown === index ? "bg-accent" : "bg-accent/75"}`}
                    style={{ height: `${Math.max(3, (day.calls / max) * 100)}%` }}
                  >
                    {/* One number on the chart: the busiest day. The rest are a hover or a key press away. */}
                    {index === peak && shown !== index ? (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 -translate-y-full pb-1 text-center text-[11px] leading-none text-ink"
                      >
                        {day.calls.toLocaleString("en-US")}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))}

            {active && shown !== null ? (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute z-10 whitespace-nowrap rounded-control border border-line/60 bg-elevated px-2 py-1 text-xs text-ink ${
                  shown < 4 || shown > last - 4 ? "-translate-y-full" : ""
                }`}
                style={tipStyle(shown)}
              >
                <span className="text-muted">{formatShortDate(active.date)}</span>{" "}
                {`${active.calls.toLocaleString("en-US")} completed, ${active.billable.toLocaleString("en-US")} counted`}
              </div>
            ) : null}
          </div>

          <DateAxis days={days} />
        </div>
      </div>

      <details className="mt-2">
        <summary className="cursor-pointer py-3 text-xs text-muted transition hover:text-ink">
          Show these numbers as a table
        </summary>
        <table className="w-full max-w-sm text-left text-xs tabular-nums">
          <caption className="sr-only">Completed calls per day, newest first</caption>
          <thead>
            <tr className="border-b border-line/30 text-muted">
              <th scope="col" className="py-2 pr-3 font-normal">
                Day
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-normal">
                Completed
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                Counted
              </th>
            </tr>
          </thead>
          <tbody>
            {[...days].reverse().map((day) => (
              <tr key={day.date} className="border-b border-line/20 last:border-0">
                <th scope="row" className="py-2 pr-3 font-normal text-muted">
                  {formatShortDate(day.date)}
                </th>
                <td className="py-2 pr-3 text-right text-ink">{day.calls.toLocaleString("en-US")}</td>
                <td className="py-2 text-right text-ink">{day.billable.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
