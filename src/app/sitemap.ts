import type { MetadataRoute } from "next";
import { CHANGELOG } from "@/data/changelog";
import { ANSWERS } from "@/content/answers";
import { BLOG_POSTS, postPath } from "@/content/blog";
import { COMPARISONS } from "@/content/comparisons";
import { guidePath } from "@/content/guides";
import { SEO_PAGES, seoPath } from "@/content/seo-pages";
import { absoluteUrl, PAGE_SEO, SITE_UPDATED, SITEMAP_PAGE_KEYS } from "@/lib/seo";
import { allLibraryEntries } from "@/lib/templates/library";

const UPDATED = new Date(`${SITE_UPDATED}T00:00:00Z`);

const PRIORITY: Record<string, number> = {
  "/": 1,
  "/pricing": 0.9,
  "/docs": 0.9,
  "/prompts": 0.8,
  "/changelog": 0.5,
  "/blog": 0.8,
  "/answers": 0.8,
  "/compare": 0.7,
  "/licenses": 0.3,
  "/terms": 0.3,
  "/privacy": 0.3,
};

export default function sitemap(): MetadataRoute.Sitemap {
  const newestArticle = BLOG_POSTS.map(post => post.updated ?? post.date).sort().at(-1);
  const modified: Record<string, string | undefined> = {
    "/changelog": CHANGELOG[0].date, "/blog": newestArticle, "/prompts": "2026-12-20",
    "/": "2026-12-20", "/privacy": "2026-12-20", "/go": "2026-12-20", "/redesign": "2026-12-20",
  };
  const pages = SITEMAP_PAGE_KEYS.map((key) => PAGE_SEO[key]).map((page) => ({
    url: absoluteUrl(page.path),
    lastModified: modified[page.path] ? new Date(`${modified[page.path]}T00:00:00Z`) : UPDATED,
    changeFrequency: "monthly" as const,
    priority: PRIORITY[page.path] ?? 0.6,
  }));

  const tools = SEO_PAGES.map((page) => ({
    url: absoluteUrl(seoPath(page.slug)),
    lastModified: UPDATED,
    changeFrequency: "monthly" as const,
    priority: 0.8,
  }));

  const templates = allLibraryEntries().map((entry) => ({
    url: absoluteUrl(`/templates/${entry.slug}`),
    lastModified: UPDATED,
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  const posts = BLOG_POSTS.map((post) => ({
    url: absoluteUrl(postPath(post.slug)),
    lastModified: new Date(`${post.updated ?? post.date}T00:00:00Z`),
    changeFrequency: "yearly" as const,
    priority: 0.7,
  }));

  const guides = [...ANSWERS, ...COMPARISONS].map((page) => ({
    url: absoluteUrl(guidePath(page)),
    lastModified: new Date(`${page.updated ?? page.date}T00:00:00Z`),
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));

  return [...pages, ...tools, ...guides, ...templates, ...posts];
}
