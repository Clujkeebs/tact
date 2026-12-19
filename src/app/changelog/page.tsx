import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { CHANGE_LABELS, CHANGELOG, type ChangeKind } from "@/data/changelog";
import { formatLongDate } from "@/lib/format";
import { absoluteUrl, breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";

export const metadata: Metadata = {
  ...metadataFor(PAGE_SEO.changelog),
  alternates: {
    canonical: PAGE_SEO.changelog.path,
    types: { "application/rss+xml": "/changelog.xml" },
  },
};

const crumbs = breadcrumbs([{ name: "Changelog", path: "/changelog" }]);

const KIND_STYLE: Record<ChangeKind, string> = {
  added: "border-accent/40 text-accent",
  improved: "border-line/60 text-ink",
  fixed: "border-warning/40 text-warning",
  security: "border-danger/40 text-danger",
};

export default function ChangelogPage() {
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <section className="relative overflow-hidden border-b border-line/30">
          <div className="grid-bg absolute inset-0 opacity-20" aria-hidden="true" />
          <div className="container-page relative py-12 lg:py-16">
            <Breadcrumbs items={crumbs} />
            <div className="mt-8 max-w-3xl">
              <p className="eyebrow">Changelog</p>
              <h1 className="mt-3 font-heading text-4xl tracking-tight sm:text-5xl">What changed in Tact.</h1>
              <p className="mt-4 text-lg leading-relaxed text-muted">
                Product changes, newest first. Follow along with the{" "}
                <a href="/changelog.xml" className="text-ink link-underline">
                  RSS feed
                </a>
                .
              </p>
            </div>
          </div>
        </section>

        <div className="container-page py-12">
          <ol className="max-w-3xl space-y-12">
            {CHANGELOG.map((entry) => (
              <li key={entry.date} id={entry.date} className="scroll-mt-24 border-l border-line/40 pl-6">
                <p className="font-mono text-[10.5px] uppercase tracking-wide text-muted">
                  <time dateTime={entry.date}>{formatLongDate(`${entry.date}T00:00:00Z`)}</time>
                </p>
                <h2 className="mt-2 font-heading text-2xl tracking-tight">
                  <a href={`#${entry.date}`} className="hover:text-accent">
                    {entry.title}
                  </a>
                </h2>
                <p className="mt-2 text-muted">{entry.summary}</p>
                <ul className="mt-5 space-y-3">
                  {entry.changes.map((change) => (
                    <li key={change.text} className="flex gap-3 text-sm leading-relaxed">
                      <span
                        className={`mt-0.5 h-fit shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${KIND_STYLE[change.kind]}`}
                      >
                        {CHANGE_LABELS[change.kind]}
                      </span>
                      <span className="text-ink/90">{change.text}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </div>
      </main>
      <SiteFooter />
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "CollectionPage", name: "Tact changelog",
        url: absoluteUrl("/changelog"), dateModified: CHANGELOG[0].date,
        hasPart: CHANGELOG.map(entry => ({
          "@type": "CreativeWork", name: entry.title, datePublished: entry.date,
          description: entry.summary, url: absoluteUrl(`/changelog#${entry.date}`),
        })),
      }} />
      <JsonLd data={breadcrumbSchema([{ name: "Changelog", path: "/changelog" }])} />
    </>
  );
}
