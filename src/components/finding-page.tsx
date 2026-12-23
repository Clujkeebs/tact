import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { formatLongDate } from "@/lib/format";
import { articleSchema, breadcrumbSchema, breadcrumbs, type PageSeo } from "@/lib/seo";

/** The frame for a page that reports a count across the reference library. */
export function FindingPage({ seo, crumb, title, answer, children }: { seo: PageSeo & { updated: string }; crumb: string; title: string; answer: ReactNode; children: ReactNode }) {
  const trail = [{ name: "References", path: "/references" }, { name: crumb, path: seo.path }];
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1} className="container-page pb-16 pt-4 lg:pt-10">
        <Breadcrumbs items={breadcrumbs(trail)} />
        <article>
          <h1 className="mt-6 max-w-[22ch] font-heading text-4xl tracking-tight sm:text-5xl">{title}</h1>
          <p className="mt-5 max-w-[62ch] text-lg leading-relaxed">{answer}</p>
          <p className="mt-4 text-sm text-muted">Updated <time dateTime={seo.updated}>{formatLongDate(seo.updated)}</time></p>
          <div className="mt-10 max-w-3xl space-y-12">{children}</div>
        </article>
      </main>
      <SiteFooter />
      <JsonLd data={articleSchema({ title: seo.title, description: seo.description, path: seo.path, date: seo.updated })} />
      <JsonLd data={breadcrumbSchema(trail)} />
    </>
  );
}

export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="font-heading text-2xl tracking-tight sm:text-3xl">{title}</h2>
      <div className="mt-4 space-y-4 leading-relaxed">{children}</div>
    </section>
  );
}

export function DataTable({ caption, columns, rows }: { caption: string; columns: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full border-collapse text-left text-sm">
        <caption className="mb-2 text-left text-sm text-muted">{caption}</caption>
        <thead>
          <tr className="border-b border-line">
            {columns.map((column, index) => <th key={column} scope="col" className={`py-2 pr-4 font-medium ${index ? "text-right" : ""}`}>{column}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]} className="border-b border-line/40">
              {row.map((cell, index) => index
                ? <td key={index} className="py-2 pr-4 text-right tabular-nums">{cell}</td>
                : <th key={index} scope="row" className="py-2 pr-4 font-normal">{cell}</th>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
