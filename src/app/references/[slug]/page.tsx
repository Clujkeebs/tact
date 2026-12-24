import { CommerceViewer } from "@/components/commerce-viewer";
import { panelFor } from "@/lib/commerce-studies";
import { ReferenceCapture } from "@/components/reference-capture";
import { ActionStudy } from "@/components/action-study";
import controls from "@/data/action-studies.json";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { ReferenceWorkbench } from "@/components/reference-workbench";
import { notice, creator, analysisUrl } from "@/lib/reference-credit";
import { referenceRecords as sites } from "@/lib/reference-screens";
import { getSessionUser } from "@/lib/auth/server";
import { referenceIndexable } from "@/lib/reference-index";
import { metadataFor, PAGE_SEO } from "@/lib/seo";

export const dynamic = "force-dynamic";
type Props = { searchParams:Promise<{device?:string;state?:string}>; params: Promise<{slug: string}> };
async function resolveSite({params}: Pick<Props,"params">) {
  const {slug} = await params;
  return sites.find(s => s.slug === slug) ?? notFound();
}
export async function generateMetadata(props: Pick<Props,"params">) {
  const site = await resolveSite(props);
  return metadataFor(PAGE_SEO.references, { noindex: !referenceIndexable(site), follow: true, path: "/references/" + site.slug, title: site.name + " · " + site.screen, description: "reported" in site ? "Adapted from OpenDesignMD (MIT license). " + site.reported.layout : site.observed.layout });
}

export default async function Detail(props: Props) {
  const site = await resolveSite(props);
  const {device,state}=await props.searchParams;
  const view=device==="phone"||device==="tablet"?device:"desktop";
  const panel=panelFor(site.slug,typeof state==="string"?state.slice(0,32):"");
  const study = controls.find(row => row.slug === site.slug);
  return <>
    <SiteNav signedIn={Boolean(await getSessionUser())} />
    <main id="main-content" tabIndex={-1} className="container-page py-12">
      <Link className="link-underline text-accent" href="/references">All design references</Link>
      <h1 className="text-h1 mt-6 [overflow-wrap:anywhere]">{site.name}</h1>
      <p className="my-4 text-lg text-muted">{site.screen} · {site.industry} · {"reported" in site ? "Guide reviewed" : site.rights==="licensed-screen" ? site.evidence.catalog ? "Image reviewed" : "Screenshot dated" : "Site reviewed"} {site.checked}</p>
      <Link className="btn-primary mb-6 min-h-12" href={"/redesign?refs=" + site.slug}>Use in redesign</Link>
      {site.rights==="public-demo"?<CommerceViewer key={view+panel} checkout={site.slug==="bootstrap-checkout"} initialView={view} initialPanel={panel}/>:<ReferenceCapture detail site={site} />}
      <div className="grid gap-8 lg:grid-cols-2">
        <div>
          {"reported" in site ? <aside className="card mb-5 space-y-4 p-6">
            <p className="eyebrow text-accent">Publisher study</p>
            <h2 className="text-h3">{site.screen}</h2>
            <p>Adapted and condensed from <a className="link-underline" href={creator} rel="noreferrer">OpenDesignMD</a> under the <a className="link-underline" href={notice} rel="noreferrer">MIT license</a>.</p>
            <a className="link-underline block" href={analysisUrl(site.slug)} rel="noreferrer">Read the source guide ↗</a>
            <p className="text-sm">Publisher update · {site.evidence.updated}</p>
            <details className="text-sm"><summary className="cursor-pointer py-2">Reviewed file SHA-256</summary><code className="break-all">{site.evidence.sha256}</code></details>
            <p className="text-sm text-muted">{site.evidence.titleChecked ? "Automated selection of guide excerpts and colors. Only the original link and page title were checked on " + site.evidence.titleChecked + "." : "Tact reviewed the guide."} The current site, capture date and mobile behavior are unverified. No brand assets, fonts or screenshots are included.</p>
          </aside> : study ? <div className="mb-5"><ActionStudy study={study}/></div> : null}
          <a className="btn-ghost" href={site.source} rel="noreferrer" target="_blank">Open original site ↗</a>
          <h2 className="mt-6 font-medium">Suggested path to inspect</h2>
          <ol className="mt-3 flex flex-wrap gap-3 text-sm">{site.proposal.flow.map((item,i)=><li className="rounded-control bg-surface p-3" key={item}>{i+1} · {item}</li>)}</ol>
        </div>
        <div className="space-y-5">
          {"reported" in site ? <>
            <h2 className="eyebrow">Reported by OpenDesignMD</h2>
            <p className="text-xl leading-relaxed">{site.reported.layout}</p>
            <p>{site.reported.type} Use a typeface you have rights to use.</p>
          </> : <>
          <p className="eyebrow">{site.rights==="licensed-screen"?"Visible in the screenshot":"Observed on the source page"}</p>
          {[
            ["Desktop structure",site.observed.layout],[site.rights==="licensed-screen" ? site.evidence.catalog?.compact?"Compact window":"Phone check to try" : "Phone layout",site.observed.mobile],["Typography",site.observed.type],
          ].map(([title,body])=><section key={title}><h2 className="mb-1 font-medium text-accent">{title}</h2><p className="leading-relaxed">{body}</p></section>)}
          {site.rights==="public-demo" ? <p>Viewport emulation only. These are independent examples. No account, order or payment was created.</p> : site.rights==="licensed-screen" ? <p>Interaction and mobile behavior have not been tested.</p> : <p className="text-sm leading-relaxed text-muted">Observed in Chromium at {site.evidence.widths.join(" and ")} CSS pixels with scripts off and limited styles. Font downloads, interactive behavior and the full path are unverified. Use your own licensed typeface or a system font.</p>}
          </>}
          <div className="space-y-3 border-t border-line/50 pt-5">
            <p className="eyebrow">Editorial proposal · untested</p>
            <h2 className="font-medium text-accent">What to adapt</h2>
            <p>{site.proposal.adapt}</p>
            <h2 className="font-medium text-accent">Tradeoff to evaluate</h2>
            <p>{site.proposal.cost}</p>
          </div>
        </div>
      </div>
      <ReferenceWorkbench key={site.slug} site={site} />
    </main>
    <SiteFooter/>
  </>;
}
