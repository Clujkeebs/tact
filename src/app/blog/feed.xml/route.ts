import { BLOG_POSTS, postPath } from "@/content/blog";
import { absoluteUrl } from "@/lib/seo";

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** RSS 2.0 for the blog, newest first, so readers and aggregators pick up each post. */
export function GET() {
  const posts = [...BLOG_POSTS].sort((a, b) => (b.updated ?? b.date).localeCompare(a.updated ?? a.date));
  const items = posts
    .map((post) => {
      const url = absoluteUrl(postPath(post.slug));
      return `<item><title>${escape(post.title)}</title><link>${url}</link><guid isPermaLink="true">${url}</guid><pubDate>${new Date(`${post.date}T00:00:00Z`).toUTCString()}</pubDate><category>${escape(post.tag)}</category><description>${escape(post.description)}</description></item>`;
    })
    .join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>Tact blog</title><link>${absoluteUrl("/blog")}</link><atom:link href="${absoluteUrl("/blog/feed.xml")}" rel="self" type="application/rss+xml"/><description>How to make coding agents consistent: design calls, lessons, evidence and logos.</description><language>en</language>${items}</channel></rss>`;
  return new Response(xml, { headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
