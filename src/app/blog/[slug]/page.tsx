import { PLANS } from "@/lib/plans";
import { relatedPostsFor } from "@/lib/seo-loop/related";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleBody, PostCard } from "@/components/article";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { BLOG_POSTS, getPost, postPath } from "@/content/blog";
import { formatLongDate } from "@/lib/format";
import { getSeoPage, seoPath } from "@/content/seo-pages";
import {
  articleSchema,
  breadcrumbSchema,
  breadcrumbs,
  metadataFor,
  PAGE_SEO,
} from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return BLOG_POSTS.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = getPost((await params).slug);
  if (!post) return metadataFor(PAGE_SEO.blog, { title: "Post not found", noindex: true });
  return metadataFor(PAGE_SEO.blog, {
    title: post.title,
    description: post.description,
    path: postPath(post.slug),
    type: "article",
    publishedTime: post.date,
    modifiedTime: post.updated,
    keywords: [post.tag, "Tact", "MCP server for coding agents"],
  });
}


export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const post = getPost((await params).slug);
  if (!post) notFound();

  const crumbs = breadcrumbs([
    { name: "Blog", path: "/blog" },
    { name: post.title, path: postPath(post.slug) },
  ]);
  const related = relatedPostsFor(post);
  const tools = post.relatedPages
    .map(getSeoPage)
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));

  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <article>
          <header className="relative overflow-hidden border-b border-line/30">
            <div className="grid-bg absolute inset-0 opacity-20" aria-hidden="true" />
            <div className="container-page relative py-12 lg:py-16">
              <Breadcrumbs items={crumbs} />
              <div className="mt-8 max-w-3xl">
                <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                  <span className="rounded-full border border-accent/40 px-2.5 py-1 text-accent">{post.tag}</span>
                  <Link href="/about" rel="author" className="text-accent link-underline">By Tact</Link>
                  <time dateTime={post.date}>{formatLongDate(post.date)}</time>
                  {post.updated ? <span>Updated <time dateTime={post.updated}>{formatLongDate(post.updated)}</time></span> : null}
                  <span aria-hidden="true" className="text-line">
                    /
                  </span>
                  <span>{post.readingMinutes} min read</span>
                </div>
                <h1 className="mt-5 font-heading text-4xl tracking-tight sm:text-5xl">{post.title}</h1>
                <p className="mt-5 text-lg leading-relaxed text-muted">{post.excerpt}</p>
              </div>
            </div>
          </header>

          <div className="container-page grid gap-12 py-12 lg:grid-cols-[minmax(0,1fr)_260px]">
            <div className="min-w-0 max-w-3xl">
              <ArticleBody blocks={post.blocks} />

              <div className="mt-12 flex flex-col gap-4 rounded-panel border border-line/40 bg-surface/60 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-heading text-lg tracking-tight">Your AI stops making the same mistake twice.</p>
                  <p className="mt-1 text-sm text-muted">{PLANS.free.callsPerMonth} free calls a month. No card. Most apps need no key.</p>
                </div>
                <Link href="/go" className="btn-primary shrink-0">
                  Connect your agent
                </Link>
              </div>
            </div>

            <aside className="lg:sticky lg:top-24 lg:self-start">
              <div className="border-t border-line/30 pt-5">
                <p className="eyebrow">In this piece</p>
                <ul className="mt-3 space-y-2 text-sm text-muted">
                  {post.blocks
                    .filter((block): block is { type: "h2"; text: string } => block.type === "h2")
                    .slice(0, 6)
                    .map((block) => (
                      <li key={block.text}>{block.text}</li>
                    ))}
                </ul>
              </div>
              {tools.length > 0 ? (
                <div className="mt-8 border-t border-line/30 pt-5">
                  <p className="eyebrow">Tools mentioned</p>
                  <ul className="mt-3 space-y-2 text-sm">
                    {tools.map((tool) => (
                      <li key={tool.slug}>
                        <Link href={seoPath(tool.slug)} className="text-muted transition hover:text-ink">
                          {tool.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="mt-8 border-t border-line/30 pt-5">
                <p className="eyebrow">Docs</p>
                <Link href="/docs" className="mt-3 inline-block text-sm text-accent link-underline">
                  API reference
                </Link>
              </div>
            </aside>
          </div>
        </article>

        {related.length > 0 ? (
          <section className="border-t border-line/30 py-12">
            <div className="container-page">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <h2 className="font-heading text-2xl tracking-tight">Related reading</h2>
                <Link href="/blog" className="text-sm text-accent link-underline">
                  All posts
                </Link>
              </div>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {related.map((entry) => (
                  <PostCard key={entry.slug} post={entry} />
                ))}
              </div>
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter />
      <JsonLd
        data={articleSchema({
          title: post.title,
          description: post.description,
          path: postPath(post.slug),
          date: post.date,
          updated: post.updated,
        })}
      />
      <JsonLd
        data={breadcrumbSchema([
          { name: "Blog", path: "/blog" },
          { name: post.title, path: postPath(post.slug) },
        ])}
      />
    </>
  );
}
