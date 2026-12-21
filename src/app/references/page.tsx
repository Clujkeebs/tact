import Link from "next/link";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { ReferenceSketch } from "@/components/reference-sketch";
import { sites, directCount } from "@/lib/design-references";
import { getSessionUser } from "@/lib/auth/server";
import { metadataFor, PAGE_SEO } from "@/lib/seo";

export const metadata = metadataFor(PAGE_SEO.references);
export const dynamic = "force-dynamic";

export default async function References({ searchParams }: { searchParams: Promise<{ q?: string; industry?: string; page?: string; origin?: string }> }) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0,64) : "";
  const industries = [...new Set(sites.map(site => site.industry))].sort();
  const industry = industries.includes(params.industry ?? "") ? params.industry! : "";
  const origin = params.origin === "direct" || params.origin === "publisher" ? params.origin : "";
  const matches = sites.filter(site => (!industry || site.industry === industry) &&
    (!origin || (origin === "publisher") === ("reported" in site)) &&
    [site.name, site.canonical, site.industry, site.screen, ...Object.values("reported" in site ? site.reported : site.observed), ...site.proposal.flow].join(" ").toLowerCase().includes(q.toLowerCase()));
  const pages = Math.ceil(matches.length / 24);
  const page = Math.max(1, Math.min(pages, Math.floor(Number(params.page)) || 1));
  const start = (page - 1) * 24;
  const visible = matches.slice(start, start + 24);
  return <>
    <SiteNav signedIn={Boolean(await getSessionUser())} />
    <main id="main-content" tabIndex={-1} className="container-page py-12">
      <p className="eyebrow text-accent">Field notes / {sites.length} sites</p>
      <h1 className="text-h1 my-4">Design references</h1>
      <p className="max-w-[62ch] leading-relaxed text-muted">Tact inspected {directCount} sites at desktop and phone widths. The other {sites.length - directCount} studies adapt <a className="link-underline" href="https://opendesignmd.com" rel="noreferrer">OpenDesignMD</a> guides under the <a className="link-underline" href="https://www.tactmcp.com/reference-notice.txt" rel="noreferrer">MIT license</a>. Their current layouts are unverified.</p>
      <form role="search" action="/references" className="my-8 flex flex-wrap items-end gap-3">
        <label className="min-w-0 grow text-sm">Find a site, screen or pattern
          <input name="q" defaultValue={q} maxLength={64} placeholder="Search, map, newsroom…" className="mt-2 block min-h-12 w-full rounded-control border border-line bg-surface px-4 text-base" />
        </label>
        <label className="text-sm">Industry<select name="industry" defaultValue={industry} className="mt-2 block min-h-12 rounded-control border border-line bg-surface px-3 text-base">
          <option value="">All industries</option>{industries.map(name => <option key={name}>{name}</option>)}
        </select></label>
        <label className="text-sm">Source<select name="origin" defaultValue={origin} className="mt-2 block min-h-12 rounded-control border border-line bg-surface px-3 text-base">
          <option value="">All sources</option><option value="direct">Tact inspection</option><option value="publisher">Publisher study</option>
        </select></label>
        <button className="btn-primary">Filter</button>
        <Link className="link-underline py-3" href="/references">Reset</Link>
      </form>
      <p role="status" className="mb-5 text-sm text-muted">{matches.length ? `Showing ${visible.length} of ${sites.length} sites` : "No matches. Try a broader term or reset the filters."}{pages > 1 && ` · ${matches.length} matches · Page ${page} of ${pages}`}</p>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map(site => <Link key={site.slug} href={"/references/" + site.slug} className="card group overflow-hidden hover:border-accent">
          {"reported" in site ? <div className="border-b border-line/50 bg-surface p-5">
            <p className="eyebrow text-accent">Publisher study · OpenDesignMD</p>
            <p className="mt-4 text-lg leading-snug">{site.proposal.adapt}</p>
          </div> : <ReferenceSketch pattern={site.pattern}/>}
          <div className="p-5">
            <p className="eyebrow text-muted">{site.industry}</p>
            <h2 className="my-2 font-heading text-2xl group-hover:text-accent">{site.name}</h2>
            <p className="text-sm text-muted">{site.screen}</p>
            <p className="mt-3 break-words text-xs text-muted">{site.canonical} · {"reported" in site ? "Guide" : "Site"} reviewed {site.checked}</p>
          </div>
        </Link>)}
      </div>
      {pages > 1 && <nav className="mt-8 flex gap-4">{[page-1,page+1].filter(n=>n>0 && n<=pages).map(n=>
        <Link className="btn-ghost" key={n} href={{pathname:"/references",query:{q, industry, origin, page:n}}}>{n < page ? "Previous" : "Next"}</Link>)}</nav>}
      <section className="card mt-10 max-w-2xl p-6">
        <h2 className="text-h3">Suggest a real site</h2>
        <p className="my-4 text-muted">Share a public first-party link, your observations and any reuse terms. We review sources and rights before adding a site.</p>
        <p className="mb-5 text-sm">GitHub issues are public. Your identity and answers will be visible after submission. Leave out attachments and private work. This opens a blank form. Review it before submitting.</p>
        <a href="https://github.com/Clujkeebs/tact/issues/new?template=reference.yml" className="btn-ghost min-h-12" rel="noreferrer">Suggest on GitHub</a>
      </section>
    </main>
    <SiteFooter />
  </>;
}
