import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { LeadForm } from "@/components/lead-form";
import { PricingCards } from "@/components/pricing-cards";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { loadCurrentAccount } from "@/lib/account";
import { getSessionUser } from "@/lib/auth/server";
import { stripeReadiness } from "@/lib/env";
import { isPlan, PLANS, PLAN_ORDER } from "@/lib/plans";
import { supportEmail } from "@/lib/support";
import { breadcrumbSchema, breadcrumbs, faqSchema, metadataFor, PAGE_SEO, pricingSchema } from "@/lib/seo";
import type { Plan } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = metadataFor(PAGE_SEO.pricing);

const BILLING_FAQ = [
  {
    q: "What counts as a call?",
    a: "A run is one call: the start call that opens a task. Each design tool call is one call too. The rest is free: finish, setup, saved skills, memory, skill lookups and mission steps.",
  },
  {
    q: "What happens at the limit?",
    a: "A start call still returns your rules, permissions and known traps, so your agent keeps working your way. The plan, skills and routing wait for the next month or an upgrade. A design tool call is refused with the code usage_limit_exceeded (HTTP 429 over REST). Both carry the reset date and, when a higher plan exists, its monthly price and a direct upgrade link for your agent to pass on. Builder is the top self-serve plan, so its message points to support instead. There is no overage charge.",
  },
  {
    q: "Do cache hits count?",
    a: "No. A design tool call that repeats the same inputs is served from cache, logged for your dashboard, and uses no quota.",
  },
  {
    q: "Can I change plans later?",
    a: "Yes. Upgrades are prorated and take effect immediately on your existing subscription. There is no second subscription and no Checkout screen. Downgrades and cancellation go through the customer portal on your dashboard and apply at the end of the billing period.",
  },
  {
    q: "Can I self-host instead?",
    a: "Yes, for free. Tact is source-available under the Functional Source License: run it for yourself, your company or your clients, with TACT_UNMETERED=true to lift the call limit. The one thing the licence rules out is offering it as a competing hosted service. The hosted plans add a skill ranking that learns from every account's outcomes, and there is nothing to run or update.",
  },
  {
    q: "Is there an annual option?",
    a: "Not yet. Monthly keeps the commitment low while the toolkit is growing. Annual billing with two months free is on the roadmap.",
  },
  {
    q: "Do you offer a team plan?",
    a: `Not as a separate plan. Builder is the largest self-serve plan: ${PLANS.builder.callsPerMonth.toLocaleString("en-US")} calls a month and priority support. For more than that, email support and we will size something.`,
  },
];

/** First value of a query parameter that may repeat. */
function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{
    checkout?: string | string[];
    buy?: string | string[];
    plan?: string | string[];
  }>;
}) {
  const query = await searchParams;
  const user = await getSessionUser();
  // Pricing is public: without a signed-in user there is no account to load,
  // so a missing database must not take the page down.
  const account = user ? await loadCurrentAccount(user) : null;
  const currentPlan: Plan | undefined = account?.plan;
  const billingEnabled = stripeReadiness().ready;
  const email = supportEmail();

  const cancelled = first(query.checkout) === "cancelled";
  // Upgrade links carry ?buy=<plan>; ?plan=<plan> is the older spelling and still works.
  // The plan button opens checkout for it. This page only explains the case where it cannot.
  const asked = first(query.buy) ?? first(query.plan);
  const requested: Plan | null = isPlan(asked) && asked !== "free" ? asked : null;
  const alreadyCovered =
    requested !== null && currentPlan !== undefined && PLAN_ORDER.indexOf(currentPlan) >= PLAN_ORDER.indexOf(requested);

  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <section className="relative overflow-hidden border-b border-line/30">
          <div className="grid-bg absolute inset-0 opacity-20" aria-hidden="true" />
          <div className="container-page relative py-16 text-center lg:py-20">
            <div className="mb-10 text-left">
              <Breadcrumbs items={breadcrumbs([{ name: "Pricing", path: "/pricing" }])} />
            </div>
            <h1 className="mx-auto max-w-3xl font-heading text-4xl tracking-tight sm:text-5xl">
              Pay for calls, not seats.
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-muted">
              A run is one call. So is each design tool call. <code className="font-mono text-[0.92em] text-ink">finish</code>,{" "}
              <code className="font-mono text-[0.92em] text-ink">setup</code> and saved skills are free.
            </p>
          </div>
        </section>

        <section className="py-14">
          <div className="container-page">
            {cancelled ? (
              <p role="status" className="mb-6 rounded-card border border-line/40 px-4 py-3 text-sm text-muted">
                Checkout was cancelled. Nothing was charged.
              </p>
            ) : null}

            {alreadyCovered && currentPlan ? (
              <p role="status" className="mb-6 rounded-card border border-line/40 px-4 py-3 text-sm text-muted">
                You are already on {PLANS[currentPlan].name}.{" "}
                <Link href="/dashboard" className="text-ink link-underline">
                  Manage your plan from the dashboard
                </Link>
                .
              </p>
            ) : null}

            {!billingEnabled ? (
              <div id="waitlist" className="mb-6 scroll-mt-24 rounded-card border border-accent/40 bg-accent/5 p-5">
                <p className="font-heading text-xl tracking-tight text-ink">Paid plans open soon.</p>
                <p className="mt-1 text-sm text-muted">
                  The free plan works today. Join the waitlist for Pro or Builder and we&apos;ll email you once, when
                  checkout opens. Nothing can be charged until then.
                </p>
                <div className="mt-4">
                  <LeadForm mode="waitlist" source="pricing" compact />
                </div>
              </div>
            ) : null}

            <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
              <h2 className="font-heading text-2xl tracking-tight">Three plans, the same tools.</h2>
              <p className="text-sm text-muted">Prices in USD, billed monthly. Cancel any time.</p>
            </div>

            <PricingCards currentPlan={currentPlan} billingEnabled={billingEnabled} />

            <div
              id="self-host"
              className="mt-6 flex scroll-mt-24 flex-wrap items-center justify-between gap-4 rounded-card border border-line/40 px-5 py-4"
            >
              <div className="max-w-2xl">
                <p className="font-heading text-lg tracking-tight text-ink">Self-host it for free.</p>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  Tact is source-available. Run your own copy with no call limit: same tools, rules, memory and lessons.
                  The hosted plans add a skill ranking that learns from every account, and nothing to run.
                </p>
              </div>
              <a
                href="https://github.com/Clujkeebs/tact/blob/main/SELF_HOSTING.md"
                className="text-sm text-ink link-underline"
              >
                Self-hosting guide
              </a>
            </div>

            <div className="mt-10 grid gap-x-10 gap-y-6 border-t border-line/30 pt-10 lg:grid-cols-3">
              <div>
                <h3 className="font-body text-sm font-medium text-ink">What a call buys</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  One <code className="font-mono text-ink">start</code> call returns the whole run: the rules and
                  lessons that apply, what to use from your own setup, a plan with checks, and what done means.
                  Reporting back with <code className="font-mono text-ink">finish</code> costs nothing.
                </p>
              </div>
              <div>
                <h3 className="font-body text-sm font-medium text-ink">Limits are explicit</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  Per-minute rate limits stop runaway loops. Monthly quotas stop surprise bills. Both come back in the
                  response your agent reads, so it can explain a limit instead of failing without a word.
                </p>
              </div>
              <div>
                <h3 className="font-body text-sm font-medium text-ink">Cancel any time</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  The Stripe customer portal opens from your dashboard. No email to send, nothing to argue with.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-line/30 py-16">
          <div className="container-page grid gap-10 lg:grid-cols-[0.7fr_1.3fr]">
            <div>
              <h2 className="font-heading text-2xl tracking-tight">Billing questions</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                The exact numbers for every plan are in the{" "}
                <Link href="/docs#limits" className="text-ink link-underline">
                  limits documentation
                </Link>
                .
              </p>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Billing questions, invoices and refunds:{" "}
                <a href={`mailto:${email}`} className="text-ink link-underline">
                  {email}
                </a>
                . See the{" "}
                <Link href="/terms" className="text-ink link-underline">
                  terms
                </Link>{" "}
                for cancellation and refunds.
              </p>
            </div>
            <div className="divide-y divide-line/30 border-y border-line/30">
              {BILLING_FAQ.map((item) => (
                <details key={item.q} className="group">
                  {/* The padding is on the summary, so the whole row opens the answer. */}
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-4 py-4 text-sm font-medium text-ink">
                    {item.q}
                    <span className="mt-0.5 font-mono text-muted transition group-open:rotate-45" aria-hidden="true">
                      +
                    </span>
                  </summary>
                  <p className="-mt-2 pb-4 text-sm leading-relaxed text-muted">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "Pricing", path: "/pricing" }])} />
      <JsonLd data={pricingSchema()} />
      <JsonLd data={faqSchema(BILLING_FAQ)} />
    </>
  );
}
