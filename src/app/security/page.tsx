import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { PageHero } from "@/components/page-hero";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";
import { supportEmail } from "@/lib/support";

export const metadata: Metadata = metadataFor(PAGE_SEO.security);

const crumbs = breadcrumbs([{ name: "Security", path: "/security" }]);

const PRACTICES = [
  ["API keys", "Keys are shown once. Only an HMAC digest with a server-side pepper is stored, so a database copy cannot be replayed as keys. Rotation revokes the old key immediately."],
  ["Passwords and sessions", "Passwords are stored as scrypt digests. Sessions are signed, HTTP-only cookies; mutations require a same-origin request."],
  ["Least privilege in the database", "Row-level security is on for every table. Anonymous visitors have no access, and the server scopes every query to the signed-in account."],
  ["What your agent sends", "Memories, the setup, the run log and saved skills are stored per account and only ever returned to that account. Text from an agent is treated as data: control characters are stripped, lengths are capped, and it is echoed back, never run as an instruction."],
  ["Fetching URLs you send", "The tools that fetch a URL (audit_page, verify_fix, remix_site and check_sources) fetch public pages only: private and loopback addresses are refused, redirects are re-checked, and size and time are capped."],
  ["Limits", "Every key has a per-minute request limit and a monthly quota; public endpoints are limited per address."],
  ["Transport and headers", "HTTPS only, with HSTS, a frame-ancestors policy, nosniff and a strict referrer policy on every response."],
  ["Your content", "Inputs are cached by hash so repeats are free. We do not train models on your content; copy briefs go to Claude only when you call optimize_copy."],
];

export default function SecurityPage() {
  const email = supportEmail();
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <PageHero crumbs={crumbs} title="How Tact protects keys, accounts and data.">
          <p>What we do today, stated plainly, and how to tell us if you find a problem.</p>
        </PageHero>
        <div className="container-page grid gap-10 py-12 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-6">
            {PRACTICES.map(([title, body]) => (
              <section key={title} className="border-t border-line/30 pt-5">
                <h2 className="font-heading text-lg tracking-tight">{title}</h2>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">{body}</p>
              </section>
            ))}
          </div>
          <aside className="space-y-4">
            <div className="card p-5 text-sm text-muted">
              <p className="eyebrow">Report a vulnerability</p>
              <p className="mt-2">
                Email{" "}
                <a href={`mailto:${email}?subject=${encodeURIComponent("Security report")}`} className="text-ink link-underline">
                  {email}
                </a>{" "}
                or use the{" "}
                <Link href="/contact" className="text-ink link-underline">
                  contact form
                </Link>{" "}
                with the topic “Security report”. Please give us a reasonable time to fix an issue before disclosing it,
                and do not access other people&apos;s data while testing.
              </p>
            </div>
            <div className="card p-5 text-sm">
              <p className="eyebrow">Related</p>
              <ul className="mt-3 space-y-2">
                <li>
                  <Link href="/privacy" className="text-ink link-underline">
                    Privacy and cookies
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="text-ink link-underline">
                    Terms of service
                  </Link>
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "Security", path: "/security" }])} />
    </>
  );
}
