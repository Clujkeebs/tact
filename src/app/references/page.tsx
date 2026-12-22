import { currentLinks } from "@/lib/explore-sites";
import Link from "next/link";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { randomInt } from "node:crypto";
import { ReferenceStudy } from "@/components/reference-study";
import { referenceOrder } from "@/lib/reference-order";
import { sites, directCount } from "@/lib/design-references";
import { getSessionUser } from "@/lib/auth/server";
import { metadataFor, PAGE_SEO } from "@/lib/seo";

export const metadata = metadataFor(PAGE_SEO.references);
export const dynamic = "force-dynamic";

const searchText = new Map(sites.map(site => [site, [site.name, site.canonical, site.industry, site.screen, ...Object.values("reported" in site ? site.reported : site.observed), ...site.proposal.flow].join(" ").toLowerCase()]));

export default async function References({ searchParams }: { searchParams: Promise<{ q?: string; industry?: string; page?: string; origin?: string; seed?: string }> }) {
  const links = currentLinks(new Date().getTime());
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0,64) : "";
  const industries = [...new Set(sites.map(site => site.industry))].sort();
  const industry = industries.includes(params.industry ?? "") ? params.industry! : "";
  const origin = params.origin === "direct" || params.origin === "publisher" ? params.origin : "";
  const matches = sites.filter(site => (!industry || site.industry === industry) &&
    (!origin || (origin === "publisher") === ("reported" in site)) &&
    searchText.get(site)!.includes(q.toLowerCase()));
  const pages = Math.ceil(matches.length / 24);
  const page = Math.max(1, Math.min(pages, Math.floor(Number(params.page)) || 1));
  const start = (page - 1) * 24;
  const seed = typeof params.seed === "string" && /^[1-9]\d{0,8}$/.test(params.seed) ? params.seed : "";
  const visible = referenceOrder(matches, seed).slice(start, start + 24);
  return <>
    <SiteNav signedIn={Boolean(await getSessionUser())} />
    <main id="main-content" tabIndex={-1} className="container-page py-7">
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow text-accent">{sites.length} real sites</p>
        <a href="#suggest" className="link-underline inline-flex min-h-11 items-center text-sm">Suggest a URL</a>
      </div>
      <h1 className="text-h1 mb-2">Design references</h1>
      <p className="text-sm text-muted">Original style studies, not screenshots. Choose a site to see its sources and copy a brief.</p>
      <form role="search" action="/references" className="my-5 grid grid-cols-2 items-end gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto] xl:grid-cols-[minmax(180px,1fr)_auto_auto_auto]">
        <label className="col-span-2 min-w-0 text-sm md:col-span-1">Find a site, screen or pattern
          <input name="q" defaultValue={q} maxLength={64} placeholder="Search, map, newsroom…" className="mt-2 block min-h-12 w-full rounded-control border border-line bg-surface px-4 text-base" />
        </label>
        <label className="text-sm">Industry<select name="industry" defaultValue={industry} className="mt-2 block w-full min-h-12 rounded-control border border-line bg-surface px-3 text-base">
          <option value="">All industries</option>{industries.map(name => <option key={name}>{name}</option>)}
        </select></label>
        <label className="text-sm">Source<select name="origin" defaultValue={origin} className="mt-2 block w-full min-h-12 rounded-control border border-line bg-surface px-3 text-base">
          <option value="">All sources</option><option value="direct">Tact inspection</option><option value="publisher">Publisher study</option>
        </select></label>
        <div className="col-span-2 flex items-center gap-3 md:col-span-3 xl:col-span-1">
          <button className="btn-ghost min-h-12">Filter</button>
          <button name="seed" value={randomInt(100000000,1000000000)} className="btn-primary min-h-12 grow gap-2">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 5h4q2 0 4 4l4 6q2 4 4 4h4m-4-4 4 4-4 4M2 19h4q2 0 4-4m4-6q2-4 4-4h4m-4-4 4 4-4 4"/></svg>
            Shuffle
          </button>
          <Link className="link-underline inline-flex min-h-12 items-center text-sm" href="/references">Reset</Link>
        </div>
      </form>
      {links.length > 0 && <details className="mb-3 rounded-control border border-line">
        <summary className="cursor-pointer px-4 py-3 text-accent">Explore real sites · {links.length} links only</summary>
        <div className="px-4 pb-3 text-sm">
          <p className="mb-2 max-w-[64ch] text-muted">Open a public site in a new tab. We checked these links and haven’t reviewed their designs. Search, Shuffle and briefs cover the studies below.</p>
          <ul className="divide-y divide-line">
            {links.map(link => <li key={link.root} className="py-2 sm:flex sm:items-center sm:justify-between sm:gap-6">
              <div>
                <a href={"https://www." + link.root + "/"} className="link-underline inline-flex min-h-11 items-center font-medium" target="_blank" rel="noopener noreferrer">{link.name} ↗</a>
                <p>{link.purpose}</p>
              </div>
              <p className="mt-1 break-words text-xs text-muted">{link.root} · Checked {link.checked}</p>
            </li>)}
          </ul>
        </div>
      </details>}
      <p role="status" className="mb-4 text-sm text-muted">{seed && matches.length > 1 ? "Shuffled · " : ""}{matches.length ? `Showing ${visible.length} of ${matches.length} sites` : "No matches. Try a broader term or reset the filters."}{pages > 1 && ` · Page ${page} of ${pages}`}</p>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map(site => <Link key={site.slug} href={"/references/" + site.slug} className="card group overflow-hidden hover:border-accent">
          <ReferenceStudy site={site}/>
          <div className="p-4">
            <div className="flex items-start justify-between gap-3">
              <h2 className="min-w-0 break-words font-heading text-2xl leading-tight group-hover:text-accent">{site.name}</h2>
              <span aria-hidden="true" className="mt-2 mr-1 block h-2.5 w-2.5 shrink-0 rotate-45 border-t-2 border-r-2 border-accent" />
            </div>
            <p className="mt-1 text-sm text-muted">{site.screen} · {site.industry}</p>
            <p className="mt-3 text-xs text-muted">{"reported" in site ? "OpenDesignMD guide" : "Tact inspection"} · {site.checked}</p>
          </div>
        </Link>)}
      </div>
      {pages > 1 && <nav className="mt-8 flex gap-4">{[page-1,page+1].filter(n=>n>0 && n<=pages).map(n=>
        <Link className="btn-ghost" key={n} href={{pathname:"/references",query:{q, industry, origin, seed:seed || undefined, page:n}}}>{n < page ? "Previous" : "Next"}</Link>)}</nav>}
      <div className="mt-8 text-sm"><p className="max-w-[62ch] leading-relaxed text-muted">Tact inspected {directCount} sites at desktop and phone widths. The other {sites.length - directCount} studies adapt <a className="link-underline" href="https://opendesignmd.com" rel="noreferrer">OpenDesignMD</a> guides under the <a className="link-underline" href="https://www.tactmcp.com/reference-notice.txt" rel="noreferrer">MIT license</a>. Their current layouts are unverified.</p></div>
      <section id="suggest" className="card mt-6 max-w-2xl scroll-mt-24 p-6">
        <h2 className="text-h3">Suggest a real site</h2>
        <p className="my-4 text-muted">Share a public first-party link, your observations and any reuse terms. We review sources and rights before adding a site.</p>
        <p className="mb-5 text-sm">GitHub issues are public. Your identity and answers will be visible after submission. Leave out attachments and private work. This opens a blank form. Review it before submitting.</p>
        <a href="https://github.com/Clujkeebs/tact/issues/new?template=reference.yml" className="btn-ghost min-h-12" rel="noreferrer">Suggest on GitHub</a>
      </section>
    </main>
    <SiteFooter />
  </>;
}
