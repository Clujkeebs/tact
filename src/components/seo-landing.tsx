import Link from "next/link";
import { getPost } from "@/content/blog";
import type { SeoPage } from "@/content/seo-pages";
import { getSeoPage, seoPath } from "@/content/seo-pages";
import { breadcrumbSchema, breadcrumbs, faqSchema } from "@/lib/seo";
import { Breadcrumbs } from "./breadcrumbs";
import { isDemoTool } from "@/lib/demo-tools";
import { PLANS } from "@/lib/plans";
import { LiveDemo } from "./live-demo";
import { JsonLd } from "./json-ld";
import { PostCard } from "./article";
import { SiteFooter } from "./site-footer";
import { SiteNav } from "./site-nav";

/** Shared layout for the free-tool landing pages. */
export function SeoLanding({ page }: { page: SeoPage }) {
  const crumbs = breadcrumbs([{ name: page.label, path: seoPath(page.slug) }]);
  const posts = page.relatedPosts.map(getPost).filter((post): post is NonNullable<typeof post> => Boolean(post));
  const siblings = page.relatedPages
    .map(getSeoPage)
    .filter((sibling): sibling is SeoPage => Boolean(sibling));

  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <section className="relative overflow-hidden border-b border-line/30">
          <div className="grid-bg absolute inset-0 opacity-25" aria-hidden="true" />
          <div className="container-page relative py-12 lg:py-16">
            <Breadcrumbs items={crumbs} />
            <div className="mt-8 grid gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
              <div>
                <p className="eyebrow">{page.eyebrow.replaceAll(" · ", ": ")}</p>
                <h1 className="mt-3 max-w-3xl text-balance font-heading text-4xl tracking-tight sm:text-5xl">
                  {page.h1}
                </h1>
                <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted">{page.intro}</p>
                <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                  <Link href="/login?next=/dashboard" className="btn-primary">
                    Get a free key
                  </Link>
                  <Link href={`/docs#${page.tool}`} className="btn-ghost">
                    Read the {page.tool} docs
                  </Link>
                </div>
                <p className="mt-4 text-sm text-muted">
                  {PLANS.free.callsPerMonth} free calls a month. No card. MCP and REST.
                </p>
              </div>

              <div className="card overflow-hidden">
                <div className="flex items-center justify-between border-b border-line/40 px-4 py-2.5">
                  <span className="text-[13px] font-medium text-muted">Endpoint</span>
                  <span className="rounded-full border border-line/50 px-2 py-0.5 font-mono text-[11px] text-accent">
                    POST
                  </span>
                </div>
                <div className="p-4">
                  <p className="break-all font-mono text-sm text-ink">/api/v1/{page.tool}</p>
                  <dl className="mt-4 space-y-3 text-xs">
                    <div className="flex items-baseline justify-between gap-3 border-t border-line/25 pt-3">
                      <dt className="text-muted">MCP tool</dt>
                      <dd className="font-mono text-ink">{page.tool}</dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-3 border-t border-line/25 pt-3">
                      <dt className="text-muted">Auth</dt>
                      <dd className="font-mono text-ink">Bearer tct_live_…</dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-3 border-t border-line/25 pt-3">
                      <dt className="text-muted">Cache</dt>
                      <dd className="font-mono text-ink">free on repeat</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          </div>
        </section>

        {isDemoTool(page.tool) ? (
          <section id="try" className="scroll-mt-24 border-b border-line/30 py-14" aria-labelledby="try-heading">
            <div className="container-page">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="eyebrow">Try it</p>
                  <h2 id="try-heading" className="mt-2 font-heading text-2xl tracking-tight">
                    Run the {page.label.toLowerCase()} now. No key, no sign-up.
                  </h2>
                </div>
                <p className="text-xs text-muted">Free. Rate limited per IP address.</p>
              </div>
              <LiveDemo only={page.tool} />
            </div>
          </section>
        ) : null}

        <section className="border-b border-line/30 py-14">
          <div className="container-page grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
            <div>
              <h2 className="font-heading text-2xl tracking-tight">{page.output.title}</h2>
              <ul className="mt-5 space-y-3 text-sm leading-relaxed text-muted">
                {page.output.bullets.map((bullet) => (
                  <li key={bullet} className="flex gap-3">
                    <span className="mt-[3px] text-accent" aria-hidden="true">
                      ✓
                    </span>
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>
            <figure className="overflow-hidden rounded-card border border-line/40">
              <figcaption className="border-b border-line/40 bg-surface/60 px-4 py-2.5 text-[13px] font-medium text-muted">
                {page.example.title.replaceAll(" · ", ", ")}
              </figcaption>
              <pre tabIndex={0} className="max-h-[430px] overflow-auto bg-background/80 p-4 font-mono text-[11.5px] leading-relaxed text-ink/85">
                <code>{page.example.code}</code>
              </pre>
            </figure>
          </div>
        </section>

        <section className="py-14">
          <div className="container-page grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="lg:sticky lg:top-24 lg:self-start">
              <p className="eyebrow">How it works</p>
              <h2 className="mt-3 font-heading text-3xl tracking-tight">
                The thinking behind the tokens.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-muted">
                One capability, explained without the marketing. Every claim here is something the tool actually
                returns.
              </p>
            </div>
            <div className="space-y-10">
              {page.sections.map((section) => (
                <section key={section.heading} className="border-t border-line/30 pt-8 first:border-0 first:pt-0">
                  <h3 className="font-heading text-xl tracking-tight text-ink">{section.heading}</h3>
                  {section.paragraphs.map((paragraph) => (
                    <p key={paragraph} className="mt-3 text-sm leading-relaxed text-muted">
                      {paragraph}
                    </p>
                  ))}
                  {section.bullets ? (
                    <ul className="mt-4 space-y-2 text-sm leading-relaxed text-muted">
                      {section.bullets.map((bullet) => (
                        <li key={bullet} className="flex gap-3">
                          <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {section.links ? (
                    <p className="mt-2 flex flex-wrap gap-x-4 text-sm">
                      {section.links.map((entry) => (
                        <Link key={entry.href} href={entry.href} className="inline-flex min-h-10 items-center text-accent link-underline">
                          {entry.text}
                        </Link>
                      ))}
                    </p>
                  ) : null}
                </section>
              ))}
            </div>
          </div>
        </section>

        {posts.length > 0 ? (
          <section className="border-t border-line/30 py-14">
            <div className="container-page">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="eyebrow">Related reading</p>
                  <h2 className="mt-2 font-heading text-2xl tracking-tight">
                    Go deeper before you ship.
                  </h2>
                </div>
                <Link href="/blog" className="inline-flex min-h-10 items-center text-sm text-accent link-underline">
                  All posts
                </Link>
              </div>
              <div className={`mt-6 grid gap-4 ${posts.length > 1 ? "sm:grid-cols-2" : "max-w-2xl"}`}>
                {posts.map((post) => (
                  <PostCard key={post.slug} post={post} />
                ))}
              </div>
            </div>
          </section>
        ) : null}

        <section className="border-t border-line/30 py-14">
          <div className="container-page grid gap-10 lg:grid-cols-[0.7fr_1.3fr]">
            <div>
              <p className="eyebrow">Questions</p>
              <h2 className="mt-2 font-heading text-2xl tracking-tight">The short answers.</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Need the exact schema?{" "}
                <Link href={`/docs#${page.tool}`} className="text-ink link-underline">
                  The docs are generated from it.
                </Link>
              </p>
            </div>
            <div className="divide-y divide-line/30 border-y border-line/30">
              {page.faqs.map((faq) => (
                <details key={faq.q} className="group py-4">
                  <summary className="-my-2 flex min-h-10 cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-ink">
                    {faq.q}
                    <span className="font-mono text-muted transition group-open:rotate-45" aria-hidden="true">
                      +
                    </span>
                  </summary>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{faq.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {siblings.length > 0 ? (
          <section className="border-t border-line/30 py-14">
            <div className="container-page">
              <p className="eyebrow">Other tools</p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {siblings.map((sibling) => (
                  <Link
                    key={sibling.slug}
                    href={seoPath(sibling.slug)}
                    className="card group flex flex-col p-5 transition hover:border-line/70"
                  >
                    <p className="meta">{sibling.eyebrow.replaceAll(" · ", ": ")}</p>
                    <h3 className="mt-2 font-heading text-lg tracking-tight group-hover:text-accent">
                      {sibling.h1}
                    </h3>
                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">{sibling.intro}</p>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        <section className="relative overflow-hidden border-t border-line/30 bg-surface/40">
          <div className="grid-bg absolute inset-0 opacity-20" aria-hidden="true" />
          <div className="container-page relative py-14 text-center">
            <h2 className="mx-auto max-w-2xl font-heading text-3xl tracking-tight">
              Give your agent this decision in one call.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-muted">
              {PLANS.free.callsPerMonth} free calls a month on every tool. No card, no sales call.
            </p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/login?next=/dashboard" className="btn-primary">
                Get an API key
              </Link>
              <Link href="/pricing" className="btn-ghost">
                See pricing
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: page.label, path: seoPath(page.slug) }])} />
      <JsonLd data={faqSchema(page.faqs)} />
    </>
  );
}
