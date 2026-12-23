import index from "../../data/templates.generated.json";
import { getPack, PACKS } from "./packs";
import { KIND_LABELS, parseTemplateSlug, STYLE_IDS, STYLE_LABELS, templateIdentity, templateTitle, type StyleId, type TemplateRef } from "./catalog";
import { DIRECTIONS } from "./directions";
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
      brand: templateIdentity(ref).name,
      styleLabel: STYLE_LABELS[ref.style],
      grade: item.grade,
      score: item.score,
    };
  })
  .filter((entry): entry is LibraryEntry => entry !== null);

/**
 * Browse order. The index is grouped by page type, brand and direction, which
 * would put six takes on one brand side by side. A fixed stride that shares no
 * factor with the library size visits every entry once and makes neighbours
 * differ in page type, brand and direction.
 */
function mixed(entries: LibraryEntry[]): LibraryEntry[] {
  const size = entries.length;
  if (size < 3) return entries;
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  let stride = Math.floor(size * 0.38196601125) | 1;
  while (gcd(stride, size) !== 1) stride += 2;
  return entries.map((_, i) => entries[(i * stride) % size]);
}

/**
 * Shown first when nothing is filtered or searched: pages looked at by eye at
 * phone and desktop size, one per business, spread over kinds and directions.
 */
const REVIEWED = [
  "saas-landing--restaurant--cinematic",
  "saas-landing--fitness--poster",
  "ecommerce-pdp--fashion--atelier",
  "dashboard--energy--atelier",
  "ai-landing--accounting--cinematic",
  "saas-landing--travel--editorial",
  "portfolio--studio--poster",
  "saas-landing--clinic--kinetic",
  "careers--devtools--editorial",
  "ai-landing--wellness--cinematic",
  "saas-landing--coffee--product",
  "ai-landing--real-estate--cinematic",
  "portfolio--furniture--product",
  "saas-landing--podcast--kinetic",
  "ai-landing--logistics--cinematic",
  "saas-landing--course--organic",
];

const BROWSE = (() => {
  const first = REVIEWED.map((slug) => ENTRIES.find((entry) => entry.slug === slug)).filter((entry): entry is LibraryEntry => entry !== undefined);
  return [...first, ...mixed(ENTRIES.filter((entry) => !REVIEWED.includes(entry.slug)))];
})();

export const LIBRARY_SIZE = ENTRIES.length;
export const PAGE_SIZE = 24;

export const FILTERS = {
  kinds: PAGE_KINDS.map((kind) => ({ value: kind, label: KIND_LABELS[kind] })),
  industries: PACKS.map((pack) => ({ value: pack.id, label: pack.label })),
  styles: STYLE_IDS.map((style) => ({ value: style, label: STYLE_LABELS[style], blurb: DIRECTIONS[style].blurb })),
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
  const matches = BROWSE.filter(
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
  // Parsing first lets links published under the old style names open their successor.
  const canonical = parseTemplateSlug(slug)?.slug ?? slug;
  return ENTRIES.find((entry) => entry.slug === canonical);
}

/** Every published entry, for the sitemap. */
export function allLibraryEntries(): LibraryEntry[] {
  return ENTRIES;
}

/** The same page in the other art directions. */
export function otherDirections(entry: LibraryEntry): LibraryEntry[] {
  return ENTRIES.filter((item) => item.kind === entry.kind && item.pack === entry.pack && item.style !== entry.style);
}

/** Same page type for other brands, then other pages for this brand, in the same direction. */
export function relatedEntries(entry: LibraryEntry, limit = 6): LibraryEntry[] {
  const sameKind = BROWSE.filter((item) => item.kind === entry.kind && item.pack !== entry.pack && item.style === entry.style);
  const sameIndustry = ENTRIES.filter((item) => item.pack === entry.pack && item.kind !== entry.kind && item.style === entry.style);
  return [...sameKind.slice(0, Math.ceil(limit / 2)), ...sameIndustry.slice(0, Math.floor(limit / 2))];
}

export function isKind(value: string | undefined): value is PageKind {
  return Boolean(value) && (PAGE_KINDS as readonly string[]).includes(value!);
}

export function isStyle(value: string | undefined): value is StyleId {
  return Boolean(value) && (STYLE_IDS as readonly string[]).includes(value!);
}
