import { X_PIXEL_ENABLED } from "@/lib/x-pixel-config";
import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";
import { supportEmail } from "@/lib/support";

export const metadata: Metadata = metadataFor(PAGE_SEO.privacy);

const crumbs = breadcrumbs([{ name: "Privacy", path: "/privacy" }]);

const X_PIXEL_COOKIE = {
  name: "_twclid, personalization_id (X)",
  purpose:
    "Only after you allow analytics: set by the X (Twitter) ads pixel so X can credit a signup or upgrade to the X ad you clicked. Governed by X's privacy policy.",
  life: "Up to 2 years (set by X)",
  kind: "Advertising",
};

const COOKIES = [
  {
    name: "tact_session",
    purpose: "Keeps you signed in to the dashboard.",
    life: "30 days",
    kind: "Essential",
  },
  {
    name: "tact_analytics_consent",
    purpose: "Remembers whether you allowed product analytics.",
    life: "180 days",
    kind: "Preference",
  },
  {
    name: "tact_acq",
    purpose:
      "Only after you allow analytics, remembers the campaign that first brought you here so a signup can be credited to the right ad. Campaign labels only — no identifier.",
    life: "30 days",
    kind: "Measurement",
  },
  ...(X_PIXEL_ENABLED ? [X_PIXEL_COOKIE] : []),
];

export default function PrivacyPage() {
  const email = supportEmail();
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <section className="relative overflow-hidden border-b border-line/30">
          <div className="grid-bg absolute inset-0 opacity-20" aria-hidden="true" />
          <div className="container-page relative py-12 lg:py-16">
            <Breadcrumbs items={crumbs} />
            <div className="mt-8 max-w-3xl">
              <p className="eyebrow">Privacy</p>
              <h1 className="mt-3 font-heading text-4xl tracking-tight sm:text-5xl">
                Privacy, cookies and analytics consent.
              </h1>
              <p className="mt-4 text-lg leading-relaxed text-muted">
                The short version: the API needs an email, a key digest and usage counts. One first-party cookie
                records which campaign first brought you here. Analytics is four product events, first-party, and off
                until you allow it.
              </p>
              <p className="mt-4 font-mono text-[10.5px] uppercase tracking-wide text-muted">
                Effective 7 December 2026
              </p>
            </div>
          </div>
        </section>

        <div className="container-page grid gap-12 py-12 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="prose-tact min-w-0 max-w-3xl">
            <h2>Who operates this deployment</h2>
            <p>
              Tact is a design and conversion intelligence API. The operator of the deployment you are using is the
              data controller for account and usage data. Privacy questions and deletion requests go to{" "}
              <a href={`mailto:${email}`} className="text-ink link-underline">
                {email}
              </a>
              .
            </p>

            <h2>What we collect</h2>
            <ul>
              <li>
                <strong className="text-ink">Account data.</strong> Your email address, the date the account was
                created and your plan. If you pay, Stripe is the processor and we store the Stripe customer and
                subscription identifiers — never card details.
              </li>
              <li>
                <strong className="text-ink">Campaign attribution.</strong> When a link carries campaign labels (or
                you arrive from another site), we store which campaign first brought you here: the source, medium and
                campaign labels, the referring site&apos;s host and the landing path. There is no identifier, it is not
                used for cross-site tracking, it is never shared with an advertising network, and it is cleared when
                you delete your account.
              </li>
              <li>
                <strong className="text-ink">API keys.</strong> Only an HMAC-SHA256 digest, a short prefix and the
                last four characters. The plaintext key is shown once and never stored.
              </li>
              <li>
                <strong className="text-ink">Usage data.</strong> One row per tool call: tool name, latency, token
                counts, whether it was a cache hit, whether it was billable, and the month. This is what the quota and
                your dashboard are built from.
              </li>
              <li>
                <strong className="text-ink">Analytics events.</strong> Only after consent: signup, first API call,
                upgrade click and upgrade success. Event rows contain an event name, your account id (if signed in),
                and a small set of product properties such as the tool or plan. They do not contain the content you
                send to a tool, and we do not store your IP address with them.
              </li>
              <li>
                <strong className="text-ink">Tool input.</strong> Inputs are hashed to build a cache key. The cache
                stores tool output, not your raw request. Copy briefs are sent to Anthropic only when you call
                optimize_copy and an API key is configured.
              </li>
              <li>
                <strong className="text-ink">Saved prompts.</strong> Prompts you save in the dashboard are stored with
                your account so your agent can use them; you can delete them at any time.
              </li>
              <li>
                <strong className="text-ink">Checkpoints.</strong> When your agent calls save_checkpoint, the job state it
                sends (goal, progress, decisions, next steps, file paths and notes) is stored with your account for 30
                days so it can resume later. load_checkpoint with forget removes one, and deleting your account removes
                them all.
              </li>
              <li>
                <strong className="text-ink">Connected apps.</strong> When you approve an app through sign-in, we store
                the app&apos;s name, when you connected it and a hashed refresh token, so the app can keep calling Tact
                as you. The app never receives your password or API keys. Disconnecting it on the dashboard, or
                deleting your account, ends its access immediately.
              </li>
              <li>
                <strong className="text-ink">Memory.</strong> When your agent calls remember, the sentence it sends (a
                rule, preference, tool choice, brand fact, permission or lesson) is stored with your account so future
                sessions start with it. When a mission step is reported failed or blocked, the one-line reason is saved
                as a lesson. Memories are private to your account, never used across accounts, and kept for a year
                after the last change. The forget tool removes one or all, and deleting your account removes them all.
              </li>
              <li>
                <strong className="text-ink">Waitlist and contact forms.</strong> If you join the paid-plan waitlist we
                store your email and the plan you chose, and email you once when checkout opens. If you write to us we
                store your name, email, topic and message to reply. Neither is used for marketing lists.
              </li>
            </ul>

            <h2>Cookies</h2>
            <p>
              We set up to three first-party cookies. The campaign cookie exists only after you allow analytics.
              {X_PIXEL_ENABLED
                ? " If you allow analytics, we also load the X (Twitter) ads pixel, which sets X's own advertising cookies (listed below) and tells X when you sign up or upgrade so we can measure our X ads. Declining loads nothing from X."
                : " There are no third-party, cross-site or advertising cookies, and no cookie from another domain."}
            </p>
            <div
              role="region"
              tabIndex={0}
              aria-label="Cookies used by Tact"
              className="not-prose my-5 overflow-x-auto rounded-card border border-line/40"
            >
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-surface/60 font-mono text-[10px] uppercase tracking-wide text-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-normal">
                      Cookie
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-normal">
                      Purpose
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-normal">
                      Life
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-normal">
                      Type
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {COOKIES.map((cookie) => (
                    <tr key={cookie.name} className="border-t border-line/30 align-top">
                      <td className="px-3 py-2.5 font-mono text-[11.5px] text-ink">{cookie.name}</td>
                      <td className="px-3 py-2.5 text-muted">{cookie.purpose}</td>
                      <td className="px-3 py-2.5 text-muted">{cookie.life}</td>
                      <td className="px-3 py-2.5 text-muted">{cookie.kind}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h2>Analytics, only after consent</h2>
            <p>
              The banner appears on your first visit. If you choose “Allow analytics”, the site records four
              first-party events so we can see where signup, activation and upgrades leak. If you choose “No thanks”,
              no events are sent or stored. Nothing is buffered before you decide.
            </p>
            <p>
              Consent is stored in the preference cookie for 180 days and, when you are signed in, on your account.
              The account flag exists because API calls from an agent carry no browser cookie; it lets those
              server-side events honour the same choice. Declining analytics does not change your quota, your key or
              any tool output.
            </p>
            <p>
              Campaign attribution uses the same consent. If you allow analytics, a first-party measurement cookie
              stores only the campaign labels on the link that brought you here — never an identifier or a browsing
              history — so a paid placement can be judged on signups rather than clicks.
              {X_PIXEL_ENABLED
                ? " The campaign cookie itself is not shared; the X pixel described above is the only advertising network that receives an event, and only with your consent."
                : " It is not shared with an advertising network."} If you decline, no attribution cookie is set, and an existing one is removed when
              you change your choice.
            </p>
            <p>
              You can change your mind at any time with{" "}
              <strong className="text-ink">Cookie settings</strong> in the footer. Choosing “No thanks” turns the
              events off from that point; it does not delete events already recorded.
            </p>

            <h2>Processors</h2>
            <ul>
              <li>
                <strong className="text-ink">Hosting and database.</strong> The deployment runs on Vercel, and
                accounts and usage live in Neon (Postgres). A self-hosted deployment may use Supabase (Postgres)
                instead.
              </li>
              <li>
                <strong className="text-ink">Stripe.</strong> Checkout, subscriptions, invoices and the customer
                portal. Stripe handles payment data under its own privacy terms.
              </li>
              <li>
                <strong className="text-ink">Anthropic.</strong> Receives the copy brief only when optimize_copy runs
                with a configured key.
              </li>
              <li>
                <strong className="text-ink">Google Fonts.</strong> The site self-hosts its own typefaces. The live demo
                on the home page loads a preview font stylesheet from Google Fonts only when you run it.
              </li>
            </ul>

            <h2>Retention</h2>
            <p>
              Account and usage data are kept while the account is active. Cache entries expire on their own — between
              one hour and 30 days depending on the tool. If an account is deleted, its keys, subscription record,
              usage rows, saved prompts, campaign attribution and any waitlist or contact entries under its email are
              removed. Analytics events are retained without the account link
              (the schema sets the user id to null), so aggregate funnel counts stay correct; they contain no email,
              key or tool input.
              Billing records may be retained where a legal or accounting obligation requires it.
            </p>

            <h2>Your choices and rights</h2>
            <ul>
              <li>Withdraw analytics consent at any time from the footer.</li>
              <li>Request a copy of your account data, or its deletion, by email.</li>
              <li>Rotate or revoke API keys from the dashboard at any time.</li>
              <li>
                Cancel a subscription from the Stripe customer portal; access continues to the end of the paid period.
              </li>
            </ul>

            <h2>Children</h2>
            <p>
              The API is a developer tool and is not directed at children under 16. We do not knowingly collect data
              from them.
            </p>

            <h2>Changes</h2>
            <p>
              If this policy changes materially, the effective date above changes and signed-in users see a notice in
              the dashboard. Continuing to use the API after a change means you accept the updated policy.
            </p>

            <p className="not-prose mt-10 rounded-card border border-line/40 bg-surface/60 p-4 text-sm leading-relaxed text-muted">
              This page describes how the software behaves. Before charging real customers, the operator should have
              it reviewed for the jurisdictions it sells into and add the legal entity name, registered address and
              governing jurisdiction. See <Link href="/docs" className="text-ink link-underline">the docs</Link> for
              the technical data model.
            </p>
          </div>

          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="border-t border-line/30 pt-5">
              <p className="eyebrow">On this page</p>
              <ul className="mt-3 space-y-2 text-sm text-muted">
                <li>What we collect</li>
                <li>Cookies</li>
                <li>Analytics consent</li>
                <li>Processors</li>
                <li>Retention</li>
                <li>Your rights</li>
              </ul>
            </div>
            <div className="mt-8 border-t border-line/30 pt-5">
              <p className="eyebrow">Related</p>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <Link href="/docs" className="text-muted transition hover:text-ink">
                    API documentation
                  </Link>
                </li>
                <li>
                  <Link href="/pricing" className="text-muted transition hover:text-ink">
                    Pricing
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="text-muted transition hover:text-ink">
                    Terms of service
                  </Link>
                </li>
                <li>
                  <Link href="/blog" className="text-muted transition hover:text-ink">
                    Blog
                  </Link>
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "Privacy", path: "/privacy" }])} />
    </>
  );
}
