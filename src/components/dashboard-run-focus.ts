import type { RunEntry } from "@/lib/agent/run";

export type RunFocusFilter = "unfinished" | "done";
export type RunFocusQuery = string | string[] | undefined;
const PAGE_SIZE = 6;

export function runFocusView(runs: RunEntry[], rawFilter: RunFocusQuery, rawPage: RunFocusQuery) {
  const filter: RunFocusFilter = rawFilter === "done" ? "done" : "unfinished";
  const unfinished = runs.filter((run) => !run.finished_at || run.outcome === "partial");
  const done = runs.filter((run) => Boolean(run.finished_at) && run.outcome === "done");
  const selected = filter === "done" ? done : unfinished;
  const pages = Math.max(1, Math.ceil(selected.length / PAGE_SIZE));
  const requested = typeof rawPage === "string" && /^\d{1,7}$/.test(rawPage) ? Number(rawPage) : 1;
  const page = Math.min(pages, Math.max(1, requested));
  const offset = (page - 1) * PAGE_SIZE;

  return {
    filter, page, pages, offset,
    rows: selected.slice(offset, offset + PAGE_SIZE),
    count: selected.length,
    counts: { unfinished: unfinished.length, done: done.length },
  };
}

export function runFocusLink(filter: RunFocusFilter, page = 1): string {
  return `/dashboard?work=${filter}${page > 1 ? `&workPage=${page}` : ""}#work-focus`;
}
