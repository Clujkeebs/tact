import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { LeadForm } from "@/components/lead-form";
import { PageHero } from "@/components/page-hero";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";
import { supportEmail, X_HANDLE, X_URL } from "@/lib/support";

export const metadata: Metadata = metadataFor(PAGE_SEO.contact);

const crumbs = breadcrumbs([{ name: "Contact", path: "/contact" }]);

export default function ContactPage() {
  const email = supportEmail();
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <PageHero crumbs={crumbs} eyebrow="Contact" title="Talk to a person.">
          <p>Questions about the API, plans, a partnership or a security issue — write here and we reply within two working days.</p>
        </PageHero>
        <div className="container-page grid gap-10 py-12 lg:grid-cols-[minmax(0,1fr)_300px]">
          <section className="card p-6" aria-labelledby="form-heading">
            <h2 id="form-heading" className="font-heading text-xl tracking-tight">
              Send a message
            </h2>
            <div className="mt-5">
              <LeadForm mode="contact" source="contact" />
            </div>
          </section>
          <aside className="space-y-4">
            <div className="card p-5 text-sm">
              <p className="eyebrow">Email</p>
              <a href={`mailto:${email}`} className="mt-2 block text-ink link-underline">
                {email}
              </a>
            </div>
            <div className="card p-5 text-sm">
              <p className="eyebrow">On X</p>
              <a href={X_URL} rel="me" className="mt-2 block text-ink link-underline">
                @{X_HANDLE}
              </a>
              <p className="mt-2 text-muted">The maker posts build notes there and answers replies.</p>
            </div>
            <div className="card p-5 text-sm text-muted">
              <p className="eyebrow">Faster answers</p>
              <ul className="mt-3 space-y-2">
                <li>
                  <Link href="/docs#errors" className="text-ink link-underline">
                    Error codes and limits
                  </Link>
                </li>
                <li>
                  <Link href="/status" className="text-ink link-underline">
                    Deployment status
                  </Link>
                </li>
                <li>
                  <Link href="/security" className="text-ink link-underline">
                    Reporting a vulnerability
                  </Link>
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "Contact", path: "/contact" }])} />
    </>
  );
}
