import { beforeEach, describe, expect, it } from "vitest";
import robots from "../src/app/robots";
import sitemap from "../src/app/sitemap";
import { BLOG_POSTS, getPost, postLinks, postPath } from "../src/content/blog";
import { getSeoPage, SEO_PAGES, seoPath } from "../src/content/seo-pages";
import {
  absoluteUrl,
  breadcrumbSchema,
  metadataFor,
  PAGE_SEO,
  SITE_TITLE,
  SITEMAP_PAGE_KEYS,
} from "../src/lib/seo";

const STATIC_PAGES = Object.values(PAGE_SEO);

function allMetadata() {
  const staticEntries = STATIC_PAGES.map((page) => ({
    kind: "page" as const,
    path: page.path,
    ...metadataFor(page),
  }));
  const posts = BLOG_POSTS.map((post) => ({
    kind: "post" as const,
    path: postPath(post.slug),
    ...metadataFor(PAGE_SEO.blog, {
      title: post.title,
      description: post.description,
      path: postPath(post.slug),
      type: "article",
      publishedTime: post.date,
    }),
  }));
  const tools = SEO_PAGES.map((page) => ({
    kind: "tool" as const,
    path: seoPath(page.slug),
    ...metadataFor(PAGE_SEO.blog, {
      title: page.title,
      description: page.description,
      path: seoPath(page.slug),
    }),
  }));
  return [...staticEntries, ...posts, ...tools];
}

describe("search metadata", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = "https://tact.test";
  });

  it("has a unique title, description and canonical for every indexable page", () => {
    const entries = allMetadata().filter((entry) => {
      const robots = entry.robots as { index?: boolean } | undefined;
      return robots?.index !== false;
    });

    expect(entries.length).toBeGreaterThanOrEqual(11);

    const titles = entries.map((entry) => String(entry.title));
    const descriptions = entries.map((entry) => String(entry.description));
    const canonicals = entries.map((entry) => String(entry.alternates?.canonical));

    expect(new Set(titles).size).toBe(titles.length);
    expect(new Set(descriptions).size).toBe(descriptions.length);
    expect(new Set(canonicals).size).toBe(canonicals.length);
  });

  it("keeps titles and descriptions inside the useful search lengths", () => {
    for (const entry of allMetadata()) {
      const robots = entry.robots as { index?: boolean } | undefined;
      if (robots?.index === false) continue;
      const title = String(entry.title);
      const description = String(entry.description);
      expect(title.length, `${entry.path} title`).toBeGreaterThan(15);
      expect(title.length, `${entry.path} title`).toBeLessThanOrEqual(70);
      expect(description.length, `${entry.path} description`).toBeGreaterThan(60);
      expect(description.length, `${entry.path} description`).toBeLessThanOrEqual(200);
    }
  });

  it("builds absolute canonical and social URLs", () => {
    const entry = metadataFor(PAGE_SEO.pricing);
    expect(entry.alternates?.canonical).toBe("/pricing");
    expect(entry.openGraph?.url).toBe("https://tact.test/pricing");
    expect(entry.openGraph?.images).toEqual([
      expect.objectContaining({ url: "/opengraph-image.png", width: 1200, height: 630 }),
    ]);
    expect(entry.twitter).toMatchObject({ card: "summary_large_image" });

    const home = metadataFor(PAGE_SEO.home);
    expect(home.openGraph?.title).toBe(SITE_TITLE);
    expect(String(home.openGraph?.title)).not.toContain("Tact — design judgement for AI agents · Tact");
  });

  it("keeps utility pages out of the index", () => {
    expect(metadataFor(PAGE_SEO.dashboard).robots).toEqual({ index: false, follow: false });
    expect(metadataFor(PAGE_SEO.login).robots).toEqual({ index: false, follow: false });
    expect(metadataFor(PAGE_SEO.status).robots).toEqual({ index: false, follow: false });
  });
});

describe("content graph", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = "https://tact.test";
  });

  it("has three substantial posts with unique slugs and titles", () => {
    expect(BLOG_POSTS).toHaveLength(3);
    expect(new Set(BLOG_POSTS.map((post) => post.slug)).size).toBe(BLOG_POSTS.length);
    expect(new Set(BLOG_POSTS.map((post) => post.title)).size).toBe(BLOG_POSTS.length);

    for (const post of BLOG_POSTS) {
      expect(post.blocks.filter((block) => block.type === "h2").length).toBeGreaterThanOrEqual(4);
      expect(post.blocks.filter((block) => block.type === "p").length).toBeGreaterThanOrEqual(6);
      expect(post.readingMinutes).toBeGreaterThan(2);
      expect(Number.isNaN(Date.parse(`${post.date}T00:00:00Z`))).toBe(false);
    }
  });

  it("has five SEO pages targeting distinct tools and paths", () => {
    expect(SEO_PAGES).toHaveLength(5);
    expect(new Set(SEO_PAGES.map((page) => page.slug)).size).toBe(SEO_PAGES.length);
    expect(new Set(SEO_PAGES.map((page) => page.tool)).size).toBe(SEO_PAGES.length);
    for (const page of SEO_PAGES) {
      expect(page.sections.length).toBeGreaterThanOrEqual(3);
      expect(page.faqs.length).toBeGreaterThanOrEqual(4);
      expect(page.description.length).toBeLessThanOrEqual(200);
    }
  });

  it("resolves every related post and related page", () => {
    for (const post of BLOG_POSTS) {
      for (const slug of post.relatedPosts) expect(getPost(slug), `${post.slug} → ${slug}`).toBeDefined();
      for (const slug of post.relatedPages) expect(getSeoPage(slug), `${post.slug} → ${slug}`).toBeDefined();
      expect(post.relatedPosts).not.toContain(post.slug);
    }
    for (const page of SEO_PAGES) {
      for (const slug of page.relatedPosts) expect(getPost(slug), `${page.slug} → ${slug}`).toBeDefined();
      for (const slug of page.relatedPages) expect(getSeoPage(slug), `${page.slug} → ${slug}`).toBeDefined();
      expect(page.relatedPages).not.toContain(page.slug);
    }
  });

  it("only links to routes that exist", () => {
    const allowedStatic = new Set(["/", "/docs", "/pricing", "/login", "/privacy", "/blog", "/#tools"]);
    for (const post of BLOG_POSTS) {
      for (const href of postLinks(post)) {
        const path = href.split("#")[0];
        if (allowedStatic.has(href) || allowedStatic.has(path)) continue;
        if (path.startsWith("/blog/")) {
          expect(getPost(path.slice("/blog/".length)), `${post.slug} → ${href}`).toBeDefined();
          continue;
        }
        const seo = SEO_PAGES.find((page) => seoPath(page.slug) === path);
        expect(seo, `${post.slug} → ${href}`).toBeDefined();
      }
    }
  });

  it("gives every SEO page at least one body-level link to another tool or post", () => {
    for (const page of SEO_PAGES) {
      const links = page.sections.flatMap((section) => section.links ?? []);
      expect(page.relatedPosts.length + page.relatedPages.length, page.slug).toBeGreaterThan(0);
      for (const link of links) {
        const exists =
          link.href.startsWith("/blog/")
            ? Boolean(getPost(link.href.slice("/blog/".length)))
            : Boolean(SEO_PAGES.find((entry) => seoPath(entry.slug) === link.href));
        expect(exists, `${page.slug} → ${link.href}`).toBe(true);
      }
    }
  });
});

describe("structured data", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = "https://tact.test";
  });

  it("builds an ordered BreadcrumbList with absolute item URLs", () => {
    const schema = breadcrumbSchema([
      { name: "Blog", path: "/blog" },
      { name: "A post", path: "/blog/a-post" },
    ]);
    expect(schema["@type"]).toBe("BreadcrumbList");
    expect(schema.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: "https://tact.test/" },
      { "@type": "ListItem", position: 2, name: "Blog", item: "https://tact.test/blog" },
      { "@type": "ListItem", position: 3, name: "A post", item: "https://tact.test/blog/a-post" },
    ]);
  });

  it("normalises absolute URLs", () => {
    expect(absoluteUrl("/")).toBe("https://tact.test/");
    expect(absoluteUrl("/pricing")).toBe("https://tact.test/pricing");
    expect(absoluteUrl("pricing")).toBe("https://tact.test/pricing");
  });

  it("falls back to the platform-provided origin", () => {
    const explicit = process.env.NEXT_PUBLIC_APP_URL;
    const appOrigin = process.env.APP_ORIGIN;
    delete process.env.NEXT_PUBLIC_APP_URL;
    process.env.APP_ORIGIN = "https://tact.preview.example";
    try {
      expect(absoluteUrl("/pricing")).toBe("https://tact.preview.example/pricing");
    } finally {
      if (explicit === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
      else process.env.NEXT_PUBLIC_APP_URL = explicit;
      if (appOrigin === undefined) delete process.env.APP_ORIGIN;
      else process.env.APP_ORIGIN = appOrigin;
    }
  });
});

describe("crawl surface", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = "https://tact.test";
  });

  it("lists every public page, tool page and post in the sitemap exactly once", () => {
    const entries = sitemap();
    const urls = entries.map((entry) => entry.url);
    expect(new Set(urls).size).toBe(urls.length);

    for (const key of SITEMAP_PAGE_KEYS) {
      expect(urls).toContain(`https://tact.test${PAGE_SEO[key].path === "/" ? "/" : PAGE_SEO[key].path}`);
    }
    for (const page of SEO_PAGES) expect(urls).toContain(`https://tact.test${seoPath(page.slug)}`);
    for (const post of BLOG_POSTS) expect(urls).toContain(`https://tact.test${postPath(post.slug)}`);

    // Match the path, not the whole URL: /templates/dashboard--… is public.
    const paths = urls.map((url) => new URL(url).pathname);
    expect(paths.some((path) => path.startsWith("/dashboard"))).toBe(false);
    expect(paths.some((path) => path.startsWith("/login"))).toBe(false);
    expect(paths.some((path) => path.startsWith("/status"))).toBe(false);
  });

  it("points robots at the sitemap and blocks private routes", () => {
    const config = robots();
    expect(config.sitemap).toBe("https://tact.test/sitemap.xml");
    expect(config.rules).toEqual([
      expect.objectContaining({ allow: "/", disallow: ["/dashboard", "/admin", "/studio", "/api/", "/login"] }),
    ]);
  });
});
