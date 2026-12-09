import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { PageHero } from "@/components/page-hero";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { TemplateCard } from "@/components/template-card";
import { FILTERS, LIBRARY_SIZE, searchLibrary } from "@/lib/templates/library";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";

export const metadata: Metadata = metadataFor(PAGE_SEO.templates);

const crumbs = breadcrumbs([{ name: "Templates", path: "/templates" }]);
const SELECT =
  "mt-1.5 w-full rounded-control border border-line/50 bg-background/60 px-3 py-2.5 text-sm text-ink outline-none focus:border-accent";

type Params = { kind?: string; industry?: string; style?: string; q?: string; page?: string };

function href(params: Params, page: number): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...params, page: page > 1 ? String(page) : undefined })) {
    if (value) search.set(key, value);
  }
  const query = search.toString();
  return `/templates${query ? `?${query}` : ""}`;
}

export default async function TemplatesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const result = searchLibrary({ ...params, page: Number(params.page) || 1 });

  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <PageHero crumbs={crumbs} eyebrow="Template library" title={`${LIBRARY_SIZE.toLocaleString("en-US")} templates, every one audited.`}>
          <p>
            Sixteen page types across 24 industries in three styles — landing pages, pricing, waitlists, docs, dashboards,
            checkouts and more. Each one is generated from Tact&apos;s palettes and font pairings, scored by audit_page,
            and published only at grade A or B. Remix any of them in Studio, or hand the slug to your agent.
          </p>
        </PageHero>

        <div className="container-page py-10">
          <form method="get" className="grid gap-3 rounded-card border border-line/40 bg-surface/40 p-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto] lg:items-end" role="search">
            <label className="block">
              <span className="eyebrow">Search</span>
              <input name="q" defaultValue={params.q ?? ""} placeholder="e.g. coffee, pricing, Northwind" className={SELECT} />
            </label>
            {(
              [
                ["kind", "Page type", FILTERS.kinds],
                ["industry", "Industry", FILTERS.industries],
                ["style", "Style", FILTERS.styles],
              ] as const
            ).map(([name, label, options]) => (
              <label key={name} className="block">
                <span className="eyebrow">{label}</span>
                <select name={name} defaultValue={params[name] ?? ""} className={SELECT}>
                  <option value="">All</option>
                  {options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <button type="submit" className="btn-primary !min-h-0 !py-2.5">
              Filter
            </button>
          </form>

          <p className="mt-6 font-mono text-[11px] uppercase tracking-wide text-muted" aria-live="polite">
            {result.total.toLocaleString("en-US")} templates · page {result.page} of {result.pages}
          </p>

          {result.entries.length === 0 ? (
            <p className="mt-10 text-sm text-muted">
              Nothing matches those filters. <Link href="/templates" className="text-ink link-underline">Clear filters</Link>
            </p>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {result.entries.map((entry) => (
                <TemplateCard key={entry.slug} entry={entry} />
              ))}
            </div>
          )}

          {result.pages > 1 ? (
            <nav aria-label="Pagination" className="mt-10 flex items-center justify-between gap-4 text-sm">
              {result.page > 1 ? (
                <Link href={href(params, result.page - 1)} className="btn-ghost !min-h-0 !py-2" rel="prev">
                  ← Previous
                </Link>
              ) : (
                <span />
              )}
              <span className="font-mono text-[11px] text-muted">
                {result.page} / {result.pages}
              </span>
              {result.page < result.pages ? (
                <Link href={href(params, result.page + 1)} className="btn-ghost !min-h-0 !py-2" rel="next">
                  Next →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </div>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "Templates", path: "/templates" }])} />
    </>
  );
}
