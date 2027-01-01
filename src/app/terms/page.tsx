import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { OfferTerms } from "@/components/offer-terms";
import { effectiveDate, growthState } from "@/lib/growth/offer";
import { PLANS, TRIAL_DAYS, TRIAL_PLAN, trialIsLive } from "@/lib/plans";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";
import { supportEmail } from "@/lib/support";

export const metadata: Metadata = metadataFor(PAGE_SEO.terms);

/** Made at every request: a kept copy would go to the first visitor after an offer starts, without its terms. */
export const dynamic = "force-dynamic";

const crumbs = breadcrumbs([{ name: "Terms", path: "/terms" }]);

const SECTIONS = [
  "The service",
  "Accounts and API keys",
  "Plans, billing and renewal",
  "Cancellation and refunds",
  "Acceptable use",
  "Availability",
  "Your content and our output",
  "Liability",
  "Ending access",
  "Changes",
];

export default function TermsPage() {
  const email = supportEmail();
  const free = PLANS.free;
  // While the invite offer is off the page is as it was.
  const offer = growthState();
  const pro = PLANS.pro;
  const builder = PLANS.builder;

  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <section className="relative overflow-hidden border-b border-line/30">
          <div className="grid-bg absolute inset-0 opacity-20" aria-hidden="true" />
          <div className="container-page relative py-12 lg:py-16">
            <Breadcrumbs items={crumbs} />
            <div className="mt-8 max-w-3xl">
              <p className="eyebrow">Terms</p>
              <h1 className="mt-3 font-heading text-4xl tracking-tight sm:text-5xl">
                Terms of service, billing and refunds.
              </h1>
              <p className="mt-4 text-lg leading-relaxed text-muted">
                The short version: pay monthly, cancel whenever you like, cache hits are free, and if a charge is wrong
                we fix it.
              </p>
              <p className="mt-4 font-mono text-[10.5px] uppercase tracking-wide text-muted">
                Effective {effectiveDate("2026-12-05")}
              </p>
            </div>
          </div>
        </section>

        <div className="container-page grid gap-12 py-12 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="prose-tact min-w-0 max-w-3xl">
            <h2>1. The service</h2>
            <p>
              Tact is a manager for coding agents, served over MCP and REST. It returns structured JSON: the plan for a
              task, your saved rules and lessons, and design decisions such as type, colour, layout, copy and page audits. The operator of the deployment you
              are using is the party you are contracting with; questions about these terms go to{" "}
              <a href={`mailto:${email}`} className="text-ink link-underline">
                {email}
              </a>
              .
            </p>
            <p>
              Output is guidance for building software. It is not legal, medical or financial advice, and it is not a
              guarantee of any commercial result. You decide what ships.
            </p>

            <h2>2. Accounts and API keys</h2>
            <ul>
              <li>An account needs only an email address and a password. You can also start as a guest with no email. A guest account opens only in the browser that made it until you add one, and we cannot recover it for you. One account per person or team.</li>
              <li>
                API keys are shown once and stored only as a hash. You are responsible for keeping your key secret and
                for every request made with it. Rotate a key from the dashboard the moment it may have leaked.
              </li>
              <li>You must be old enough to enter a contract where you live, and at least 16.</li>
            </ul>

            <h2>3. Plans, billing and renewal</h2>
            <p>
              The free plan includes {free.callsPerMonth} calls a month and needs no card.{" "}
              {trialIsLive()
                ? `Accounts without a paid plan first have ${TRIAL_DAYS} days with every tool and up to ${PLANS[TRIAL_PLAN].callsPerMonth.toLocaleString("en-US")} calls a month. The trial needs no card and never turns into a charge. ${pro.name}, for accounts that already have it, is $`
                : `${pro.name} is $`}
              {pro.priceMonthly}/month for {pro.callsPerMonth.toLocaleString("en-US")} calls. {builder.name} is $
              {builder.priceMonthly}/month for {builder.callsPerMonth.toLocaleString("en-US")} calls. Every plan
              includes every tool over both REST and MCP.
            </p>
            <ul>
              <li>
                Paid plans are monthly subscriptions billed in US dollars through Stripe, renewing automatically on the
                same date each month until cancelled. Prices exclude any tax we are required to add.
              </li>
              <li>
                Calling beyond your monthly quota does not create a charge. Metered calls are refused with HTTP 429, and
                start returns your rules without a plan, until the month resets or you upgrade. We never bill overages.
              </li>
              <li>
                Cache hits are free and still appear in your dashboard. A call is billable only when it produces new
                output.
              </li>
              <li>
                Upgrades are prorated and take effect immediately on the existing subscription. Downgrades apply at the
                end of the paid period.
              </li>
            </ul>

            {offer === "off" ? null : <OfferTerms ended={offer === "closed"} />}

            <h2>4. Cancellation and refunds</h2>
            <p>
              You can cancel at any time from <strong className="text-ink">Manage billing</strong> in your dashboard,
              which opens the Stripe customer portal. No email, no retention call. Access continues to the end of the
              period you have already paid for, and the subscription does not renew.
            </p>
            <p>
              <strong className="text-ink">Refunds.</strong> If a charge is wrong, duplicated, or the service did not
              work for you, email{" "}
              <a href={`mailto:${email}?subject=${encodeURIComponent("Refund request")}`} className="text-ink link-underline">
                {email}
              </a>{" "}
              within 14 days of the charge and we refund that period in full. Refunds go back to the original payment
              method. After 14 days, or after a period in which the service was used substantially, we refund at our
              discretion, and we always honour the refund rights your local consumer law gives you.
            </p>
            <p>
              If we suspend or end your access for a reason other than your breach of these terms, we refund the unused
              part of the current period.
            </p>

            <h2>5. Acceptable use</h2>
            <p>Do not use the service to:</p>
            <ul>
              <li>break the law, infringe someone&apos;s rights, or build something designed to harm people;</li>
              <li>
                attack or overload the service, probe it for vulnerabilities without written permission, or work around
                quotas, rate limits or authentication;
              </li>
              <li>
                resell the raw API as a competing general-purpose design API, or present its output as your own
                measurement of a page you did not audit;
              </li>
              <li>
                audit pages you do not have permission to fetch, or use <code>audit_page</code> to scan private
                networks.
              </li>
            </ul>
            <p>
              Rate limits are {free.rateLimitPerMinute}/minute on Free, {pro.rateLimitPerMinute}/minute on {pro.name} and{" "}
              {builder.rateLimitPerMinute}/minute on {builder.name}. Automated abuse is grounds for suspension.
            </p>

            <h2>6. Availability</h2>
            <p>
              Self-serve plans are provided on a best-effort basis with no uptime guarantee. Planned work and incidents
              are reported on the{" "}
              <Link href="/status" className="text-ink link-underline">
                status page
              </Link>
              . Enterprise commitments are available by email if your product depends on the API.
            </p>

            <h2>7. Your content and our output</h2>
            <ul>
              <li>
                You keep ownership of the briefs, HTML and copy you send. You grant us only the licence needed to run
                the request and to cache its result.
              </li>
              <li>
                You may use tool output commercially in your own products, including client work. We keep the service,
                the curated datasets and the tool definitions.
              </li>
              <li>
                A cache key is derived from your input; cached output is returned to the same input, which is why repeat
                calls are free.
              </li>
            </ul>

            <h2>8. Liability</h2>
            <p>
              The service is provided &quot;as is&quot;. To the extent the law allows, we exclude implied warranties of
              merchantability, fitness for a particular purpose and non-infringement, and we are not liable for lost
              profits, lost data or indirect or consequential loss. Our total liability for any claim is limited to the
              greater of the amount you paid us in the three months before the claim and $50. Nothing here limits
              liability that cannot be limited by law.
            </p>

            <h2>9. Ending access</h2>
            <p>
              You may stop using the service and delete your account at any time by emailing{" "}
              <a href={`mailto:${email}?subject=${encodeURIComponent("Delete my account")}`} className="text-ink link-underline">
                {email}
              </a>
              ; keys, subscription and usage rows are removed as described in the{" "}
              <Link href="/privacy" className="text-ink link-underline">
                privacy policy
              </Link>
              . We may suspend or end access for a material breach of these terms, non-payment, or a legal requirement,
              and where it is reasonable we tell you why first.
            </p>

            <h2>10. Changes</h2>
            <p>
              If these terms change materially, the effective date above changes and signed-in users see a notice in the
              dashboard before the change applies to their next renewal. Continuing to use the service after that means
              you accept the updated terms.
            </p>

            <p className="not-prose mt-10 rounded-card border border-line/40 bg-surface/60 p-4 text-sm leading-relaxed text-muted">
              This page describes the commercial terms of the software. Before charging at scale, the operator should
              have it reviewed for the jurisdictions it sells into and add the legal entity name, registered address and
              governing jurisdiction. Prices and plan quotas are read from the plan registry, so they cannot drift from
              what the API enforces.
            </p>
          </div>

          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="border-t border-line/30 pt-5">
              <p className="eyebrow">On this page</p>
              <ol className="mt-3 space-y-2 text-sm text-muted">
                {SECTIONS.map((section, index) => (
                  <li key={section}>
                    {index + 1}. {section}
                  </li>
                ))}
              </ol>
            </div>
            <div className="mt-8 border-t border-line/30 pt-5">
              <p className="eyebrow">Billing help</p>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Charges, invoices and refunds:{" "}
                <a href={`mailto:${email}`} className="text-ink link-underline">
                  {email}
                </a>
                .
              </p>
            </div>
            <div className="mt-8 border-t border-line/30 pt-5">
              <p className="eyebrow">Related</p>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <Link href="/privacy" className="text-muted transition hover:text-ink">
                    Privacy policy
                  </Link>
                </li>
                <li>
                  <Link href="/pricing" className="text-muted transition hover:text-ink">
                    Pricing
                  </Link>
                </li>
                <li>
                  <Link href="/docs" className="text-muted transition hover:text-ink">
                    API documentation
                  </Link>
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "Terms", path: "/terms" }])} />
    </>
  );
}
