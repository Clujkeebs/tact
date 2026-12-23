import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { HomeLink, NAV_GROUPS, NAV_LINKS, SiteNav } from "@/components/site-nav";
import { HELLO_EMAIL } from "@/lib/support";

export const metadata = {
  title: "Page not found",
  description: "That URL does not exist. The docs, blog and pricing pages are one click away.",
  robots: { index: false, follow: false },
};

// Where a visitor who missed most often wants to be, in the header's own
// names and words, plus the one place that says whether the site is up.
const WANTED = ["/go", "/demos", "/skills", "/pricing", "/blog"];
const SITE_MAP = [...NAV_GROUPS.flatMap((group) => group.items), ...NAV_LINKS];
const PLACES: { href: string; label: string; blurb: string; fullLoad?: boolean }[] = [
  ...WANTED.flatMap((href) => SITE_MAP.filter((item) => item.href === href)),
  { href: "/status", label: "Status", blurb: "See whether the site and the API are up" },
];

export default function NotFound() {
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1} className="relative overflow-hidden">
        <div className="grid-bg absolute inset-0 opacity-25" aria-hidden="true" />
        <div className="container-page relative grid gap-x-16 gap-y-12 py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:py-24">
          <div>
            <p className="flex items-center gap-3 text-sm text-muted">
              <span className="chip border-accent/50 text-accent">404</span>
              Page not found
            </p>
            <h1 className="type-h1 mt-5 max-w-[16ch]">This page never made it to production.</h1>
            <p className="type-lead mt-5 max-w-[46ch]">
              The address is wrong, the page moved, or it was never built. Your account, API keys and quota are
              untouched.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <HomeLink className="btn-primary">Back home</HomeLink>
              <Link href="/docs" className="btn-ghost">
                Read the docs
              </Link>
            </div>
          </div>

          <nav aria-labelledby="not-found-places" className="lg:pt-2">
            <h2 id="not-found-places" className="type-h4">
              Or go straight to
            </h2>
            <ul className="rule-list mt-4">
              {PLACES.map((place) => {
                const Target = place.fullLoad ? "a" : Link;
                return (
                  <li key={place.href} className="relative grid grid-cols-[6.5rem_minmax(0,1fr)] items-baseline gap-x-4 transition-colors hover:bg-surface/60">
                    <Target href={place.href} aria-describedby={`place-${place.label}`} className="stretch-link text-sm font-medium text-ink">
                      {place.label}
                    </Target>
                    <span id={`place-${place.label}`} className="text-sm leading-snug text-muted">
                      {place.blurb}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-5 text-sm leading-relaxed text-muted">
              Did a link on this site bring you here? Tell us which one at{" "}
              <a href={`mailto:${HELLO_EMAIL}?subject=Broken%20link`} className="link-underline text-ink">
                {HELLO_EMAIL}
              </a>{" "}
              and we will fix it.
            </p>
          </nav>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
