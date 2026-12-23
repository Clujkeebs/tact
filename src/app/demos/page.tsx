import Link from "next/link";
import { AuditRegrade } from "@/components/audit-regrade";
import { LiveDemo } from "@/components/live-demo";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { SEO_PAGES, seoPath } from "@/content/seo-pages";
import saved from "@/data/demo-tools.generated.json";
import { getSessionUser } from "@/lib/auth/server";
import { DEMO_BUSINESS, DEMO_TOOL_NAMES, type SavedDemos } from "@/lib/demo-tools";
import { demoDailyLimit } from "@/lib/env";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";

export const metadata = metadataFor(PAGE_SEO.demos);

const trail = [{ name: "Demos", path: "/demos" }];
export const dynamic = "force-dynamic";

export default async function Demos() {
  return (
    <>
      <SiteNav signedIn={Boolean(await getSessionUser())} />
      <main id="main-content" tabIndex={-1} className="container-page py-8 sm:py-12">
        <div className="mb-6"><Breadcrumbs items={breadcrumbs(trail)} /></div>
        <h1 className="text-h1">See Tact grade a page, then fix it</h1>
        <p className="mb-7 mt-4 max-w-[58ch] leading-relaxed text-muted">
          Then try your own page and {DEMO_TOOL_NAMES.length - 1} more of the tools your agent calls. No key needed, up to{" "}
          {demoDailyLimit()} calls a day. Each demo opens on a saved result for {DEMO_BUSINESS}, a made-up invoicing
          app, and nothing is sent until you press a button. The tools follow fixed rules, so no AI model runs here.
        </p>
        <LiveDemo saved={saved as SavedDemos} audit={<AuditRegrade level={2} intro={false} />} />
        <h2 className="mt-14 text-h3">Explore one tool</h2>
        <div className="mt-4 flex flex-wrap gap-x-6">
          {SEO_PAGES.map(page => <Link className="link-underline py-3" key={page.slug} href={seoPath(page.slug)}>{page.label}</Link>)}
        </div>
        <Link className="btn-ghost mt-8" href="/docs#mcp">Connect your own agent</Link>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema(trail)} />
    </>
  );
}
