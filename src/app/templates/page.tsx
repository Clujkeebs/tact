import Link from "next/link";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";

export const metadata = { title: "Generated templates retired", robots: {index:false, follow:true} };

export default function Retired() {
  return <>
    <SiteNav />
    <main id="main-content" tabIndex={-1} className="container-page py-20">
      <h1 className="text-h2">Generated templates have been retired</h1>
      <p className="my-6 max-w-xl text-muted">Existing Studio projects are still available. For new work, explore notes about real websites and prepare a handoff using your own brand.</p>
      <div className="flex flex-wrap gap-4">
        <Link href="/references" className="btn-primary">Browse design references</Link>
        <Link href="/studio" className="btn-ghost">Open Studio</Link>
      </div>
    </main>
    <SiteFooter />
  </>;
}
