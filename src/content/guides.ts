/**
 * Shared shape for the answer pages (/answers) and the comparison pages
 * (/compare).
 *
 * Both are answer-first: the page opens with a two-sentence answer that stands
 * on its own, then expands with sections, one short table and a FAQ. Content is
 * data rather than MDX so the metadata, sitemap and llms-full.txt tests can walk
 * every page in Node, and so the visible FAQ and its JSON-LD come from the same
 * array.
 *
 * Writing rules for this content: plain and specific, no statistics that are not
 * in the repository, no testimonials, no customer names, no ratings, and no
 * claims about named third-party products.
 */

export type GuideKind = "answer" | "compare";

export interface GuideSection {
  heading: string;
  paragraphs: string[];
  /** Rendered as a numbered list. */
  steps?: string[];
  /** Rendered as a bulleted list. */
  bullets?: string[];
  code?: { title: string; code: string };
}

export interface GuideTable {
  caption: string;
  columns: string[];
  rows: string[][];
}

export interface GuideLink {
  text: string;
  href: string;
}

export interface GuidePage {
  kind: GuideKind;
  slug: string;
  /** The question as a person would ask it. Also the h1. */
  question: string;
  /** Unique <title>, 70 characters or fewer. */
  title: string;
  /** Unique meta description, 200 characters or fewer. */
  description: string;
  tag: string;
  /** The direct answer: two sentences that make sense with nothing around them. */
  answer: string;
  sections: GuideSection[];
  table: GuideTable;
  /** How Tact helps. Stated once per page, after the general advice. */
  tact: string;
  faqs: { q: string; a: string }[];
  /** Slugs of other pages of the same kind. */
  related: string[];
  /** Internal links to docs, tools and posts. */
  links: GuideLink[];
  /** ISO date, used for Article schema and the sitemap. */
  date: string;
  updated?: string;
}

/**
 * Content writes the deployment origin as `{origin}` so setup commands show the
 * URL of the site they are read on. Call this before rendering.
 */
export const ORIGIN_TOKEN = "{origin}";

export function fillOrigin<T>(value: T, origin: string): T {
  const base = origin.replace(/\/$/, "");
  return JSON.parse(JSON.stringify(value).split(ORIGIN_TOKEN).join(base)) as T;
}

export function guideBasePath(kind: GuideKind): string {
  return kind === "answer" ? "/answers" : "/compare";
}

export function guidePath(page: Pick<GuidePage, "kind" | "slug">): string {
  return `${guideBasePath(page.kind)}/${page.slug}`;
}

/** Every string a reader sees on the page, for tests that scan the copy. */
export function guideText(page: GuidePage): string[] {
  return [
    page.question,
    page.title,
    page.description,
    page.answer,
    page.tact,
    page.table.caption,
    ...page.table.columns,
    ...page.table.rows.flat(),
    ...page.sections.flatMap((section) => [
      section.heading,
      ...section.paragraphs,
      ...(section.steps ?? []),
      ...(section.bullets ?? []),
      ...(section.code ? [section.code.title, section.code.code] : []),
    ]),
    ...page.faqs.flatMap((faq) => [faq.q, faq.a]),
    ...page.links.map((link) => link.text),
  ];
}
