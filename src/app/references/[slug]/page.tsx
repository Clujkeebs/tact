import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { ReferenceSketch } from "@/components/reference-sketch";
import { ReferenceWorkbench } from "@/components/reference-workbench";
import { sites } from "@/lib/design-references";
import { getSessionUser } from "@/lib/auth/server";
import { metadataFor, PAGE_SEO } from "@/lib/seo";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{slug: string}> };
async function resolveSite({params}: Props) {
  const {slug} = await params;
  return sites.find(s => s.slug === slug) ?? notFound();
}
export async function generateMetadata(props: Props) {
  const site = await resolveSite(props);
  return metadataFor(PAGE_SEO.references, { path: "/references/" + site.slug, title: site.name + " · " + site.screen, description: site.observed.layout });
}

export default async function Detail(props: Props) {
  const site = await resolveSite(props);
  return <>
    <SiteNav signedIn={Boolean(await getSessionUser())} />
    <main id="main-content" tabIndex={-1} className="container-page py-12">
      <Link className="link-underline text-accent" href="/references">All design references</Link>
      <h1 className="text-h1 mt-6">{site.name}</h1>
      <p className="my-4 text-lg text-muted">{site.screen} · {site.industry} · Reviewed {site.checked}</p>
      <div className="grid gap-8 lg:grid-cols-2">
        <div>
          <div className="overflow-hidden rounded-card"><ReferenceSketch pattern={site.pattern}/></div>
          <p className="my-3 text-sm text-muted">Original Tact schematic. No third-party assets included. No affiliation or reuse rights implied.</p>
          <a className="btn-ghost" href={site.source} rel="noreferrer" target="_blank">Open original site ↗</a>
          <h2 className="mt-6 font-medium">Suggested path to inspect</h2>
          <ol className="mt-3 flex flex-wrap gap-3 text-sm">{site.proposal.flow.map((item,i)=><li className="rounded-control bg-surface p-3" key={item}>{i+1} · {item}</li>)}</ol>
        </div>
        <div className="space-y-5">
          <p className="eyebrow">Observed on the source page</p>
          {[
            ["Desktop structure",site.observed.layout],["Phone layout",site.observed.mobile],["CSS font request",site.observed.type],
          ].map(([title,body])=><section key={title}><h2 className="mb-1 font-medium text-accent">{title}</h2><p className="leading-relaxed">{body}</p></section>)}
          <p className="text-sm leading-relaxed text-muted">Observed in Chromium at {site.evidence.widths.join(" and ")} CSS pixels with scripts off and limited styles. Font downloads, interactive behavior and the full path are unverified. Use your own licensed typeface or a system font.</p>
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
