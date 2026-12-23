import studies from "@/data/action-studies.json";
import type { Reference } from "./design-references";
import { captureFor } from "./reference-captures";

/**
 * Which reference pages may appear in search.
 *
 * Every reference page stays open to people and linked from the library. A page
 * also gets an index tag and a sitemap line only when it says something a
 * searcher cannot get from another page here or from the site it describes:
 *
 *   1. Tact looked at the site itself. An adapted OpenDesignMD guide never qualifies.
 *   2. The page shows evidence: an approved screenshot or measured actions.
 *   3. A person has edited it, with a date in `EDITED`.
 *   4. It carries at least `MIN_OWN_WORDS` words of its own, so the shared
 *      template around it (about 250 words) is not most of the page.
 *
 * The page and the sitemap both read this function, so they cannot disagree.
 */
export const MIN_OWN_WORDS = 250;

/** Reference pages a person rewrote for readers, by slug, with the date of that edit. None yet. */
export const EDITED: ReadonlyMap<string, string> = new Map<string, string>([]);

export type HeldBack = "adapted-guide" | "no-evidence" | "not-edited" | "too-short";

type Study = { slug: string; actions: { label: string }[] };

const words = (value: unknown): number =>
  typeof value === "string"
    ? value.split(/\s+/).filter(Boolean).length
    : value && typeof value === "object"
      ? Object.values(value).reduce((sum: number, part) => sum + words(part), 0)
      : 0;

/** Words written for this one site: its notes, the proposal and its measured actions. */
export function ownWords(site: Reference): number {
  const notes = "observed" in site ? site.observed : site.reported;
  const labels = (studies as Study[]).find((study) => study.slug === site.slug)?.actions.map((action) => action.label);
  return words(site.name) + words(site.screen) + words(notes) + words(site.proposal) + words(labels);
}

/** Why a page is kept out of search. An empty list means it may be indexed. */
export function heldBack(site: Reference, edited: ReadonlyMap<string, string> = EDITED): HeldBack[] {
  const reasons: HeldBack[] = [];
  if (!("observed" in site)) reasons.push("adapted-guide");
  if (!captureFor(site) && !(studies as Study[]).some((study) => study.slug === site.slug)) reasons.push("no-evidence");
  if (!edited.has(site.slug)) reasons.push("not-edited");
  if (ownWords(site) < MIN_OWN_WORDS) reasons.push("too-short");
  return reasons;
}

export function referenceIndexable(site: Reference, edited?: ReadonlyMap<string, string>): boolean {
  return heldBack(site, edited).length === 0;
}

/** The day an indexable page last changed: the newer of the site check and the edit. */
export function referenceUpdated(site: Reference, edited: ReadonlyMap<string, string> = EDITED): string {
  const edit = edited.get(site.slug) ?? "";
  return edit > site.checked ? edit : site.checked;
}
