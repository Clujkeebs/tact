import Link from "next/link";
import { getPost } from "@/content/blog";
import type { SeoPage } from "@/content/seo-pages";
import { getSeoPage, seoPath } from "@/content/seo-pages";
import { breadcrumbSchema, breadcrumbs, faqSchema } from "@/lib/seo";
import firstDraft from "@/data/demo-audit.generated.json";
import saved from "@/data/demo-tools.generated.json";
import { AuditRegrade } from "./audit-regrade";
import { Breadcrumbs } from "./breadcrumbs";
import { DEMO_AUDIT_GOAL, isBriefDemoTool, isDemoTool, type SavedDemos } from "@/lib/demo-tools";
import { demoDailyLimit } from "@/lib/env";
import { PLANS } from "@/lib/plans";
import { auditPage } from "@/lib/tools/audit-page";
import { LiveDemo } from "./live-demo";
import { JsonLd } from "./json-ld";
import { PostCard } from "./article";
import { SiteFooter } from "./site-footer";
import { SiteNav } from "./site-nav";

type Json = Record<string, unknown>;

/** The named fields of an object, in this order. A field the tool no longer returns is left out, never made up. */
const only = (value: unknown, ...keys: string[]): Json =>
  Object.fromEntries(keys.filter((key) => key in (value as Json)).map((key) => [key, (value as Json)[key]]));
const clip = (svg: unknown) => `${String(svg).slice(0, 24)}…</svg>`;

/**
 * The response sample on a tool's page: what the tool really returns for the
 * example in the demo above it, with fields and list items left out to fit.
 * Nothing in it is typed by hand, so a developer can code against it.
 * tests/demo-saved.test.ts checks every value against the tool.
 */
export async function responseSample(tool: SeoPage["tool"]): Promise<Json | null> {
  if (tool === "audit_page") {
    const audit = await auditPage({ html: firstDraft.before.html, goal: DEMO_AUDIT_GOAL });
    return {
      ...only(audit, "grade", "scores"),
      findings: audit.findings.slice(0, 2).map((finding) => only(finding, "id", "severity", "title", "evidence", "fix")),
      priorities: audit.priorities.slice(0, 2),
      quick_wins: audit.quick_wins.slice(0, 2),
      passed: audit.passed.slice(0, 3),
    };
  }
  if (!isBriefDemoTool(tool)) return null;
  const data = (saved as SavedDemos)[tool].data as Record<string, Json[]> & { brief: Record<string, Json[]>; copy: Json };
  switch (tool) {
    case "pick_fonts": {
      const pair = data.pairs[0];
      return {
        pairs: [
          {
            heading: only(pair.heading, "family", "category", "google_fonts_url"),
            body: only(pair.body, "family", "category"),
            scale: (pair.scale as Json[]).slice(0, 3),
            rationale: pair.rationale,
          },
        ],
      };
    }
    case "pick_colors": {
      const palette = data.palettes[0];
      return {
        palettes: [
          {
            ...only(palette, "name", "scheme"),
            roles: only(palette.roles, "background", "surface", "accent", "accentText", "text", "textMuted"),
            contrast: (palette.contrast as Json[]).slice(0, 2),
            wcag: palette.wcag,
          },
        ],
      };
    }
    case "make_creatives": {
      const creative = data.creatives.find((item) => item.format === "instagram_story") ?? data.creatives[0];
      return {
        copy: only(data.copy, "headline", "headline_variants", "alt_text"),
        creatives: [
          {
            ...only(creative, "format", "width", "height", "file_name", "safe_zone", "headline"),
            svg: clip(creative.svg),
            checks: (creative.checks as Json[]).slice(0, 3),
          },
        ],
      };
    }
    case "design_logo":
      return {
        starters: data.starters.slice(0, 1).map((starter) => ({ ...only(starter, "id", "title"), mark_svg: clip(starter.mark_svg) })),
        brief: {
          directions: data.brief.directions.slice(0, 1),
          avoid: data.brief.avoid.slice(0, 1),
          construction: data.brief.construction,
          gates: data.brief.gates.slice(0, 2),
        },
        ...only(data, "review", "kit"),
      };
  }
}

/** A page's intro in two: enough whole sentences to say what the tool does over the demo, the rest beside what the call returns. */
function splitIntro(intro: string): [string, string] {
  for (const match of intro.matchAll(/[.!?]\s+(?=[A-Z])/g)) {
    if (match.index >= 60) return [intro.slice(0, match.index + 1), intro.slice(match.index + 1).trim()];
  }
  return [intro, ""];
}

/** Shared layout for the free-tool landing pages: the tool first, then what it returns and how it works. */
export async function SeoLanding({ page }: { page: SeoPage }) {
  const sample = await responseSample(page.tool);
  const [lead, rest] = splitIntro(page.intro);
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
          <div className="container-page relative py-6 lg:py-8">
            <Breadcrumbs items={crumbs} />
            <div className="mt-6 max-w-3xl">
              <h1 className="text-balance font-heading text-4xl tracking-tight sm:text-5xl">{page.h1}</h1>
              <p className="mt-4 max-w-[56ch] text-lg leading-relaxed text-muted">{lead}</p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <a href="#try" className="btn-primary">
                  Try it now
                </a>
                <Link href="/login?next=/dashboard" className="btn-ghost">
                  Get a free key
                </Link>
              </div>
            </div>
          </div>
        </section>

        {isDemoTool(page.tool) ? (
          <section id="try" className="scroll-mt-24 border-b border-line/30 py-8" aria-labelledby="try-heading">
            <div className="container-page">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                <h2 id="try-heading" className="font-heading text-2xl tracking-tight">
                  Run the {page.label.toLowerCase()} now. No key, no sign-up.
                </h2>
                <p className="text-xs text-muted">Free, up to {demoDailyLimit()} demo calls a day. Fixed rules, no AI model.</p>
              </div>
              {/* Every demo opens on a saved result, so nothing is sent before a visitor asks. */}
              {isBriefDemoTool(page.tool) ? (
                <LiveDemo only={page.tool} saved={(saved as SavedDemos)[page.tool]} />
              ) : (
                <AuditRegrade level={3} />
              )}
            </div>
          </section>
        ) : null}

        <section className="border-b border-line/30 py-14">
          <div className="container-page grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
            <div>
              <h2 className="font-heading text-2xl tracking-tight">{page.output.title}</h2>
              {rest ? <p className="mt-3 max-w-[56ch] text-sm leading-relaxed text-muted">{rest}</p> : null}
              <ul className="mt-5 space-y-3 text-sm leading-relaxed text-muted">
                {page.output.bullets.map((bullet) => (
                  <li key={bullet} className="flex gap-3">
                    <span className="mt-[3px] text-accent" aria-hidden="true">
                      ✓
                    </span>
                    <span className="max-w-[54ch]">{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="min-w-0 space-y-4">
              <figure className="overflow-hidden rounded-card border border-line/40">
                <figcaption className="border-b border-line/40 bg-surface/60 px-4 py-2.5 text-[13px] font-medium text-muted">
                  {sample ? `POST /api/v1/${page.tool}, trimmed response` : page.example.title.replaceAll(" · ", ", ")}
                </figcaption>
                <pre tabIndex={0} className="max-h-[430px] overflow-auto bg-background/80 p-4 font-mono text-[11.5px] leading-relaxed text-ink/85">
                  <code>{sample ? JSON.stringify(sample, null, 2) : page.example.code}</code>
                </pre>
              </figure>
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
                  <p className="mt-4 text-sm leading-relaxed text-muted">
                    {PLANS.free.callsPerMonth} free calls a month. No card. MCP and REST.
                  </p>
                  <Link href={`/docs#${page.tool}`} className="mt-1 inline-flex min-h-10 items-center text-sm text-accent link-underline">
                    Read the {page.tool} docs
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="py-14">
          <div className="container-page grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="lg:sticky lg:top-24 lg:self-start">
              <h2 className="font-heading text-3xl tracking-tight">How it works</h2>
              <p className="mt-4 max-w-[52ch] text-sm leading-relaxed text-muted">
                What the tool decides, what it leaves to your agent and where its limits are.
              </p>
            </div>
            <div className="space-y-10">
              {page.sections.map((section) => (
                <section key={section.heading} className="border-t border-line/30 pt-8 first:border-0 first:pt-0">
                  <h3 className="font-heading text-xl tracking-tight text-ink">{section.heading}</h3>
                  {section.paragraphs.map((paragraph) => (
                    <p key={paragraph} className="mt-3 max-w-[52ch] text-sm leading-relaxed text-muted">
                      {paragraph}
                    </p>
                  ))}
                  {section.bullets ? (
                    <ul className="mt-4 space-y-2 text-sm leading-relaxed text-muted">
                      {section.bullets.map((bullet) => (
                        <li key={bullet} className="flex gap-3">
                          <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                          <span className="max-w-[54ch]">{bullet}</span>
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
                <h2 className="font-heading text-2xl tracking-tight">Related reading</h2>
                <Link href="/blog" className="inline-flex min-h-10 items-center text-sm text-accent link-underline">
                  All posts
                </Link>
              </div>
              {/* PostCard is shared with the blog. Here its text is capped and its title link is a full 40px target. */}
              <div className={`mt-6 grid gap-4 [&_article_p]:max-w-[52ch] [&_h3_a]:inline-flex [&_h3_a]:min-h-10 [&_h3_a]:items-center ${posts.length > 1 ? "sm:grid-cols-2" : "max-w-2xl"}`}>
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
              <h2 className="font-heading text-2xl tracking-tight">Questions</h2>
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
                  <p className="mt-2 max-w-[52ch] text-sm leading-relaxed text-muted">{faq.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {siblings.length > 0 ? (
          <section className="border-t border-line/30 py-14">
            <div className="container-page">
              <h2 className="font-heading text-2xl tracking-tight">Other tools</h2>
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
                    <p className="mt-2 line-clamp-2 max-w-[52ch] text-sm leading-relaxed text-muted">{sibling.intro}</p>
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
              <Link href="/login?mode=signup&next=/dashboard" className="btn-primary">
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
