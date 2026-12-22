import Link from "next/link";
import { ANSWERS } from "@/content/answers";
import { COMPARISONS } from "@/content/comparisons";
import { fillOrigin, guideBasePath, guidePath, type GuideKind, type GuidePage } from "@/content/guides";
import { appUrl } from "@/lib/env";
import { formatLongDate, formatUsd } from "@/lib/format";
import { PLANS, plansShown } from "@/lib/plans";
import {
  articleSchema,
  breadcrumbSchema,
  breadcrumbs,
  faqSchema,
  itemListSchema,
  type Crumb,
} from "@/lib/seo";
import { Breadcrumbs } from "./breadcrumbs";
import { JsonLd } from "./json-ld";
import { SiteFooter } from "./site-footer";
import { SiteNav } from "./site-nav";

/**
 * Shared rendering for the answer pages (/answers) and comparison pages
 * (/compare). The layout follows the blog post page: header band, a reading
 * column with a sticky aside, related cards, then the structured data.
 */

const HUB: Record<GuideKind, { name: string; all: string; other: { href: string; label: string } }> = {
  answer: { name: "Answers", all: "All answers", other: { href: "/compare", label: "Comparisons" } },
  compare: { name: "Compare", all: "All comparisons", other: { href: "/answers", label: "Answers" } },
};

function pagesOf(kind: GuideKind): GuidePage[] {
  return kind === "answer" ? ANSWERS : COMPARISONS;
}

/** One sentence of plan facts, read from PLANS so it cannot go stale. */
function planSentence(): string {
  const [free, ...paid] = plansShown().map((id) => PLANS[id]);
  const paidText = paid
    .map((plan) => `${plan.name} is ${formatUsd(plan.priceMonthly)} a month for ${plan.callsPerMonth.toLocaleString("en-US")} calls`)
    .join(" and ");
  return `The ${free.name.toLowerCase()} plan includes ${free.callsPerMonth} calls a month with no card. ${paidText}.`;
}

function GuideCard({ page }: { page: GuidePage }) {
  return (
    <article className="card group flex flex-col p-5 transition hover:border-line/70">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent">{page.tag}</p>
      <h3 className="mt-3 font-heading text-lg tracking-tight">
        <Link href={guidePath(page)} className="transition group-hover:text-accent">
          {page.question}
        </Link>
      </h3>
      <p className="mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-muted">{page.answer}</p>
    </article>
  );
}

export function GuideArticle({ page: raw }: { page: GuidePage }) {
  const page = fillOrigin(raw, appUrl());
  const hub = HUB[page.kind];
  const path = guidePath(page);
  const trail: Crumb[] = [
    { name: hub.name, path: guideBasePath(page.kind) },
    { name: page.question, path },
  ];
  const related = page.related
    .map((slug) => pagesOf(page.kind).find((entry) => entry.slug === slug))
    .filter((entry): entry is GuidePage => Boolean(entry));
  const modified = page.updated ?? page.date;

  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <article>
          <header className="relative overflow-hidden border-b border-line/30">
            <div className="grid-bg absolute inset-0 opacity-20" aria-hidden="true" />
            <div className="container-page relative py-12 lg:py-16">
              <Breadcrumbs items={breadcrumbs(trail)} />
              <div className="mt-8 max-w-3xl">
                <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                  <span className="rounded-full border border-accent/40 px-2.5 py-1 text-accent">{page.tag}</span>
                  <span>
                    Updated <time dateTime={modified}>{formatLongDate(modified)}</time>
                  </span>
                </div>
                <h1 className="mt-5 font-heading text-4xl tracking-tight sm:text-5xl">{page.question}</h1>
                <p className="mt-5 text-lg leading-relaxed text-ink" data-answer>
                  {page.answer}
                </p>
              </div>
            </div>
          </header>

          <div className="container-page grid gap-12 py-12 lg:grid-cols-[minmax(0,1fr)_260px]">
            <div className="min-w-0 max-w-3xl">
              <div className="prose-tact">
                {page.sections.map((section) => (
                  <section key={section.heading}>
                    <h2>{section.heading}</h2>
                    {section.paragraphs.map((paragraph) => (
                      <p key={paragraph} className="mt-4">
                        {paragraph}
                      </p>
                    ))}
                    {section.steps ? (
                      <ol>
                        {section.steps.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                    ) : null}
                    {section.bullets ? (
                      <ul>
                        {section.bullets.map((bullet) => (
                          <li key={bullet}>{bullet}</li>
                        ))}
                      </ul>
                    ) : null}
                    {section.code ? (
                      <figure className="not-prose my-6 overflow-hidden rounded-card border border-line/40">
                        <figcaption className="border-b border-line/40 bg-surface/60 px-4 py-2 font-mono text-[10px] uppercase tracking-wide text-muted">
                          {section.code.title}
                        </figcaption>
                        <pre
                          tabIndex={0}
                          className="overflow-x-auto bg-background/80 p-4 font-mono text-[12px] leading-relaxed text-ink/85"
                        >
                          <code>{section.code.code}</code>
                        </pre>
                      </figure>
                    ) : null}
                  </section>
                ))}

                <section>
                  <h2>{page.kind === "answer" ? "At a glance" : "Side by side"}</h2>
                  <div className="mt-5 overflow-x-auto rounded-card border border-line/40">
                    <table className="w-full min-w-[32rem] text-left text-sm">
                      <caption className="sr-only">{page.table.caption}</caption>
                      <thead className="bg-surface/60 font-mono text-[10px] uppercase tracking-wide text-muted">
                        <tr>
                          {page.table.columns.map((column) => (
                            <th key={column} scope="col" className="px-3 py-2 font-normal">
                              {column}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/30">
                        {page.table.rows.map((row) => (
                          <tr key={row.join("|")}>
                            {row.map((cell, index) =>
                              index === 0 ? (
                                <th key={index} scope="row" className="px-3 py-2.5 align-top font-medium text-ink">
                                  {cell}
                                </th>
                              ) : (
                                <td key={index} className="px-3 py-2.5 align-top text-muted">
                                  {cell}
                                </td>
                              ),
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-3 text-xs text-muted">{page.table.caption}.</p>
                </section>

                <section>
                  <h2>{page.kind === "answer" ? "How Tact helps" : "What Tact is and is not"}</h2>
                  <p className="mt-4">{page.tact}</p>
                  <p className="mt-4">
                    {planSentence()}{" "}
                    <Link href="/pricing" className="link-underline">
                      See pricing
                    </Link>
                    .
                  </p>
                </section>

                <section>
                  <h2>Questions people also ask</h2>
                  {page.faqs.map((faq) => (
                    <div key={faq.q}>
                      <h3>{faq.q}</h3>
                      <p className="mt-2">{faq.a}</p>
                    </div>
                  ))}
                </section>
              </div>

              <div className="mt-12 flex flex-col gap-4 rounded-panel border border-line/40 bg-surface/60 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-heading text-lg tracking-tight">Try it with your own agent.</p>
                  <p className="mt-1 text-sm text-muted">
                    {PLANS.free.callsPerMonth} free calls a month, every tool, MCP and REST.
                  </p>
                </div>
                <Link href="/login?mode=signup&next=/dashboard" className="btn-primary shrink-0">
                  Get an API key
                </Link>
              </div>
            </div>

            <aside className="lg:sticky lg:top-24 lg:self-start">
              <div className="border-t border-line/30 pt-5">
                <p className="eyebrow">On this page</p>
                <ul className="mt-3 space-y-2 text-sm text-muted">
                  {page.sections.map((section) => (
                    <li key={section.heading}>{section.heading}</li>
                  ))}
                  <li>Questions people also ask</li>
                </ul>
              </div>
              <div className="mt-8 border-t border-line/30 pt-5">
                <p className="eyebrow">Go deeper</p>
                <ul className="mt-3 space-y-2 text-sm">
                  {page.links.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className="text-muted transition hover:text-ink">
                        {link.text}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-8 border-t border-line/30 pt-5">
                <p className="eyebrow">More</p>
                <ul className="mt-3 space-y-2 text-sm">
                  <li>
                    <Link href={guideBasePath(page.kind)} className="text-accent link-underline">
                      {hub.all}
                    </Link>
                  </li>
                  <li>
                    <Link href={hub.other.href} className="text-muted transition hover:text-ink">
                      {hub.other.label}
                    </Link>
                  </li>
                  <li>
                    <Link href="/docs" className="text-muted transition hover:text-ink">
                      Documentation
                    </Link>
                  </li>
                </ul>
              </div>
            </aside>
          </div>
        </article>

        {related.length > 0 ? (
          <section className="border-t border-line/30 py-12">
            <div className="container-page">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <h2 className="font-heading text-2xl tracking-tight">
                  {page.kind === "answer" ? "Related answers" : "Related comparisons"}
                </h2>
                <Link href={guideBasePath(page.kind)} className="text-sm text-accent link-underline">
                  {hub.all}
                </Link>
              </div>
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {related.map((entry) => (
                  <GuideCard key={entry.slug} page={entry} />
                ))}
              </div>
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter />
      <JsonLd
        data={articleSchema({
          title: page.question,
          description: page.description,
          path,
          date: page.date,
          updated: page.updated,
        })}
      />
      <JsonLd data={faqSchema([{ q: page.question, a: page.answer }, ...page.faqs])} />
      <JsonLd data={breadcrumbSchema(trail)} />
    </>
  );
}

export function GuideIndex({
  kind,
  eyebrow,
  title,
  intro,
}: {
  kind: GuideKind;
  eyebrow: string;
  title: string;
  intro: string;
}) {
  const hub = HUB[kind];
  const base = guideBasePath(kind);
  const pages = fillOrigin(pagesOf(kind), appUrl());
  const others = pagesOf(kind === "answer" ? "compare" : "answer").slice(0, 3);
  const trail: Crumb[] = [{ name: hub.name, path: base }];

  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <section className="relative overflow-hidden border-b border-line/30">
          <div className="grid-bg absolute inset-0 opacity-20" aria-hidden="true" />
          <div className="container-page relative py-12 lg:py-16">
            <Breadcrumbs items={breadcrumbs(trail)} />
            <div className="mt-8 max-w-3xl">
              <p className="eyebrow">{eyebrow}</p>
              <h1 className="mt-3 font-heading text-4xl tracking-tight sm:text-5xl">{title}</h1>
              <p className="mt-4 text-lg leading-relaxed text-muted">{intro}</p>
            </div>
          </div>
        </section>

        <section className="py-12">
          <div className="container-page">
            <div className="flex items-end justify-between gap-4">
              <h2 className="font-heading text-2xl tracking-tight">{hub.all}</h2>
              <span className="font-mono text-[10px] uppercase tracking-wide text-muted">{pages.length} pages</span>
            </div>
            <div className="mt-6 divide-y divide-line/30 border-y border-line/30">
              {pages.map((page) => (
                <article key={page.slug} className="grid gap-3 py-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-10">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent">{page.tag}</p>
                    <h3 className="mt-2 font-heading text-xl tracking-tight">
                      <Link href={guidePath(page)} className="transition hover:text-accent">
                        {page.question}
                      </Link>
                    </h3>
                  </div>
                  <div>
                    <p className="text-sm leading-relaxed text-muted">{page.answer}</p>
                    <p className="mt-3 font-mono text-[10px] uppercase tracking-wide text-muted">
                      <Link href={guidePath(page)} className="transition hover:text-ink">
                        Read the full {kind === "answer" ? "answer" : "comparison"}
                      </Link>
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-line/30 py-12">
          <div className="container-page">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 className="font-heading text-2xl tracking-tight">
                {kind === "answer" ? "When to choose which" : "Common questions, answered"}
              </h2>
              <Link href={hub.other.href} className="text-sm text-accent link-underline">
                {kind === "answer" ? "All comparisons" : "All answers"}
              </Link>
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {others.map((page) => (
                <GuideCard key={page.slug} page={page} />
              ))}
            </div>
            <p className="mt-8 text-sm leading-relaxed text-muted">
              For the full reference, read the{" "}
              <Link href="/docs" className="text-ink link-underline">
                documentation
              </Link>
              , the{" "}
              <Link href="/blog" className="text-ink link-underline">
                blog
              </Link>{" "}
              or the machine-readable{" "}
              <a href="/llms-full.txt" className="text-ink link-underline">
                llms-full.txt
              </a>
              .
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema(trail)} />
      <JsonLd
        data={itemListSchema(
          hub.all,
          pages.map((page) => ({ name: page.question, path: guidePath(page) })),
        )}
      />
    </>
  );
}
