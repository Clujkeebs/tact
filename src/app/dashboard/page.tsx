import type { Metadata } from "next";
import Link from "next/link";
import { PLANS } from "@/lib/plans";
import { ActivationPanel } from "@/components/activation-panel";
import { ConversionEvents } from "@/components/conversion-events";
import { ConnectedApps } from "@/components/connected-apps";
import { DeleteAccount } from "@/components/delete-account";
import { listGrants } from "@/lib/oauth";
import { DevPlanSwitch } from "@/components/dev-plan-switch";
import { EmptyState } from "@/components/empty-state";
import { PortalButton } from "@/components/portal-button";
import { RecentCalls } from "@/components/recent-calls";
import { SavedPrompts } from "@/components/saved-prompts";
import { SignOutButton } from "@/components/sign-out-button";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { UsageChart } from "@/components/usage-chart";
import { loadCurrentAccount } from "@/lib/account";
import { requireUser } from "@/lib/auth/server";
import { appUrl, authMode, stripeReadiness } from "@/lib/env";
import { formatDate, formatUsd } from "@/lib/format";
import { displayKey } from "@/lib/keys";
import { planLabel, planLimits } from "@/lib/plans";
import { unlimitedToolsFor } from "@/lib/tool-plans";
import { metadataFor, PAGE_SEO } from "@/lib/seo";
import { loadDashboardData, windowTotals } from "@/lib/dashboard";
import { toActivationCall } from "@/lib/activation";
import { ACTIVATION_TOOL } from "@/lib/tools/examples";
import { TOOLS } from "@/lib/tools";
import { describePrompt, PROMPTS } from "@/lib/prompts/library";
import { mcpNameForSaved, SAVED_PROMPT_LIMIT } from "@/lib/prompts/saved";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = metadataFor(PAGE_SEO.dashboard);

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  const checkout = (await searchParams).checkout;
  const user = await requireUser("/dashboard");
  const account = await loadCurrentAccount(user);
  const limits = planLimits(account.plan);
  const unlimited = unlimitedToolsFor(account.plan);
  const [{ quota, summary, days, keys, recent, activated }, savedPrompts] = await Promise.all([
    loadDashboardData(user.id, account.plan, { unmetered: account.admin }),
    getStore().listSavedPrompts(user.id),
  ]);

  const activeKey = keys.find((key) => !key.revoked_at) ?? null;
  const usagePercent = Math.min(100, Math.round((quota.used / quota.limit) * 100));
  const { total: callsInWindow, billable: billableInWindow } = windowTotals(days);
  const resetDate = formatDate(quota.resets_at);
  const billingEnabled = stripeReadiness().ready;
  const devMode = authMode() === "dev";
  const base = appUrl();
  const byTool = Object.entries(summary.by_tool).sort((a, b) => b[1] - a[1]);
  const initialKey = {
    masked: activeKey ? displayKey(activeKey) : null,
    createdAt: activeKey?.created_at ?? null,
  };
  const latestCall = recent[0] ? toActivationCall(recent[0]) : null;

  return (
    <>
      <SiteNav variant="minimal" />
      <main id="main-content" tabIndex={-1} className="container-page py-10">
        <ConversionEvents plan={account.plan} checkoutSuccess={checkout === "success"} />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Account</p>
            <h1 className="mt-2 font-heading text-3xl tracking-tight">Dashboard</h1>
            <p className="mt-1 text-sm text-muted">
              {user.email}
              <span className="mx-2 text-line">/</span>
              <span className="text-ink">{planLabel(account.plan)}</span>
              {account.admin ? (
                <span className="ml-2 rounded-full border border-accent/50 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-accent">
                  Admin
                </span>
              ) : null}
              {account.subscription?.status ? (
                <span className="ml-2 font-mono text-[10px] uppercase tracking-wide text-muted">
                  {account.subscription.status}
                </span>
              ) : null}
            </p>
          </div>
          <div className="flex items-center gap-5">
            {account.admin ? (
              <Link href="/admin" className="text-sm text-muted transition hover:text-ink">
                Admin
              </Link>
            ) : null}
            <Link href="/studio" className="text-sm text-muted transition hover:text-ink">
              Studio
            </Link>
            <Link href="/docs" className="text-sm text-muted transition hover:text-ink">
              Docs
            </Link>
            <SignOutButton />
          </div>
        </div>

        {checkout === "success" ? (
          <div className="mt-6 rounded-card border border-success/40 bg-success/10 px-4 py-3 text-sm text-ink">
            Checkout complete. Your plan updates as soon as Stripe confirms the subscription — refresh in a few
            seconds.
          </div>
        ) : null}

        <div className="mt-8">
          <ActivationPanel
            baseUrl={base}
            tool={ACTIVATION_TOOL}
            example={TOOLS[ACTIVATION_TOOL].examples[0] ?? {}}
            initialKey={initialKey}
            activated={activated}
            latest={latestCall}
          />
        </div>

        {/* Stats */}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card p-5">
            <p className="eyebrow">Quota used this month</p>
            <p className="mt-2 font-heading text-3xl tracking-tight">
              {quota.used.toLocaleString("en-US")}
              <span className="text-base font-normal text-muted"> / {quota.limit.toLocaleString("en-US")}</span>
            </p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line/40">
              <div
                className={`h-full rounded-full ${usagePercent > 85 ? "bg-warning" : "bg-accent"}`}
                style={{ width: `${usagePercent}%` }}
              />
            </div>
            {quota.used > summary.billable ? (
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                Includes billable calls that have not completed (in flight or stranded).
              </p>
            ) : quota.used === 0 ? (
              <p className="mt-2 text-[11px] leading-relaxed text-muted">Your first call will appear here.</p>
            ) : null}
          </div>
          <div className="card p-5">
            <p className="eyebrow">Quota remaining</p>
            <p className="mt-2 font-heading text-3xl tracking-tight">
              {account.admin ? "Unlimited" : quota.remaining.toLocaleString("en-US")}
            </p>
            <p className="mt-1 text-xs text-muted">Resets {resetDate}</p>
          </div>
          <div className="card p-5">
            <p className="eyebrow">Plan</p>
            <p className="mt-2 font-heading text-3xl tracking-tight">{planLabel(account.plan)}</p>
            <p className="mt-1 text-xs text-muted">
              {limits.rateLimitPerMinute} req/min
              {account.admin ? " · owner account, no monthly cap" : unlimited.length > 0 ? ` · ${unlimited.join(", ")} unlimited` : ""}
            </p>
          </div>
          <div className="card p-5">
            <p className="eyebrow">Cache hits this month</p>
            <p className="mt-2 font-heading text-3xl tracking-tight">{summary.cached}</p>
            <p className="mt-1 text-xs text-muted">Free — never counted against quota</p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          {/* Usage */}
          <section className="card p-5" aria-labelledby="usage-heading">
            <div className="flex items-center justify-between">
              <h2 id="usage-heading" className="font-heading text-lg tracking-tight">
                Calls, last 14 days
              </h2>
              <span className="font-mono text-[10px] uppercase tracking-wide text-muted">
                {callsInWindow} total · {billableInWindow} billable
              </span>
            </div>
            <div className="mt-6">
              {callsInWindow === 0 ? (
                <EmptyState
                  compact
                  title="No completed calls yet"
                  body="Create a key, then run a tool from your agent or curl. Completed cached and billable calls both appear here."
                  action={
                    <Link href="/docs#authentication" className="text-xs text-accent link-underline">
                      Open the quickstart
                    </Link>
                  }
                />
              ) : (
                <UsageChart days={days} />
              )}
            </div>
          </section>

          {/* Plan */}
          <section className="card flex flex-col p-5" aria-labelledby="plan-heading">
            <h2 id="plan-heading" className="font-heading text-lg tracking-tight">
              Plan &amp; billing
            </h2>
            <p className="mt-1 text-sm text-muted">
              {planLabel(account.plan)} · {formatUsd(limits.priceMonthly)}/mo ·{" "}
              {limits.callsPerMonth.toLocaleString("en-US")} calls
            </p>

            <ul className="mt-4 flex-1 space-y-2 text-sm text-muted">
              {limits.features.slice(0, 3).map((feature) => (
                <li key={feature} className="flex gap-2">
                  <span className="mt-[3px] text-accent" aria-hidden="true">
                    ✓
                  </span>
                  {feature}
                </li>
              ))}
            </ul>

            <div className="mt-5 space-y-2">
              {account.admin ? (
                <p className="text-xs leading-relaxed text-muted">
                  Owner account: every tool, no monthly cap, 500 Studio projects and 200 remixes an hour. No billing needed.
                </p>
              ) : account.plan === "free" ? (
                <>
                  <Link
                    href="/pricing?buy=pro"
                    className="block w-full rounded-full bg-accent py-2.5 text-center text-sm font-medium text-accent-ink"
                  >
                    Get Pro for ${PLANS.pro.priceMonthly} a month
                  </Link>
                  <Link href="/pricing" className="block text-center text-xs text-muted link-underline">
                    Compare plans
                  </Link>
                </>
              ) : user.stripe_customer_id && billingEnabled ? (
                <PortalButton />
              ) : (
                <p className="text-xs leading-relaxed text-muted">
                  {billingEnabled
                    ? "Paid plan active. The billing portal appears once Stripe links a customer."
                    : "Billing is not configured on this deployment — plan changes are disabled."}
                </p>
              )}

              {account.subscription?.current_period_end ? (
                <p className="text-center font-mono text-[10px] uppercase tracking-wide text-muted">
                  renews {formatDate(account.subscription.current_period_end)}
                </p>
              ) : null}

              {devMode ? <DevPlanSwitch current={account.plan} /> : null}
            </div>
          </section>
        </div>

        {byTool.length > 0 ? (
          <section className="card mt-4 p-5" aria-labelledby="tools-heading">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="tools-heading" className="font-heading text-lg tracking-tight">
                This month by tool
              </h2>
              <span className="font-mono text-[10px] uppercase tracking-wide text-muted">
                Completed calls · {summary.period}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {byTool.map(([tool, count]) => (
                <span
                  key={tool}
                  className="rounded-full border border-line/40 px-2.5 py-1 font-mono text-[10.5px] text-muted"
                >
                  {tool} <span className="text-ink">{count}</span>
                </span>
              ))}
            </div>
          </section>
        ) : null}

        <div className="mt-4">
          <RecentCalls recent={recent} />
        </div>

        <div className="mt-4">
          <SavedPrompts
            limit={SAVED_PROMPT_LIMIT}
            library={PROMPTS.filter((prompt) => prompt.category !== "loop").map(describePrompt)}
            initial={savedPrompts.map((prompt) => ({
              id: prompt.id,
              name: prompt.name,
              title: prompt.title,
              body: prompt.body,
              base: prompt.base,
              updated_at: prompt.updated_at,
              mcp_name: mcpNameForSaved(prompt.name),
            }))}
          />
        </div>

        <div className="mt-4">
          <ConnectedApps grants={await listGrants(getStore(), user.id).catch(() => [])} />

          <DeleteAccount email={user.email} />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
