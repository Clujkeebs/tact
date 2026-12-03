import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { PricingCards } from "@/components/pricing-cards";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { loadCurrentAccount } from "@/lib/account";
import { getSessionUser } from "@/lib/auth/server";
import { stripeReadiness } from "@/lib/env";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";
import type { Plan } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = metadataFor(PAGE_SEO.pricing);

const BILLING_FAQ = [
  {
    q: "What happens at the limit?",
    a: "The tool returns HTTP 429 with code usage_limit_exceeded. The message carries the reset date and, when a higher plan exists, the recommended plan, its monthly price and a direct upgrade URL. Agents are instructed to relay it. Builder is the top self-serve plan, so its message points to support instead. We never silently charge an overage.",
  },
  {
    q: "Do cache hits count?",
    a: "No. Repeat calls with the same inputs are served from cache, logged for your dashboard, and cost zero quota. That is why 50 free calls stretch further than they sound.",
  },
  {
    q: "Can I change plans later?",
    a: "Yes. Upgrades are prorated and take effect immediately on your existing subscription — no second subscription and no Checkout screen. Downgrades and cancellation go through the customer portal on your dashboard and apply at the end of the billing period.",
  },
  {
    q: "Is there an annual option?",
    a: "Not yet. Monthly keeps the commitment low while the toolkit is growing. Annual billing with two months free is on the roadmap.",
  },
  {
    q: "Do you offer a team plan?",
    a: "Builder covers most teams: 10,000 calls and priority support. For more than that, email support and we will size something.",
  },
];

export default async function PricingPage() {
  const user = await getSessionUser();
  // Pricing is public: without a signed-in user there is no account to load,
  // so a missing database must not take the page down.
  const account = user ? await loadCurrentAccount(user) : null;
  const currentPlan: Plan | undefined = account?.plan;
  const stripe = stripeReadiness();
  const billingEnabled = stripe.ready;

  return (
    <>
      <SiteNav />
      <main>
        <section className="relative overflow-hidden border-b border-line/30">
          <div className="grid-bg absolute inset-0 opacity-20" aria-hidden="true" />
          <div className="container-page relative py-16 text-center lg:py-20">
            <div className="mb-10 text-left">
              <Breadcrumbs items={breadcrumbs([{ name: "Pricing", path: "/pricing" }])} />
            </div>
            <p className="eyebrow">Pricing</p>
            <h1 className="mx-auto mt-3 max-w-3xl font-heading text-4xl font-semibold tracking-tight sm:text-5xl">
              Pay for calls. Not seats, not plans you outgrow.
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-muted">
              Every plan includes every tool over REST and MCP. Cache hits are free. Limits are enforced per account
              and explained inside the response your agent sees.
            </p>
          </div>
        </section>

        <section className="py-14">
          <div className="container-page">
            {!billingEnabled ? (
              <div className="mb-6 rounded-xl border border-warning/40 bg-warning/5 px-4 py-3 text-sm text-muted">
                <span className="font-medium text-ink">Billing is not fully configured on this deployment.</span>{" "}
                {stripe.configured ? (
                  <>
                    Missing <code className="font-mono text-ink">{stripe.missing.join(", ")}</code>.
                  </>
                ) : (
                  <>
                    Add <code className="font-mono text-ink">STRIPE_SECRET_KEY</code>,{" "}
                    <code className="font-mono text-ink">STRIPE_WEBHOOK_SECRET</code>,{" "}
                    <code className="font-mono text-ink">STRIPE_PRICE_PRO</code> and{" "}
                    <code className="font-mono text-ink">STRIPE_PRICE_BUILDER</code> to enable checkout.
                  </>
                )}
              </div>
            ) : null}

            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow">Plans</p>
                <h2 className="mt-2 font-heading text-2xl font-semibold tracking-tight">
                  Three plans, the same tools.
                </h2>
              </div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-muted">
                USD · monthly · cancel anytime
              </p>
            </div>

            <PricingCards currentPlan={currentPlan} billingEnabled={billingEnabled} />

            <div className="mt-10 grid gap-6 border-t border-line/30 pt-10 lg:grid-cols-3">
              <div>
                <p className="eyebrow">Unit economics</p>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  Deterministic tools run on curated datasets without a model call. Only{" "}
                  <code className="font-mono text-ink">optimize_copy</code> uses Claude, and its output is cached for a
                  week.
                </p>
              </div>
              <div>
                <p className="eyebrow">Limits are explicit</p>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  Per-minute rate limits stop runaway loops; monthly quotas stop surprise bills. Both are returned in
                  headers and in the JSON envelope.
                </p>
              </div>
              <div>
                <p className="eyebrow">Cancel anytime</p>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  The Stripe customer portal opens from your dashboard. No email required, no retention maze.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-line/30 py-16">
          <div className="container-page grid gap-10 lg:grid-cols-[0.7fr_1.3fr]">
            <div>
              <p className="eyebrow">Billing questions</p>
              <h2 className="mt-3 font-heading text-2xl font-semibold tracking-tight">
                The parts people ask about before paying.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Still unclear?{" "}
                <Link href="/docs#limits" className="text-ink link-underline">
                  Read the limits documentation
                </Link>
                .
              </p>
            </div>
            <div className="divide-y divide-line/30 border-y border-line/30">
              {BILLING_FAQ.map((item) => (
                <details key={item.q} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-sm font-medium text-ink">
                    {item.q}
                    <span className="mt-0.5 font-mono text-muted transition group-open:rotate-45" aria-hidden="true">
                      +
                    </span>
                  </summary>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "Pricing", path: "/pricing" }])} />
    </>
  );
}
