import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { LeadForm } from "@/components/lead-form";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { TAP_TARGET } from "@/components/tap-target";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";
import { HELLO_EMAIL, X_URL } from "@/lib/support";

export const metadata: Metadata = metadataFor(PAGE_SEO.contact);

const crumbs = breadcrumbs([{ name: "Contact", path: "/contact" }]);

/** Questions a page already answers, faster than a reply can. */
const SOONER = [
  { href: "/docs#errors", label: "Error codes and limits", answer: "What an error your agent showed you means, and what to do." },
  { href: "/pricing#faq-heading", label: "Billing questions", answer: "How to cancel, get a refund or change plan." },
  { href: "/status", label: "Is Tact working right now?", answer: "Sign-in, billing and the tools, checked when you open the page." },
  { href: "/security", label: "Reporting a vulnerability", answer: "How your data is protected and what to send us." },
];

export default function ContactPage() {
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1} className="container-page pb-16 pt-4 lg:pb-20 lg:pt-10">
        <Breadcrumbs items={crumbs} />
        <div className="mt-6 grid gap-x-16 gap-y-10 lg:mt-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:grid-rows-[auto_1fr]">
          <div>
            <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">Talk to a person</h1>
            <p className="mt-4 max-w-[48ch] leading-relaxed text-muted">
              Account help, plans, partnerships or a security issue. A person replies by email within two
              working days.
            </p>
            <p className="mt-6 text-sm text-muted">Rather use your own mail app?</p>
            <a href={`mailto:${HELLO_EMAIL}`} className="inline-flex min-h-10 items-center text-lg text-ink link-underline">
              {HELLO_EMAIL}
            </a>
          </div>

          <section className="card p-5 sm:p-7 lg:row-span-2 lg:self-start" aria-labelledby="form-heading">
            <h2 id="form-heading" className="font-heading text-xl tracking-tight">
              Send a message
            </h2>
            <div className="mt-5">
              <LeadForm mode="contact" source="contact" />
            </div>
          </section>

          <section aria-labelledby="sooner-heading">
            <h2 id="sooner-heading" className="font-body text-sm font-medium text-ink">
              You may not need to wait
            </h2>
            <ul role="list" className="mt-3 divide-y divide-line/30 border-y border-line/30 text-sm leading-relaxed">
              {SOONER.map((item) => (
                <li key={item.href} className="py-2">
                  <Link href={item.href} className="inline-flex min-h-10 items-center text-ink link-underline">
                    {item.label}
                  </Link>
                  <p className="pb-1 text-muted">{item.answer}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-muted">
              Build notes are on{" "}
              <a href={X_URL} rel="me" className={`${TAP_TARGET} text-ink link-underline`}>
                Tact on X
              </a>
              .
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "Contact", path: "/contact" }])} />
    </>
  );
}
