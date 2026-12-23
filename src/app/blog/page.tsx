import type { Metadata } from "next";
import Link from "next/link";
import { PostCard } from "@/components/article";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { EmptyState } from "@/components/empty-state";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { BLOG_POSTS } from "@/content/blog";
import { SEO_PAGES, seoPath } from "@/content/seo-pages";
import { absoluteUrl, breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";

const base = metadataFor(PAGE_SEO.blog);
export const metadata: Metadata = {
  ...base,
  alternates: { ...base.alternates, types: { "application/rss+xml": [{ url: "/blog/feed.xml", title: "Tact blog" }] } },
};

const crumbs = breadcrumbs([{ name: "Blog", path: "/blog" }]);

export default function BlogIndexPage() {
  const byDate = [...BLOG_POSTS].sort((a, b) => b.date.localeCompare(a.date) || BLOG_POSTS.indexOf(a) - BLOG_POSTS.indexOf(b));
  const [latest, ...rest] = byDate;

  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <section className="relative overflow-hidden border-b border-line/30">
          <div className="grid-bg absolute inset-0 opacity-20" aria-hidden="true" />
          <div className="container-page relative py-12 lg:py-16">
            <Breadcrumbs items={crumbs} />
            <div className="mt-8 max-w-3xl">
              <p className="eyebrow">Writing</p>
              <h1 className="mt-3 font-heading text-4xl tracking-tight sm:text-5xl">
                How to get better work from your coding agent.
              </h1>
              <p className="mt-4 text-lg leading-relaxed text-muted">
                Try a rough prompt, test the result and see how to make a site easier to find. Each guide starts with a real task.
              </p>
              <div className="mt-5 flex flex-wrap gap-5 text-sm text-accent">
                <a className="link-underline" href="/prompts">Try the optimizer</a>
                <Link className="link-underline" href="/changelog">See what changed</Link>
                <a className="link-underline" href="/blog/feed.xml">RSS feed</a>
              </div>
            </div>
          </div>
        </section>

        {latest ? (
          <section className="border-b border-line/30 py-10">
            <div className="container-page">
              <p className="eyebrow">Latest</p>
              <div className="mt-4">
                <PostCard post={latest} featured level={2} />
              </div>
            </div>
          </section>
        ) : null}

        <section className="py-12">
          <div className="container-page">
            <div className="flex items-end justify-between gap-4">
              <h2 className="font-heading text-2xl tracking-tight">All posts</h2>
              <span className="font-mono text-[10px] uppercase tracking-wide text-muted">
                {BLOG_POSTS.length} posts
              </span>
            </div>
            {BLOG_POSTS.length === 0 ? (
              <div className="mt-6">
                <EmptyState
                  title="No posts yet"
                  body="New notes land here as the tools change. In the meantime, every SEO page has a runnable example."
                  action={
                    <Link href="/docs" className="text-sm text-ink link-underline">
                      Read the API docs
                    </Link>
                  }
                />
              </div>
            ) : (
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {rest.map((post) => (
                  <PostCard key={post.slug} post={post} />
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="border-t border-line/30 py-12">
          <div className="container-page">
            <div className="max-w-2xl">
              <p className="eyebrow">The tools behind the posts</p>
              <h2 className="mt-2 font-heading text-2xl tracking-tight">
                Every example is a call you can run.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                These pages explain one capability in depth, with the response shape and the edge cases. Start there,
                then read the <Link href="/docs" className="text-ink link-underline">full API docs</Link>.
              </p>
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {SEO_PAGES.map((page) => (
                <Link
                  key={page.slug}
                  href={seoPath(page.slug)}
                  className="card group flex flex-col p-5 transition hover:border-line/70"
                >
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">{page.eyebrow}</p>
                  <h3 className="mt-2 font-heading text-lg tracking-tight group-hover:text-accent">
                    {page.label}
                  </h3>
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{page.intro}</p>
                </Link>
              ))}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "Blog", name: "Tact blog", url: absoluteUrl("/blog"),
        blogPost: byDate.map(post => ({
          "@type": "BlogPosting", headline: post.title, datePublished: post.date,
          url: absoluteUrl(`/blog/${post.slug}`), author: { "@type": "Organization", name: "Tact" },
        })),
      }} />
      <JsonLd data={breadcrumbSchema([{ name: "Blog", path: "/blog" }])} />
    </>
  );
}
