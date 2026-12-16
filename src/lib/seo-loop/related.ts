/**
 * Related reading that maintains itself.
 *
 * A post lists the posts its author chose first; the rest of its slots are
 * filled with the posts that share the most topic words (title, description,
 * tag, headings). A new post therefore gets links from the older posts it is
 * about without anyone editing them, and no post is left without inbound links.
 */
import { BLOG_POSTS, type BlogPost } from "@/content/blog";

const STOP = new Set(
  "a an and are as at be but by can do for from has have how if in into is it its no not of on or so that the their them then there this to up was what when which who why will with you your agent agents".split(" "),
);

function topicWords(post: BlogPost): Set<string> {
  const text = [post.title, post.description, post.tag, ...post.blocks.flatMap((b) => (b.type === "h2" || b.type === "h3" ? [b.text] : []))].join(" ");
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP.has(w)),
  );
}

/** Shared topic words, with a bonus for the same tag. */
export function topicScore(a: BlogPost, b: BlogPost): number {
  const wa = topicWords(a);
  let shared = 0;
  for (const w of topicWords(b)) if (wa.has(w)) shared += 1;
  return shared + (a.tag === b.tag ? 2 : 0);
}

export function relatedPostsFor(post: BlogPost, limit = 3, posts: BlogPost[] = BLOG_POSTS): BlogPost[] {
  const bySlug = new Map(posts.map((p) => [p.slug, p]));
  const chosen = post.relatedPosts.map((slug) => bySlug.get(slug)).filter((p): p is BlogPost => Boolean(p) && p!.slug !== post.slug);
  const seen = new Set([post.slug, ...chosen.map((p) => p.slug)]);
  const ranked = posts
    .filter((p) => !seen.has(p.slug))
    .map((p) => ({ p, score: topicScore(post, p) }))
    .sort((x, y) => y.score - x.score || y.p.date.localeCompare(x.p.date) || x.p.slug.localeCompare(y.p.slug));
  return [...chosen, ...ranked.map((r) => r.p)].slice(0, limit);
}
