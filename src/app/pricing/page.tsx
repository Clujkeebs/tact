import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { LeadForm } from "@/components/lead-form";
import { PlanComparison, PricingCards, type ComparisonExtraRow } from "@/components/pricing-cards";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { TAP_TARGET } from "@/components/tap-target";
import { loadCurrentAccount } from "@/lib/account";
import { getSessionUser } from "@/lib/auth/server";
import { appUrl, stripeReadiness } from "@/lib/env";
import { FoundingPanel } from "@/components/founding-panel";
import { formatLongDate } from "@/lib/format";
import { foundingLeft } from "@/lib/growth/account";
import { FOUNDING, growthOpen, INVITE } from "@/lib/growth/offer";
import { REALLY_USE } from "@/lib/growth/words";
import { forSale, isPlan, PLANS, PLAN_ORDER, plansShown, TRIAL_DAYS, TRIAL_PLAN, trialIsLive } from "@/lib/plans";
import { MAX_REWARDED, REFERRAL_BONUS } from "@/lib/referrals";
import { getStore } from "@/lib/store";
import { supportEmail } from "@/lib/support";
import { breadcrumbSchema, breadcrumbs, faqSchema, metadataFor, PAGE_SEO, pricingSchema } from "@/lib/seo";
import { isUnlimitedTool, unlimitedToolsFor } from "@/lib/tool-plans";
import { TOOLS } from "@/lib/tools";
import type { Plan } from "@/lib/types";
import { buildUpgradeBlock, currentPeriod, nextPeriodStart, usageNotice } from "@/lib/usage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = metadataFor(PAGE_SEO.pricing);

const count = (value: number) => value.toLocaleString("en-US");

/** A column of small text that stays under 80 characters a line in the body face. */
const MEASURE = "max-w-[54ch]";

/**
 * The billing questions, answered from the plan table, the usage code and the
 * terms. Plain strings, because the same array feeds the FAQ structured data.
 */
function billingFaq(email: string): { q: string; a: string }[] {
  const { free, builder } = PLANS;
  // The refund window is stated once, in the terms page's own summary. The conditions are section 4 of the terms.
  const refundDays = PAGE_SEO.terms.description.match(/refunds within (\d+) days/)?.[1];
  return [
    {
      q: "What counts as a call?",
      a: "One call is one task your agent opens with Tact (the start tool), or one run of a design tool such as a page audit or a font pairing. The rest is free: reporting the result with finish, setup, memory, saved skills, skill lookups and mission steps.",
    },
    {
      q: "Do I need a card to start?",
      a: trialIsLive()
        ? `No. Your first ${TRIAL_DAYS} days have every tool and up to ${count(PLANS[TRIAL_PLAN].callsPerMonth)} calls a month, with no card. After that you are on Free, with ${count(free.callsPerMonth)} calls a month, and Tact keeps everything it learned. You are charged only if you choose a paid plan.`
        : `No card, and no email either: connect your app and choose Continue without an email. Add an email later to open the account from another browser or to choose a paid plan. Free is not a trial: the ${count(free.callsPerMonth)} calls come back every month for as long as you use it.`,
    },
    {
      q: "What happens when I run out?",
      a: "Nothing is charged. A new task still gets your own rules, permissions and known traps back, so your agent keeps working your way. The plan, skills and routing wait. A design tool call is refused with the code usage_limit_exceeded. Both replies carry the date the calls return and, when a higher plan exists, its price and a link your agent can pass on.",
    },
    {
      q: "When do calls come back, and do unused calls carry over?",
      a: "Calls come back on the first day of each month, counted in UTC. Unused calls do not carry over.",
    },
    {
      q: "Do repeated calls count?",
      a: "Not when the answer comes from cache. A design tool call that repeats the same inputs is served from cache, shows on your dashboard and uses no quota.",
    },
    {
      q: "How do I cancel?",
      a: "Open your dashboard and press Manage billing. It opens Stripe's customer portal, where you cancel. You keep the plan until the end of the month you paid for, and there is no email to send.",
    },
    {
      q: "Can I get a refund?",
      a: refundDays
        ? `Yes, if a charge was wrong or duplicated, or Tact did not work for you. Email ${email} within ${refundDays} days of the charge and that period is refunded in full to your original payment method. After that, or if you used Tact substantially in that period, a refund is at our discretion. Refund rights in your local consumer law always apply.${
            growthOpen() ? ` One of the first ${FOUNDING.seats} paying customers has ${FOUNDING.refundDays} days for the first payment, however much they used Tact.` : ""
          }`
        : `Yes. Email ${email} and see the terms for the refund window.`,
    },
    {
      q: "Can I change plans later?",
      a: "Yes. Moving up takes effect at once on the subscription you already have, and Stripe prorates the difference on your next invoice. Moving down or cancelling goes through Manage billing and applies when the period you paid for ends.",
    },
    {
      q: "Can I get more calls without paying?",
      a: `Yes. Your dashboard has a referral link. When someone signs up through it and makes a first call, both accounts get ${count(REFERRAL_BONUS)} extra calls every month, for up to ${count(MAX_REWARDED)} people you refer.${
        growthOpen()
          ? ` While the invite offer runs, a new friend also starts with ${INVITE.friendDays} days of Pro, and you get ${INVITE.rewardDays} days for each one who really uses it: ${REALLY_USE}.`
          : ""
      }`,
    },
    {
      q: "Is there a yearly price?",
      a: "No. Every paid plan is billed monthly, so the most you commit to is one month.",
    },
    {
      q: "Is there a team plan?",
      a: `Not as a separate plan. ${builder.name} is the largest plan sold here: ${count(builder.callsPerMonth)} calls a month. If you need more, write through the contact page and we will work out a limit.`,
    },
    {
      q: "Can I run it myself instead?",
      a: "Yes, at no cost. Tact is source-available under the Functional Source License: run it for yourself, your company or your clients, and set TACT_UNMETERED=true to remove the call limit. The licence does not allow offering it as a competing hosted service.",
    },
  ];
}

/** The first count at which a reply starts to mention the quota, asked of the code that writes the line. */
function firstNotice(limit: number, resetsAt: string): { used: number; text: string } | null {
  for (let used = 1; used <= limit; used += 1) {
    const text = usageNotice({ used, limit, unlimited: false, resets_at: resetsAt });
    if (text) return { used, text };
  }
  return null;
}

/**
 * Tools that some plan does not count against the month, as rows for the
 * comparison table. A counted run is one call. "Not counted" is said in words,
 * because a 0 in that cell reads as "this plan has none".
 */
function uncountedRows(): ComparisonExtraRow[] {
  const tools = Array.from(new Set(PLAN_ORDER.flatMap((plan) => unlimitedToolsFor(plan))));
  return tools.map((tool) => ({
    label: tool === "audit_page" ? "Page audit" : TOOLS[tool].title,
    hint: "What one run uses",
    values: Object.fromEntries(
      PLAN_ORDER.map((plan) => [plan, isUnlimitedTool(plan, tool) ? "Not counted" : "1 call"]),
    ) as Record<Plan, string>,
  }));
}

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
  // A trial and free days run at a paid plan's limits, and the account still has nothing to manage or cancel.
  const currentPlan: Plan | undefined = account?.admin ? account.plan : account?.paid_plan;
  const billingEnabled = stripeReadiness().ready;
  const email = supportEmail();
  // Null while the offer is off. The places are only on sale while checkout is.
  const founding = billingEnabled ? await foundingLeft(getStore()).catch(() => null) : null;
  const faq = billingFaq(email);

  const cancelled = first(query.checkout) === "cancelled";
  // Upgrade links carry ?buy=<plan>; ?plan=<plan> is the older spelling and still works.
  // The plan button opens checkout for it. This page only explains the case where it cannot.
  const asked = first(query.buy) ?? first(query.plan);
  const requested: Plan | null = isPlan(asked) && (forSale(asked) || asked === currentPlan) ? asked : null;
  const alreadyCovered =
    requested !== null && currentPlan !== undefined && PLAN_ORDER.indexOf(currentPlan) >= PLAN_ORDER.indexOf(requested);

  // While paid plans are closed, a link that asked for one arrives with it chosen in the waitlist form.
  const waitlistPlan = requested === "pro" || requested === "builder" ? requested : undefined;

  // A month on Free, as the code that enforces it would report it today.
  const freeLimit = PLANS.free.callsPerMonth;
  const period = currentPeriod();
  const resetsAt = nextPeriodStart(period);
  const resetDate = formatLongDate(resetsAt);
  const warning = firstNotice(freeLimit, resetsAt);
  const limitReply = buildUpgradeBlock({
    plan: "free",
    used: freeLimit,
    limit: freeLimit,
    period,
    appUrl: appUrl(),
    tool: "start",
  });
  const meterColumns = warning ? `${warning.used}fr ${freeLimit - warning.used}fr` : "1fr";

  // The two answers a price list leaves open. A wide screen shows them beside the
  // title; a phone shows them straight after the three prices.
  const answers = (
    <>
      <div>
        <dt className="font-medium text-ink">At the limit</dt>
        <dd className="text-muted">
          Nothing is charged. Your agent still gets your own rules back and is told the month is used up. Calls
          return on {resetDate}.
        </dd>
      </div>
      <div>
        <dt className="font-medium text-ink">To cancel</dt>
        <dd className="text-muted">
          Press Manage billing on your dashboard. The plan runs to the end of the month you paid for.
        </dd>
      </div>
    </>
  );

  return (
    <>
      <SiteNav signedIn={Boolean(user)} />
      <main id="main-content" tabIndex={-1}>
        <section className="relative overflow-hidden">
          <div
            className="grid-bg pointer-events-none absolute inset-x-0 top-0 h-80 opacity-20 [mask-image:linear-gradient(to_bottom,black_35%,transparent)]"
            aria-hidden="true"
          />
          <div className="container-page relative pb-14 pt-4 lg:pt-10">
            <Breadcrumbs items={breadcrumbs([{ name: "Pricing", path: "/pricing" }])} />

            {cancelled ? (
              <p role="status" className="mt-4 rounded-card border border-line/50 bg-surface/70 px-4 py-3 text-sm text-ink">
                Checkout was cancelled. Nothing was charged.
              </p>
            ) : null}

            {alreadyCovered && currentPlan ? (
              <p role="status" className="mt-4 rounded-card border border-line/50 bg-surface/70 px-4 py-3 text-sm text-ink">
                You are already on {PLANS[currentPlan].name}.{" "}
                <Link href="/dashboard" className={`${TAP_TARGET} link-underline`}>
                  Manage your plan from the dashboard
                </Link>
                .
              </p>
            ) : null}

            <div className="mt-4 grid gap-y-5 lg:mt-8 lg:grid-cols-[1.15fr_1fr] lg:gap-x-14 lg:gap-y-10">
              <div className="lg:self-end">
                <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">Pay for calls, not seats.</h1>
                <p className="mt-3 max-w-[58ch] leading-normal text-muted lg:mt-4 lg:text-lg lg:leading-relaxed">
                  Tact stops your AI making the same mistake twice. One call is one task started or one design tool run.
                  Everything else is free.
                </p>
              </div>

              <dl className={`hidden gap-y-4 self-end text-sm leading-relaxed lg:grid ${MEASURE}`}>{answers}</dl>

              <div className="lg:col-span-2">
                <h2 className="sr-only">Plans</h2>
                <PricingCards currentPlan={currentPlan} billingEnabled={billingEnabled}>
                  <dl className="grid gap-y-3 text-sm leading-relaxed">{answers}</dl>
                </PricingCards>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 text-sm leading-relaxed text-muted">
              <p>Paid plans are billed monthly through Stripe, in USD. No overage charges.</p>
              <Link href="/terms" className={`${TAP_TARGET} text-ink link-underline`}>
                Billing terms
              </Link>
            </div>

            {founding ? <div className="mt-8"><FoundingPanel left={founding} email={email} /></div> : null}

            {!billingEnabled ? (
              <div id="waitlist" className="mt-10 scroll-mt-24 border-t border-line/30 pt-8">
                <h2 className="font-heading text-2xl tracking-tight">Paid plans are not open yet</h2>
                <p className={`mt-2 text-sm leading-relaxed text-muted ${MEASURE}`}>
                  Free works today. Leave your email and we write to you once, when checkout opens.
                  Nothing can be charged before then.
                </p>
                <div className="mt-5 max-w-2xl">
                  <LeadForm mode="waitlist" source="pricing" defaultPlan={waitlistPlan} plans={plansShown().filter((plan) => plan !== "free")} compact />
                </div>
              </div>
            ) : null}
          </div>
        </section>

        <section className="border-t border-line/30 py-14" aria-labelledby="compare-heading">
          <div className="container-page grid gap-x-12 gap-y-6 lg:grid-cols-[0.8fr_1.6fr]">
            <div>
              <h2 id="compare-heading" className="font-heading text-2xl tracking-tight sm:text-3xl">
                Compare the plans
              </h2>
              <p className={`mt-3 text-sm leading-relaxed text-muted ${MEASURE}`}>
                Every plan has every tool. The plans differ only in the numbers here, and each one is read from the
                limits the service enforces.
              </p>
              <p className={`mt-3 text-sm leading-relaxed text-muted ${MEASURE}`}>
                What each limit does when you reach it is in the{" "}
                <Link href="/docs#limits" className={`${TAP_TARGET} text-ink link-underline`}>
                  limits documentation
                </Link>
                .
              </p>
            </div>
            <PlanComparison currentPlan={currentPlan} extraRows={uncountedRows()} />
          </div>
        </section>

        <section className="border-t border-line/30 py-14" aria-labelledby="limit-heading">
          <div className="container-page grid gap-x-12 gap-y-8 lg:grid-cols-[0.8fr_1.6fr]">
            <div>
              <h2 id="limit-heading" className="font-heading text-2xl tracking-tight sm:text-3xl">
                What happens at the limit
              </h2>
              <p className={`mt-3 text-sm leading-relaxed text-muted ${MEASURE}`}>
                No plan bills past its limit. This is a month on Free as your agent meets it. Both messages come from
                the code that enforces the limit, written for this month.
              </p>
            </div>
            <div>
              <div aria-hidden="true">
                <div className="grid h-2.5 overflow-hidden rounded-pill bg-line/40" style={{ gridTemplateColumns: meterColumns }}>
                  <span className="bg-accent/45" />
                  {warning ? <span className="bg-warning/80" /> : null}
                </div>
                <div className="mt-2 grid text-xs tabular-nums text-muted" style={{ gridTemplateColumns: meterColumns }}>
                  <span>0</span>
                  {warning ? (
                    <span className="flex justify-between">
                      <span>{count(warning.used)}</span>
                      <span>{count(freeLimit)} calls</span>
                    </span>
                  ) : null}
                </div>
              </div>

              <ol role="list" className="mt-6 divide-y divide-line/30 border-y border-line/30">
                {warning ? (
                  <li className="grid gap-x-8 gap-y-2 py-5 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
                    <p className="text-sm font-medium tabular-nums text-ink">
                      {count(warning.used)} of {count(freeLimit)} calls
                    </p>
                    <div className="min-w-0">
                      <p className={`text-sm leading-relaxed text-muted ${MEASURE}`}>
                        From here, the reply to each new task carries one line your agent can pass on:
                      </p>
                      <p className="mt-2.5 rounded-control border border-line/40 bg-background/70 px-3.5 py-2.5 font-mono text-[12.5px] leading-relaxed text-ink/90 [text-wrap:wrap]">
                        {warning.text}
                      </p>
                    </div>
                  </li>
                ) : null}
                <li className="grid gap-x-8 gap-y-2 py-5 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
                  <p className="text-sm font-medium tabular-nums text-ink">
                    {count(freeLimit)} of {count(freeLimit)} calls
                  </p>
                  <div className="min-w-0">
                    <p className={`text-sm leading-relaxed text-muted ${MEASURE}`}>
                      A new task still gets your own rules, permissions and known traps back, so your agent keeps
                      working your way. The plan, skills and routing wait. A design tool call is refused. Either way
                      your agent is told:
                    </p>
                    <p className="mt-2.5 break-words rounded-control border border-line/40 bg-background/70 px-3.5 py-2.5 font-mono text-[12.5px] leading-relaxed text-ink/90 [text-wrap:wrap]">
                      {limitReply.message}
                    </p>
                  </div>
                </li>
                <li className="grid gap-x-8 gap-y-2 py-5 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
                  <p className="text-sm font-medium tabular-nums text-ink">{resetDate}</p>
                  <p className={`min-w-0 text-sm leading-relaxed text-muted ${MEASURE}`}>
                    The count goes back to zero, as it does on the first day of every month in UTC. Unused calls do
                    not carry over.
                  </p>
                </li>
              </ol>
            </div>
          </div>
        </section>

        <section className="border-t border-line/30 py-14" aria-labelledby="faq-heading">
          <div className="container-page">
            <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
              <h2 id="faq-heading" className="font-heading text-2xl tracking-tight sm:text-3xl">
                Billing questions
              </h2>
              <p className={`text-sm leading-relaxed text-muted ${MEASURE}`}>
                Invoices, refunds and anything not answered here:{" "}
                <a href={`mailto:${email}`} className={`${TAP_TARGET} text-ink link-underline`}>
                  {email}
                </a>
                . The{" "}
                <Link href="/terms" className={`${TAP_TARGET} text-ink link-underline`}>
                  terms of service
                </Link>{" "}
                hold the full wording.
              </p>
            </div>
            <dl className="mt-8 grid gap-x-14 border-t border-line/30 md:grid-cols-2">
              {faq.map((item) => (
                <div key={item.q} className="border-b border-line/30 py-5">
                  <dt className="font-medium text-ink">{item.q}</dt>
                  <dd className={`mt-2 text-sm leading-relaxed text-muted ${MEASURE}`}>{item.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="self-host" className="scroll-mt-24 border-t border-line/30 py-12">
          <div className="container-page flex flex-wrap items-center justify-between gap-x-10 gap-y-4">
            <div>
              <h2 className="font-heading text-2xl tracking-tight">Or run it yourself, at no cost</h2>
              <p className={`mt-2 text-sm leading-relaxed text-muted ${MEASURE}`}>
                Tact is source-available. Your own copy has no call limit and the same tools, rules, memory and
                lessons. The hosted plans add a skill ranking that learns from every account, and nothing to run.
              </p>
            </div>
            <a href="https://github.com/Clujkeebs/tact/blob/main/SELF_HOSTING.md" className="btn-ghost">
              Read the self-hosting guide
            </a>
          </div>
        </section>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "Pricing", path: "/pricing" }])} />
      <JsonLd data={pricingSchema()} />
      <JsonLd data={faqSchema(faq)} />
    </>
  );
}
