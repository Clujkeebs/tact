import { ANSWERS } from "@/content/answers";
import { BLOG_POSTS, postPath } from "@/content/blog";
import { COMPARISONS } from "@/content/comparisons";
import { guidePath } from "@/content/guides";
import { SEO_PAGES, seoPath } from "@/content/seo-pages";
import { CHANGELOG } from "@/data/changelog";
import { BENCHMARK } from "./benchmark";
import { sites } from "./design-references";
import { referenceIndexable, referenceUpdated } from "./reference-index";
import { absoluteUrl, PAGE_SEO, SITEMAP_PAGE_KEYS, type PageSeo } from "./seo";

/**
 * One index at /sitemap.xml and one file per kind of page, so Search Console
 * reports how each kind is indexed. The files sit at the root because a sitemap
 * found by a crawler only covers URLs at or below its own folder.
 *
 * `lastModified` is the day the content changed, read from the content itself.
 * It never comes from the clock or the deploy: Google uses lastmod only while
 * it stays accurate. Priority and changefreq are left out because Google
 * ignores both.
 */
export const SITEMAP_KINDS = ["pages", "guides", "blog", "references"] as const;
export type SitemapKind = (typeof SITEMAP_KINDS)[number];

export interface SitemapUrl {
  kind: SitemapKind;
  path: string;
  url: string;
  /** ISO day. */
  lastModified: string;
}

const newest = (days: string[]) => [...days].sort().at(-1)!;
const changed = (entry: { date: string; updated?: string }) => entry.updated ?? entry.date;

/** Hubs and data pages change when what they list changes, so their date is read from that. */
function derived(path: string): string | undefined {
  switch (path) {
    case "/changelog":
      return CHANGELOG[0].date;
    case "/blog":
      return newest(BLOG_POSTS.map(changed));
    case "/answers":
      return newest(ANSWERS.map(changed));
    case "/compare":
      return newest(COMPARISONS.map(changed));
    case "/benchmark":
      return BENCHMARK.date;
    case "/references":
      return newest(sites.map((site) => site.checked));
    default:
      return undefined;
  }
}

/** The content date of a registered page: the newer of its own edit and what it lists. */
export function pageUpdated(page: PageSeo): string {
  const day = newest([page.updated, derived(page.path)].filter((value): value is string => Boolean(value)));
  if (!day) throw new Error(`${page.path} is in the sitemap and has no content date. Set \`updated\` in PAGE_SEO.`);
  return day;
}

export default function sitemap(): SitemapUrl[] {
  const entry = (kind: SitemapKind, path: string, lastModified: string): SitemapUrl => ({ kind, path, url: absoluteUrl(path), lastModified });
  return [
    ...SITEMAP_PAGE_KEYS.map((key) => {
      const page: PageSeo = PAGE_SEO[key];
      return entry(page.path.startsWith("/references") ? "references" : "pages", page.path, pageUpdated(page));
    }),
    ...SEO_PAGES.map((page) => entry("guides", seoPath(page.slug), page.updated)),
    ...[...ANSWERS, ...COMPARISONS].map((page) => entry("guides", guidePath(page), changed(page))),
    ...BLOG_POSTS.map((post) => entry("blog", postPath(post.slug), changed(post))),
    ...sites.filter((site) => referenceIndexable(site)).map((site) => entry("references", `/references/${site.slug}`, referenceUpdated(site))),
  ];
}

/** What each page says, for telling search engines about an edit made on the day the page was last sent. */
export function pageContents(): Map<string, unknown> {
  return new Map<string, unknown>([
    ...SITEMAP_PAGE_KEYS.map((key): [string, unknown] => [PAGE_SEO[key].path, [PAGE_SEO[key].title, PAGE_SEO[key].description]]),
    ...SEO_PAGES.map((page): [string, unknown] => [seoPath(page.slug), page]),
    ...[...ANSWERS, ...COMPARISONS].map((page): [string, unknown] => [guidePath(page), page]),
    ...BLOG_POSTS.map((post): [string, unknown] => [postPath(post.slug), post]),
    ...sites.map((site): [string, unknown] => [`/references/${site.slug}`, site]),
  ]);
}

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n';
const NS = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';

export const sitemapPath = (kind: SitemapKind) => `/sitemap-${kind}.xml`;

export function sitemapXml(kind: SitemapKind): string {
  const rows = sitemap()
    .filter((entry) => entry.kind === kind)
    .map((entry) => `  <url><loc>${escape(entry.url)}</loc><lastmod>${entry.lastModified}</lastmod></url>`);
  return `${HEAD}<urlset ${NS}>\n${rows.join("\n")}\n</urlset>\n`;
}

/** Lists only the files that hold at least one URL: an empty urlset is not valid. */
export function sitemapIndexXml(): string {
  const all = sitemap();
  const rows = SITEMAP_KINDS.flatMap((kind) => {
    const days = all.filter((entry) => entry.kind === kind).map((entry) => entry.lastModified);
    return days.length ? [`  <sitemap><loc>${escape(absoluteUrl(sitemapPath(kind)))}</loc><lastmod>${newest(days)}</lastmod></sitemap>`] : [];
  });
  return `${HEAD}<sitemapindex ${NS}>\n${rows.join("\n")}\n</sitemapindex>\n`;
}

export function xmlResponse(xml: string): Response {
  return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
