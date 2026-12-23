import { captureFor } from "@/lib/reference-captures";
import { ReferenceCapture } from "@/components/reference-capture";
import { currentLinks } from "@/lib/explore-sites";
import Link from "next/link";
import { SiteNav } from "@/components/site-nav";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { randomInt } from "node:crypto";
import { featured, landingOrder } from "@/lib/reference-picks";
import { referenceOrder } from "@/lib/reference-order";
import { sites, directCount } from "@/lib/design-references";
import { BUTTONS, HEADING_SIZES } from "@/lib/reference-findings";
import { getSessionUser } from "@/lib/auth/server";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";

export const metadata = metadataFor(PAGE_SEO.references);

const trail = [{ name: "Design references", path: "/references" }];
export const dynamic = "force-dynamic";

const searchText = new Map(sites.map(site => [site, [site.name, site.canonical, site.industry, site.screen, ...Object.values("reported" in site ? site.reported : site.observed), ...site.proposal.flow].join(" ").toLowerCase()]));

export default async function References({ searchParams }: { searchParams: Promise<{ collection?: string; q?: string; industry?: string; page?: string; origin?: string; seed?: string }> }) {
  const links = currentLinks(new Date().getTime());
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0,64) : "";
  const archive = params.collection === "all";
  const collection = archive ? sites : featured;
  const industries = [...new Set(collection.map(site => site.industry))].sort();
  const industry = industries.includes(params.industry ?? "") ? params.industry! : "";
  const origin = params.origin === "capture" || params.origin === "direct" || params.origin === "publisher" ? params.origin : "";
  const matches = collection.filter(site => (!industry || site.industry === industry) &&
    (origin === "capture" ? captureFor(site) : !origin || (origin === "publisher") === ("reported" in site)) &&
    searchText.get(site)!.includes(q.toLowerCase()));
  const pages = Math.ceil(matches.length / 24);
  const page = Math.max(1, Math.min(pages, Math.floor(Number(params.page)) || 1));
  const start = (page - 1) * 24;
  const seed = typeof params.seed === "string" && /^[1-9]\d{0,8}$/.test(params.seed) ? params.seed : "";
  // The opening order changes once a day and stays out of the address: a number in the
  // link would give a crawler an endless set of addresses for the same page.
  const opening = !archive && !q && !industry && !origin && !seed;
  const today = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const visible = (opening ? landingOrder(today) : referenceOrder(matches, seed)).slice(start, start + 24);
  const pageHref = (n: number) => {
    const query = Object.entries({ collection: archive ? "all" : "", q, industry, origin, seed, page: n > 1 ? String(n) : "" }).filter(([, value]) => value);
    return query.length ? "/references?" + new URLSearchParams(query) : "/references";
  };
  return <>
    <SiteNav signedIn={Boolean(await getSessionUser())} />
    <main id="main-content" tabIndex={-1} className="container-page py-7">
      <Breadcrumbs items={breadcrumbs(trail)} />
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow text-accent">{archive ? sites.length + " real sites" : featured.length + " product picks"}</p>
        <a href="#suggest" className="link-underline inline-flex min-h-11 items-center text-sm">Suggest a URL</a>
      </div>
      <h1 className="text-h1 mb-2">Design references</h1>
      <p className="text-sm text-muted">Open the live site in a new tab, or explore a study and copy a brief for your agent.</p>
      <nav aria-label="Reference collection" className="mt-3 flex flex-wrap gap-x-4 border-b border-line text-sm">
        <Link aria-current={!archive && origin !== "capture" ? "page" : undefined} href="/references" className="inline-flex min-h-12 items-center border-b-2 border-transparent aria-[current=page]:border-accent aria-[current=page]:text-accent">Tech &amp; products</Link>
        <Link aria-current={origin === "capture" && !archive ? "page" : undefined} href="/references?origin=capture" className="inline-flex min-h-12 items-center border-b-2 border-transparent text-accent aria-[current=page]:border-accent">Screenshots ({featured.filter(captureFor).length})</Link>
        <Link aria-current={archive ? "page" : undefined} href="/references?collection=all" className="inline-flex min-h-12 items-center border-b-2 border-transparent aria-[current=page]:border-accent aria-[current=page]:text-accent">All studies ({sites.length})</Link>
      </nav>
      <form role="search" action="/references" className="my-5 grid grid-cols-2 items-end gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto] xl:grid-cols-[minmax(180px,1fr)_auto_auto_auto]">
        {archive && <input type="hidden" name="collection" value="all"/>}
        <label className="col-span-2 min-w-0 text-sm md:col-span-1">Find a site, screen or pattern
          <input name="q" defaultValue={q} maxLength={64} placeholder="Apple, pricing, navigation…" className="mt-2 block min-h-12 w-full rounded-control border border-line bg-surface px-4 text-base" />
        </label>
        <label className="text-sm">Industry<select name="industry" defaultValue={industry} className="mt-2 block w-full min-h-12 rounded-control border border-line bg-surface px-3 text-base">
          <option value="">All industries</option>{industries.map(name => <option key={name}>{name}</option>)}
        </select></label>
        <label className="text-sm">Source<select name="origin" defaultValue={origin} className="mt-2 block w-full min-h-12 rounded-control border border-line bg-surface px-3 text-base">
          <option value="">All sources</option><option value="capture">Screenshots ({collection.filter(captureFor).length})</option><option value="direct">Tact inspection</option><option value="publisher">Publisher study</option>
        </select></label>
        <div className="col-span-2 flex items-center gap-3 md:col-span-3 xl:col-span-1">
          <button className="btn-ghost min-h-12">Filter</button>
          <button name="seed" value={randomInt(100000000,1000000000)} className="btn-primary min-h-12 grow gap-2">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 5h4q2 0 4 4l4 6q2 4 4 4h4m-4-4 4 4-4 4M2 19h4q2 0 4-4m4-6q2-4 4-4h4m-4-4 4 4-4 4"/></svg>
            Shuffle
          </button>
          <Link className="link-underline inline-flex min-h-12 items-center text-sm" href={archive ? "/references?collection=all" : "/references"}>Reset</Link>
        </div>
      </form>
      {archive && links.length > 0 && <details className="mb-3 rounded-control border border-line">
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
      {!archive && q && <Link className="link-underline mb-4 inline-flex min-h-11 items-center text-sm" href={{pathname:"/references", query:{collection:"all", q}}}>Search all studies for “{q}”</Link>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map(site => <article key={site.slug} className="card flex min-w-0 flex-col overflow-hidden hover:border-accent">
          {captureFor(site) ? <ReferenceCapture site={site} /> :
            <span className="px-5 pt-4 text-xs text-muted">Live link only · {"reported" in site ? "Publisher guide" : "Site notes"}</span>}
          <a href={site.source} target="_blank" rel="noopener noreferrer" className="group flex flex-1 flex-col p-5 focus-visible:outline-offset-[-3px]">
            <span className="text-sm text-muted [overflow-wrap:anywhere]">{site.canonical}</span>
            <h2 className="mt-2 font-heading text-2xl leading-tight group-hover:text-accent [overflow-wrap:anywhere]">{site.name}</h2>
            <p className="mb-4 mt-1 text-sm text-muted">{site.screen}</p>
            <span className="mt-auto font-medium text-accent group-hover:underline">Open live site <span aria-hidden="true">↗</span><span className="sr-only"> in a new tab</span></span>
          </a>
          <Link prefetch={false} href={"/references/" + site.slug} className="flex min-h-12 items-center border-t border-line px-5 py-3 text-sm hover:underline focus-visible:outline-offset-[-3px]">
            Study &amp; agent brief<span className="sr-only"> for {site.name}</span><span aria-hidden="true" className="ml-auto">→</span>
          </Link>
        </article>)}
      </div>
      {pages > 1 && <nav className="mt-8 flex gap-4">{[page-1,page+1].filter(n=>n>0 && n<=pages).map(n=>
        <Link className="btn-ghost" key={n} href={pageHref(n)}>{n < page ? "Previous" : "Next"}</Link>)}</nav>}
      <section aria-labelledby="counted" className="mt-10 border-t border-line pt-6">
        <h2 id="counted" className="text-h3">What the measurements add up to</h2>
        <ul className="mt-3 max-w-[62ch] space-y-3">
          <li><Link className="link-underline font-medium text-accent" href={PAGE_SEO.referenceHeadings.path}>Heading size on desktop and phone, across {HEADING_SIZES.sites} sites</Link><span className="block text-sm text-muted">The median heading goes from {HEADING_SIZES.desktop.median}px to {HEADING_SIZES.phone.median}px.</span></li>
          <li><Link className="link-underline font-medium text-accent" href={PAGE_SEO.designSkills.path}>Design skills and tools for your agent</Link><span className="block text-sm text-muted">14 tools by other people, sorted by the job they do.</span></li>
          <li><Link className="link-underline font-medium text-accent" href={PAGE_SEO.referenceButtons.path}>Mobile button size, measured on {BUTTONS.sites} sites</Link><span className="block text-sm text-muted">{BUTTONS.under44.phone} of {BUTTONS.actions} main buttons and links are under 44px tall on a phone.</span></li>
        </ul>
      </section>
      <div className="mt-8 text-sm"><p className="max-w-[62ch] leading-relaxed text-muted">Across the full archive, Tact inspected {directCount} sites at desktop and phone widths. The other {sites.length - directCount} studies adapt <a className="link-underline" href="https://opendesignmd.com" rel="noreferrer">OpenDesignMD</a> guides under the <a className="link-underline" href="https://www.tactmcp.com/reference-notice.txt" rel="noreferrer">MIT license</a>. Their current layouts are unverified.</p></div>
      <section id="suggest" className="card mt-6 max-w-2xl scroll-mt-24 p-6">
        <h2 className="text-h3">Suggest a real site</h2>
        <p className="my-4 text-muted">Share a public first-party link, your observations and any reuse terms. We review sources and rights before adding a site.</p>
        <p className="mb-5 text-sm">GitHub issues are public. Your identity and answers will be visible after submission. Leave out attachments and private work. This opens a blank form. Review it before submitting.</p>
        <p className="mb-4 text-sm">Own the page? Include a public permission link and credit in the rights field to offer a screenshot for review. We verify the grant and capture the page ourselves. No automatic publication.</p>
        <a href="https://github.com/Clujkeebs/tact/issues/new?template=reference.yml" className="btn-ghost min-h-12" rel="noreferrer">Suggest on GitHub</a>
      </section>
    </main>
    <SiteFooter />
    <JsonLd data={breadcrumbSchema(trail)} />
  </>;
}
