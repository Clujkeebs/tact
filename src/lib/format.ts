/**
 * Deterministic formatters for the UI.
 *
 * The locale and time zone are fixed so a timestamp formats identically on the
 * server and in the browser (no hydration mismatch), and so the output does not
 * depend on the visitor's machine.
 */
const DATE = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const LONG_DATE = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });
const SHORT_DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const DATE_TIME = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
});
const TIME = new Intl.DateTimeFormat("en-US", { timeStyle: "medium", timeZone: "UTC" });
const USD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

function toDate(value: string | Date): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** An unparseable string is returned unchanged; an invalid Date renders empty. */
function fallback(value: string | Date): string {
  return typeof value === "string" ? value : "";
}

export function formatDate(value: string | Date): string {
  const date = toDate(value);
  return date ? DATE.format(date) : fallback(value);
}

export function formatLongDate(value: string | Date): string {
  const date = toDate(value);
  return date ? LONG_DATE.format(date) : fallback(value);
}

export function formatShortDate(value: string | Date): string {
  const date = toDate(value);
  return date ? SHORT_DATE.format(date) : fallback(value);
}

export function formatDateTime(value: string | Date): string {
  const date = toDate(value);
  return date ? DATE_TIME.format(date) : fallback(value);
}

export function formatTime(value: string | Date): string {
  const date = toDate(value);
  return date ? TIME.format(date) : fallback(value);
}

export function formatUsd(amount: number): string {
  return USD.format(amount);
}
