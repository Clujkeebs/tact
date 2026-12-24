import { demoImage, panelFor } from "@/lib/commerce-studies";
import { GuideLinks } from "./guide-links";
import { ScreenGrid } from "@/components/screen-grid";
import { captureFor } from "@/lib/reference-captures";
import Image from "next/image";
import { currentLinks } from "@/lib/explore-sites";
import Link from "next/link";
import { SiteNav } from "@/components/site-nav";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { randomInt } from "node:crypto";
import { jobs, visuals, searchVisuals } from "@/lib/visual-library";
import { referenceOrder } from "@/lib/reference-order";
import { sites, directCount } from "@/lib/design-references";
import { BUTTONS, HEADING_SIZES } from "@/lib/reference-findings";
import { getSessionUser } from "@/lib/auth/server";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";

type Params = { collection?: string; q?: string; industry?: string; page?: string; origin?: string; seed?: string; device?: string };
export async function generateMetadata({searchParams}: {searchParams: Promise<Params>}) {
  const params = await searchParams;
  return metadataFor(PAGE_SEO.references, {noindex: !!Object.keys(params).length});
}

const trail = [{ name: "Design references", path: "/references" }];
export const dynamic = "force-dynamic";

const searchText = new Map(sites.map(site => [site, [site.name, site.canonical, site.industry, site.screen, ...Object.values("reported" in site ? site.reported : site.observed), ...site.proposal.flow].join(" ").toLowerCase()]));

export default async function References({searchParams}: {searchParams: Promise<Params>}) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0,64) : "";
  const seed = typeof params.seed === "string" && /^[1-9]\d{0,8}$/.test(params.seed) ? params.seed : "";
  const notes = params.collection === "notes";
  return <>
    <SiteNav signedIn={Boolean(await getSessionUser())} />
    <main id="main-content" tabIndex={-1} className="container-page py-7">
      <Breadcrumbs items={breadcrumbs(trail)} />
      {params.collection==="guides" ? <GuideLinks q={q} page={params.page}/> : notes ? <Notes params={params} q={q} seed={seed}/> : <Gallery q={q} seed={seed} tablet={params.device==="tablet"} phone={params.device==="phone"}/>}
      <section aria-labelledby="counted" className="mt-10 border-t border-line pt-6">
        <h2 id="counted" className="text-h3">What the measurements add up to</h2>
        <ul className="mt-3 max-w-[62ch] space-y-3">
          <li><Link className="link-underline font-medium text-accent" href={PAGE_SEO.referenceHeadings.path}>Heading size on desktop and phone, across {HEADING_SIZES.sites} sites</Link><span className="block text-sm text-muted">The median heading goes from {HEADING_SIZES.desktop.median}px to {HEADING_SIZES.phone.median}px.</span></li>
          <li><Link className="link-underline font-medium text-accent" href={PAGE_SEO.referenceButtons.path}>Mobile button size, measured on {BUTTONS.sites} sites</Link><span className="block text-sm text-muted">{BUTTONS.under44.phone} of {BUTTONS.actions} main buttons and links are under 44px tall on a phone.</span></li>
        </ul>
      </section>
      <p className="mt-6 text-sm text-muted">Want your agent to design better? See <Link className="link-underline" href={PAGE_SEO.designSkills.path}>14 design skills and tools by other people</Link>.</p>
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

function Gallery({q,seed,phone,tablet}:{q:string;seed:string;phone:boolean;tablet:boolean}) {
  const device=phone?"phone":tablet?"tablet":"desktop";
  const href = (view:string, query=q) => "/references?" + new URLSearchParams({
    device:view, ...(query && {q:query}), ...(seed && {seed}),
  });
  const visible = referenceOrder(searchVisuals(q,phone,tablet), seed);
  const tab = "inline-flex min-h-11 items-center rounded-control px-4 text-sm aria-[current=page]:bg-ink aria-[current=page]:text-background";
  return <>
    <div className="flex items-center justify-between">
      <p className="eyebrow text-accent">{new Set(visuals.filter(v=>v.site.rights!=="public-demo").map(v=>v.site.rights==="licensed-screen"?v.site.slug:v.site.canonical)).size} products · {visuals.filter(v=>v.site.rights==="public-demo").length} demos · {visuals.reduce((n,v)=>n+(v.site.rights==="public-demo"?(v.site.slug==="bootstrap-checkout"?9:3):v.capture.phone||v.capture.compact?2:1),0)} screenshots</p>
      <a href="#suggest" className="link-underline inline-flex min-h-11 items-center text-sm">Suggest a URL</a>
    </div>
    <h1 className="text-h1 mb-2">Design references</h1>
    <p className="text-muted">Start with a task. Compare screens and take a design brief into your project.</p>
    <nav aria-label="Browse by task" className="mt-3 flex flex-wrap gap-1">
      {["All",...jobs].filter(label=>tablet?["All","Checkout","Pricing"].includes(label):!phone || !["Compact","Results"].includes(label)).map(label=>{
        const query=label==="All"?"":label.toLowerCase();
        return <Link key={label} prefetch={false} href={href(device,query)} aria-current={q.toLowerCase()===query?"page":undefined}
          className="inline-flex min-h-11 items-center rounded-full border border-line px-2 text-xs sm:px-3 sm:text-sm hover:border-accent aria-[current=page]:bg-ink aria-[current=page]:text-background">
          {label==="Picks"?"Editor’s picks":label==="Compact"?"Compact":label}
        </Link>;
      })}
    </nav>
    <form role="search" action="/references" className="my-3 flex flex-wrap items-center gap-1">
      <input type="hidden" name="device" value={device}/>
      <input name="q" aria-label="Find a site, screen or pattern" defaultValue={q} maxLength={64} placeholder="Find a screen…" className="min-h-12 min-w-28 flex-1 rounded-control border border-line bg-surface px-2 text-base"/>
      <button className="btn-primary min-h-12">Filter</button>
      <button name="seed" value={randomInt(100000000,1000000000)} className="btn-ghost min-h-12">Shuffle</button>
      {q && <Link className="link-underline inline-flex min-h-12 items-center px-2" href="/references">Reset</Link>}
    </form>
    <div className="mb-2 flex flex-wrap-reverse items-center justify-between gap-1">
      <Link className="inline-flex min-h-11 items-center text-xs text-accent hover:underline" href="/references?collection=guides">Guide links · <span className="sr-only">unreviewed, </span>text only ↗</Link>
      <nav aria-label="Screenshot viewport" className="flex rounded-control border border-line p-1">
        <Link href={href("desktop")} className={tab} aria-current={device==="desktop"?"page":undefined}>Desktop</Link>
        <Link href={href("tablet")} className={tab} aria-current={tablet?"page":undefined}>Tablet</Link>
        <Link href={href("phone")} className={tab} aria-current={phone?"page":undefined}>Phone</Link>
      </nav>
    </div>
    {!visible.length && <p className="py-8">No matching screenshots. {(phone||tablet) && <Link className="underline" href={href("desktop")}>Check desktop screens.</Link>} {/\bcheckout\b/i.test(q)?<>For plan comparison only, see <Link className="underline" href={href(device,"pricing")}>pricing</Link>. Payment steps are unverified.</>:"Try “setup”, “comparison” or “docs”."}</p>}
    <ScreenGrid phone={phone} tablet={tablet} shuffled={!!seed} key={JSON.stringify([device,seed,q])}>
      {visible.map(({site,capture,tags,pick},index)=><article key={site.slug} className="card min-w-0 overflow-hidden [overflow-wrap:anywhere]">
        <a href={site.source} target="_blank" rel="noopener noreferrer" className="group block focus-visible:outline-offset-[-3px]">
          <Image unoptimized loading={index<4?"eager":"lazy"} src={site.rights==="public-demo"?demoImage(panelFor(site.slug,q),device):phone?capture.phone!:capture.desktop}
            width={tablet?820:phone?390:capture.width} height={tablet?1180:phone?844:capture.height}
            alt={site.name+" · "+site.screen} className={phone||tablet?"h-auto w-full border-b border-line":"aspect-[16/10] w-full border-b border-line bg-surface object-contain"}/>
          <div className="p-3 sm:p-4">
            <p className="text-xs text-accent">{tags[0]} · {tablet?"Tablet":phone?"Phone":site.rights==="public-demo"?"Desktop + tablet + phone":capture.compact?"Desktop + compact":capture.terms?"Desktop only":"Desktop + phone"}</p>
            <h2 className="mt-1 font-heading text-lg leading-tight group-hover:underline sm:text-xl">{site.name} ↗</h2>
            {pick && <p className="mt-1 text-sm text-muted">{pick[1]}</p>}
            <span className="sr-only">Open live site in a new tab</span>
          </div>
        </a>
        <div className="px-3 pb-2 text-xs leading-relaxed text-muted sm:px-4">{capture.catalog && "Reviewed "}{capture.date} · {capture.author} · {site.rights==="public-demo"?<a className="underline" href="/commerce/NOTICE.txt">MIT · CC BY 3.0</a>:capture.terms?<a href={capture.catalog?site.source:capture.proof} className="underline">{capture.license} · Source</a>:capture.license==="owner"?"Owner permission":<a className="underline" href={"https://creativecommons.org/licenses/by/"+capture.license+"/"}>CC BY {capture.license}</a>}</div>
        <div className="flex flex-wrap items-center justify-between gap-x-2 border-t border-line px-3 text-sm sm:px-4">
          <Link prefetch={false} className="inline-flex min-h-12 items-center font-medium text-accent hover:underline" href={"/references/"+site.slug+(site.rights==="public-demo"?"?device="+device+"&state="+panelFor(site.slug,q):"")}>Study &amp; agent brief<span className="sr-only"> for {site.name}</span></Link>
          <Link prefetch={false} className="inline-flex min-h-12 items-center hover:underline" href={"/redesign?refs="+site.slug}>Use in redesign<span className="sr-only"> for {site.name}</span></Link>
        </div>
      </article>)}
    </ScreenGrid>
    <div className="mt-8 space-y-2 text-sm text-muted">
      <p>Picks favor a clear action and readable hierarchy at thumbnail size. Compact windows show narrow app layouts. Official demos show offline browser states. Other website captures use scripts off. Phone and tablet are emulated widths. Open a study for credits and a DESIGN.md brief.</p>
      <p>For agents, call <code>list_templates</code> with <code>q</code> such as “phone onboarding” or “compact” or read the <Link prefetch={false} target="_blank" rel="noreferrer" className="underline" href="/api/v1/references?q=phone%20upload">public JSON example</Link>.</p>
      <Link className="link-underline inline-flex min-h-11 items-center" href="/references?collection=notes">Research notes · text only</Link>
    </div>
  </>;
}

function Notes({params,q,seed}:{params:Params;q:string;seed:string}) {
  const links = currentLinks(new Date().getTime());
  const collection = sites;
  const industries = [...new Set(collection.map(site => site.industry))].sort();
  const industry = industries.includes(params.industry ?? "") ? params.industry! : "";
  const origin = params.origin === "capture" || params.origin === "direct" || params.origin === "publisher" ? params.origin : "";
  const matches = collection.filter(site => (!industry || site.industry === industry) &&
    (origin === "capture" ? captureFor(site) : !origin || (origin === "publisher") === ("reported" in site)) &&
    searchText.get(site)!.includes(q.toLowerCase()));
  const pages = Math.ceil(matches.length / 24);
  const page = Math.max(1, Math.min(pages, Math.floor(Number(params.page)) || 1));
  const start = (page - 1) * 24;
  const visible = referenceOrder(matches, seed).slice(start, start+24);
  const pageHref = (n: number) => "/references?" + new URLSearchParams(Object.entries({
    collection:"notes",q,industry,origin,seed,page:n>1?String(n):"",
  }).filter(([,value])=>value));
  return <>
    <h1 className="text-h1">Research notes</h1>
    <p className="text-muted">Text archive only. These records do not count towards the screenshot library.</p>
    <Link href="/references" className="inline-flex min-h-11 items-center text-accent">Back to screenshots</Link>
    <a href="#suggest" className="ml-4 link-underline">Suggest a URL</a>
    <Link href="/references?collection=notes" className="ml-4 link-underline">All studies ({sites.length})</Link>
      <form role="search" action="/references" className="my-5 grid grid-cols-2 items-end gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto] xl:grid-cols-[minmax(180px,1fr)_auto_auto_auto]">
        <input type="hidden" name="collection" value="notes"/>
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
          <Link className="link-underline inline-flex min-h-12 items-center text-sm" href="/references?collection=notes">Reset</Link>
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
      <div className="divide-y divide-line">
        {visible.map(site => <article key={site.slug} className="grid items-center gap-x-4 py-3 text-sm md:grid-cols-[1fr_2fr_auto]">
          <a href={site.source} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-muted hover:underline">Open live site ↗</a>
          <div><h2 className="inline font-medium"><a href={site.source} target="_blank" rel="noopener noreferrer" className="hover:underline">{site.name}</a></h2> · {site.screen}</div>
          <Link prefetch={false} href={"/references/"+site.slug} className="inline-flex min-h-12 items-center text-accent hover:underline">Study &amp; agent brief<span className="sr-only"> for {site.name}</span></Link>
        </article>)}
      </div>
      {pages > 1 && <nav className="mt-8 flex gap-4">{[page-1,page+1].filter(n=>n>0 && n<=pages).map(n=>
        <Link className="btn-ghost" key={n} href={pageHref(n)}>{n < page ? "Previous" : "Next"}</Link>)}</nav>}
      <div className="mt-8 text-sm"><p className="max-w-[62ch] leading-relaxed text-muted">Across the full archive, Tact inspected {directCount} sites at desktop and phone widths. The other {sites.length - directCount} studies adapt <a className="link-underline" href="https://opendesignmd.com" rel="noreferrer">OpenDesignMD</a> guides under the <a className="link-underline" href="https://www.tactmcp.com/reference-notice.txt" rel="noreferrer">MIT license</a>. Their current layouts are unverified.</p></div>
  </>;
}
