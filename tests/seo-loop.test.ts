import { describe, expect, it } from "vitest";
import { BLOG_POSTS, postLinks } from "../src/content/blog";
import { LocalStore } from "../src/lib/store";
import { changedUrls, INDEXNOW_KEY, submitChanged } from "../src/lib/seo-loop/indexnow";
import sitemap, { pageContents } from "../src/lib/sitemap";
import { relatedPostsFor } from "../src/lib/seo-loop/related";
import { GET as feed } from "../src/app/blog/feed.xml/route";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFileSync } from "node:fs";

describe("related reading", () => {
  it("keeps the author's picks first and fills every post to three", () => {
    for (const post of BLOG_POSTS) {
      const related = relatedPostsFor(post);
      expect(related).toHaveLength(3);
      expect(related.map((p) => p.slug)).not.toContain(post.slug);
      expect(related.slice(0, post.relatedPosts.length).map((p) => p.slug)).toEqual(post.relatedPosts.slice(0, 3));
    }
  });

  it("leaves no post without a link from another post", () => {
    const inbound = new Set<string>();
    for (const post of BLOG_POSTS) {
      for (const p of relatedPostsFor(post)) inbound.add(p.slug);
      for (const href of postLinks(post)) if (href.startsWith("/blog/")) inbound.add(href.slice(6).split("#")[0]);
    }
    for (const post of BLOG_POSTS) expect(inbound, post.slug).toContain(post.slug);
  });

  it("links a new post from the older posts on the same topic without editing them", () => {
    const fresh = { ...BLOG_POSTS[0], slug: "new-post", title: "Shared lessons and privacy for coding agents", tag: "Privacy", relatedPosts: [] };
    const others = BLOG_POSTS.map((p) => ({ ...p, relatedPosts: [] }));
    const privacy = others.find((p) => p.slug === "shared-lessons-without-leaking-code")!;
    expect(relatedPostsFor(privacy, 3, [...others, fresh]).map((p) => p.slug)).toContain("new-post");
  });
});

describe("IndexNow", () => {
  const entries = [
    { url: "https://www.tactmcp.com/blog/a", lastModified: "2026-12-16" },
    { url: "https://www.tactmcp.com/blog/b", lastModified: "2026-11-01" },
    { url: "https://elsewhere.example/x", lastModified: "2026-12-16" },
  ];

  it("sends only new or changed URLs on the site's own host", () => {
    expect(changedUrls(entries, { "https://www.tactmcp.com/blog/b": "2026-11-01" }, "www.tactmcp.com")).toEqual(["https://www.tactmcp.com/blog/a"]);
  });

  it("remembers what was accepted, retries what was not, and never runs for localhost", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "indexnow-")));
    const bodies: unknown[] = [];
    const ok = (async (_: unknown, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      return new Response(null, { status: 202 });
    }) as typeof fetch;
    const refused = (async () => new Response(null, { status: 422 })) as typeof fetch;

    expect(await submitChanged(store, entries, "https://www.tactmcp.com", refused)).toEqual({ submitted: 0, status: 422 });
    expect(await submitChanged(store, entries, "https://www.tactmcp.com", ok)).toEqual({ submitted: 2, status: 202 });
    expect(bodies[0]).toMatchObject({ host: "www.tactmcp.com", key: INDEXNOW_KEY, keyLocation: `https://www.tactmcp.com/${INDEXNOW_KEY}.txt` });
    expect(await submitChanged(store, entries, "https://www.tactmcp.com", ok)).toEqual({ submitted: 0 });
    expect(await submitChanged(store, entries, "http://localhost:3001", ok)).toEqual({ submitted: 0 });
    expect(bodies).toHaveLength(1);
  });

  it("announces a page edited twice in one day, and only that page", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "indexnow-")));
    const sent: string[][] = [];
    const ok = (async (_: unknown, init?: RequestInit) => {
      sent.push(JSON.parse(String(init?.body)).urlList);
      return new Response(null, { status: 200 });
    }) as typeof fetch;
    const origin = "https://www.tactmcp.com";
    const today = new Date("2027-01-01T07:00:00Z");
    const page = (path: string, lastModified: string, content: unknown) => ({ url: origin + path, lastModified, content });
    const old = page("/docs", "2026-12-20", "Docs");

    // What production holds now: days only, the home page already sent today.
    await submitChanged(store, [{ url: `${origin}/`, lastModified: "2027-01-01" }, { url: `${origin}/docs`, lastModified: "2026-12-20" }], origin, ok, today);
    await submitChanged(store, [page("/", "2027-01-01", "Tact MCP"), old], origin, ok, today);
    expect(sent[1]).toEqual([`${origin}/`]);
    expect(await submitChanged(store, [page("/", "2027-01-01", "Tact MCP"), old], origin, ok, today)).toEqual({ submitted: 0 });

    await submitChanged(store, [page("/", "2027-01-01", "Tact MCP, again"), old], origin, ok, today);
    await submitChanged(store, [page("/", "2027-01-01", "Tact MCP, again"), page("/docs", "2026-12-20", "Docs, new")], origin, ok, today);
    expect(sent.slice(2)).toEqual([[`${origin}/`], [`${origin}/docs`]]);
  });

  it("knows what every page in the sitemap says", () => {
    const contents = pageContents();
    for (const entry of sitemap()) expect(contents.get(entry.path), entry.path).toBeTruthy();
  });

  it("serves the key file IndexNow checks", () => {
    expect(readFileSync(join("public", `${INDEXNOW_KEY}.txt`), "utf8")).toBe(INDEXNOW_KEY);
  });
});

describe("blog feed", () => {
  it("lists every post as valid RSS, newest first", async () => {
    const response = feed();
    expect(response.headers.get("content-type")).toContain("application/rss+xml");
    const xml = await response.text();
    expect(xml.match(/<item>/g)).toHaveLength(BLOG_POSTS.length);
    expect(xml).not.toMatch(/&(?!amp;|lt;|gt;|quot;)/);
    const dates = [...xml.matchAll(/<pubDate>([^<]+)</g)].map((m) => Date.parse(m[1]));
    expect([...dates].sort((a, b) => b - a)).toEqual(dates);
  });
});
