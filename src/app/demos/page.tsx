import Link from "next/link";
import { LiveDemo } from "@/components/live-demo";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { SEO_PAGES, seoPath } from "@/content/seo-pages";
import { getSessionUser } from "@/lib/auth/server";
import { metadataFor, PAGE_SEO } from "@/lib/seo";

export const metadata = metadataFor(PAGE_SEO.demos);
export const dynamic = "force-dynamic";

export default async function Demos() {
  return (
    <>
      <SiteNav signedIn={Boolean(await getSessionUser())} />
      <main id="main-content" tabIndex={-1} className="container-page py-12 sm:py-16">
        <p className="eyebrow text-accent">Public demos / No sign-in</p>
        <h1 className="mt-4 text-h1">Try a tool call</h1>
        <p className="mb-8 mt-4 max-w-[62ch] leading-relaxed text-muted">
          These tools use fixed rules and templates. No AI agent runs here. Use only public inputs.
          Choose a tool and run it to see its result. This does not start a task in your account.
        </p>
        <LiveDemo />
        <h2 className="mt-12 text-h3">Explore one tool</h2>
        <div className="mt-4 flex flex-wrap gap-x-6">
          {SEO_PAGES.map(page => <Link className="link-underline py-3" key={page.slug} href={seoPath(page.slug)}>{page.label}</Link>)}
        </div>
        <Link className="btn-primary mt-8" href="/docs#mcp">Connect your own agent</Link>
      </main>
      <SiteFooter />
    </>
  );
}
