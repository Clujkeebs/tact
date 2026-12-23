import studies from "@/data/action-studies.json";
import { sites } from "./design-references";

/**
 * Numbers for the two reference topic pages, counted from the same records the
 * single-site pages show. Nothing here is typed by hand, so a page cannot quote
 * a count the library does not hold.
 */

export function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

type Box = number[];
interface Action { slug: string; name: string; label: string; desktop: Box; phone: Box }

const bySlug = new Map(sites.map((site) => [site.slug, site]));

export const ACTIONS: Action[] = studies.flatMap((study) => {
  const site = bySlug.get(study.slug);
  return site ? study.actions.map((action) => ({ slug: study.slug, name: site.name, ...action })) : [];
});

const count = (test: (action: Action) => boolean) => ACTIONS.filter(test).length;
const height = (box: Box) => box[3];
const width = (box: Box) => box[2];
const top = (box: Box) => box[1];

/** 24 px is the WCAG 2.2 AA minimum target size, 44 px the AAA one. */
export const BUTTONS = {
  sites: new Set(ACTIONS.map((action) => action.slug)).size,
  actions: ACTIONS.length,
  checked: ACTIONS.map((action) => bySlug.get(action.slug)!.checked).sort().at(-1)!,
  medianHeight: { desktop: median(ACTIONS.map((a) => height(a.desktop))), phone: median(ACTIONS.map((a) => height(a.phone))) },
  medianWidth: { desktop: median(ACTIONS.map((a) => width(a.desktop))), phone: median(ACTIONS.map((a) => width(a.phone))) },
  under44: { desktop: count((a) => height(a.desktop) < 44), phone: count((a) => height(a.phone) < 44) },
  under24: { desktop: count((a) => height(a.desktop) < 24), phone: count((a) => height(a.phone) < 24) },
  taller: count((a) => height(a.phone) > height(a.desktop)),
  same: count((a) => height(a.phone) === height(a.desktop)),
  shorter: count((a) => height(a.phone) < height(a.desktop)),
  /** Top edge inside the first 800 px of the page on desktop, 844 px on a phone. */
  firstScreen: { desktop: count((a) => top(a.desktop) < 800), phone: count((a) => top(a.phone) < 844) },
  wide: count((a) => width(a.phone) >= 300),
} as const;

export interface Heading { slug: string; name: string; industry: string; checked: string; desktop: number; phone: number }

/** The notes that give one sampled heading at both widths. Records without both numbers are left out. */
export const HEADINGS: Heading[] = sites.flatMap((site) => {
  if (!("observed" in site)) return [];
  const match = site.observed.type.match(/sampled headings? measures? ([\d.]+)px at desktop width and ([\d.]+)px on the phone/);
  return match
    ? [{ slug: site.slug, name: site.name, industry: site.industry, checked: site.checked, desktop: Number(match[1]), phone: Number(match[2]) }]
    : [];
});

const quantile = (values: number[], at: number) => [...values].sort((a, b) => a - b)[Math.floor(at * (values.length - 1))];

const spread = (key: "desktop" | "phone") => {
  const values = HEADINGS.map((heading) => heading[key]);
  return { p10: quantile(values, 0.1), p25: quantile(values, 0.25), median: median(values), p75: quantile(values, 0.75), p90: quantile(values, 0.9) };
};

export const HEADING_SIZES = {
  sites: HEADINGS.length,
  checked: HEADINGS.map((heading) => heading.checked).sort().at(-1)!,
  desktop: spread("desktop"),
  phone: spread("phone"),
  same: HEADINGS.filter((h) => h.phone === h.desktop).length,
  smaller: HEADINGS.filter((h) => h.phone < h.desktop).length,
  larger: HEADINGS.filter((h) => h.phone > h.desktop).length,
} as const;

/** Industries with enough sites to compare, largest group first. */
export const HEADINGS_BY_INDUSTRY = [...new Set(HEADINGS.map((h) => h.industry))]
  .map((industry) => {
    const rows = HEADINGS.filter((h) => h.industry === industry);
    return { industry, sites: rows.length, desktop: median(rows.map((h) => h.desktop)), phone: median(rows.map((h) => h.phone)) };
  })
  .filter((row) => row.sites >= 15)
  .sort((a, b) => b.sites - a.sites || a.industry.localeCompare(b.industry));

/** How much of its desktop size a heading keeps on a phone, by how large it starts. */
export const HEADINGS_BY_SIZE = ([[0, 32], [32, 48], [48, 64], [64, 72], [72, Infinity]] as const).map(([from, to]) => {
  const rows = HEADINGS.filter((h) => h.desktop >= from && h.desktop < to);
  return { from, to, sites: rows.length, phone: median(rows.map((h) => h.phone)), kept: median(rows.map((h) => h.phone / h.desktop)) };
});
