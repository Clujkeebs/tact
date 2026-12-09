import index from "../../data/templates.generated.json";
import { getPack, PACKS } from "./packs";
import { KIND_LABELS, parseTemplateSlug, STYLE_IDS, STYLE_LABELS, templateTitle, type StyleId, type TemplateRef } from "./catalog";
import { PAGE_KINDS, type PageKind } from "./types";

/**
 * The published library: the catalogue entries that passed the quality gate,
 * with filters and pagination for the browse page and the API.
 */

export interface LibraryEntry extends TemplateRef {
  title: string;
  kindLabel: string;
  industry: string;
  brand: string;
  styleLabel: string;
  grade: string;
  score: number;
}

const ENTRIES: LibraryEntry[] = index.templates
  .map((item) => {
    const ref = parseTemplateSlug(item.slug);
    if (!ref) return null;
    const pack = getPack(ref.pack)!;
    return {
      ...ref,
      title: templateTitle(ref),
      kindLabel: KIND_LABELS[ref.kind],
      industry: pack.label,
      brand: pack.brand,
      styleLabel: STYLE_LABELS[ref.style],
      grade: item.grade,
      score: item.score,
    };
  })
  .filter((entry): entry is LibraryEntry => entry !== null);

export const LIBRARY_SIZE = ENTRIES.length;
export const PAGE_SIZE = 24;

export const FILTERS = {
  kinds: PAGE_KINDS.map((kind) => ({ value: kind, label: KIND_LABELS[kind] })),
  industries: PACKS.map((pack) => ({ value: pack.id, label: pack.label })),
  styles: STYLE_IDS.map((style) => ({ value: style, label: STYLE_LABELS[style] })),
};

export interface LibraryQuery {
  kind?: string;
  industry?: string;
  style?: string;
  q?: string;
  page?: number;
}

export function searchLibrary(query: LibraryQuery) {
  const q = query.q?.trim().toLowerCase();
  const matches = ENTRIES.filter(
    (entry) =>
      (!query.kind || entry.kind === query.kind) &&
      (!query.industry || entry.pack === query.industry) &&
      (!query.style || entry.style === query.style) &&
      (!q || `${entry.title} ${entry.brand} ${entry.industry}`.toLowerCase().includes(q)),
  );
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, query.page ?? 1), pages);
  return { total: matches.length, page, pages, entries: matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) };
}

export function getLibraryEntry(slug: string): LibraryEntry | undefined {
  return ENTRIES.find((entry) => entry.slug === slug);
}

/** Every published entry, for the sitemap. */
export function allLibraryEntries(): LibraryEntry[] {
  return ENTRIES;
}

/** Same kind in other industries, then same industry in other kinds. */
export function relatedEntries(entry: LibraryEntry, limit = 6): LibraryEntry[] {
  const sameKind = ENTRIES.filter((item) => item.kind === entry.kind && item.pack !== entry.pack && item.style === entry.style);
  const sameIndustry = ENTRIES.filter((item) => item.pack === entry.pack && item.kind !== entry.kind && item.style === entry.style);
  return [...sameKind.slice(0, Math.ceil(limit / 2)), ...sameIndustry.slice(0, Math.floor(limit / 2))];
}

export function isKind(value: string | undefined): value is PageKind {
  return Boolean(value) && (PAGE_KINDS as readonly string[]).includes(value!);
}

export function isStyle(value: string | undefined): value is StyleId {
  return Boolean(value) && (STYLE_IDS as readonly string[]).includes(value!);
}
