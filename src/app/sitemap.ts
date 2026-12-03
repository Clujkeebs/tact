import type { MetadataRoute } from "next";
import { BLOG_POSTS, postPath } from "@/content/blog";
import { SEO_PAGES, seoPath } from "@/content/seo-pages";
import { absoluteUrl, PAGE_SEO, SITE_UPDATED, SITEMAP_PAGE_KEYS } from "@/lib/seo";

const UPDATED = new Date(`${SITE_UPDATED}T00:00:00Z`);

const PRIORITY: Record<string, number> = {
  "/": 1,
  "/pricing": 0.9,
  "/docs": 0.9,
  "/blog": 0.8,
  "/privacy": 0.3,
};

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = SITEMAP_PAGE_KEYS.map((key) => PAGE_SEO[key]).map((page) => ({
    url: absoluteUrl(page.path),
    lastModified: UPDATED,
    changeFrequency: "monthly" as const,
    priority: PRIORITY[page.path] ?? 0.6,
  }));

  const tools = SEO_PAGES.map((page) => ({
    url: absoluteUrl(seoPath(page.slug)),
    lastModified: UPDATED,
    changeFrequency: "monthly" as const,
    priority: 0.8,
  }));

  const posts = BLOG_POSTS.map((post) => ({
    url: absoluteUrl(postPath(post.slug)),
    lastModified: new Date(`${post.updated ?? post.date}T00:00:00Z`),
    changeFrequency: "yearly" as const,
    priority: 0.7,
  }));

  return [...pages, ...tools, ...posts];
}
