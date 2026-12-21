import { installClient, installDashboard } from "@/lib/install-client";
import { hasRecordedEvidence } from "@/lib/agent/run";
import { sharingEnabled } from "@/lib/agent/commons";
import type { Metadata } from "next";
import Link from "next/link";
import { ActivationPanel } from "@/components/activation-panel";
import { AgentSection } from "@/components/agent-section";
import { ConversionEvents } from "@/components/conversion-events";
import { ConnectedApps } from "@/components/connected-apps";
import { DashboardWorkFocus } from "@/components/dashboard-work-focus";
import { DeleteAccount } from "@/components/delete-account";
import { listGrants } from "@/lib/oauth";
import { DevPlanSwitch } from "@/components/dev-plan-switch";
import { EmptyState } from "@/components/empty-state";
import { PortalButton } from "@/components/portal-button";
import { RecentCalls } from "@/components/recent-calls";
import { SavedPrompts } from "@/components/saved-prompts";
import { SharingSetting } from "@/components/sharing-setting";
import { SignOutButton } from "@/components/sign-out-button";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { UsageChart } from "@/components/usage-chart";
import { loadCurrentAccount } from "@/lib/account";
import { requireUser } from "@/lib/auth/server";
import { appUrl, authMode, stripeReadiness } from "@/lib/env";
import { formatDate, formatUsd } from "@/lib/format";
import { displayKey } from "@/lib/keys";
import { PLANS, planLabel, planLimits, upgradeOptions } from "@/lib/plans";
import { unlimitedToolsFor } from "@/lib/tool-plans";
import { metadataFor, PAGE_SEO } from "@/lib/seo";
import { loadAgentData, loadDashboardData, windowTotals } from "@/lib/dashboard";
import { describePrompt, PROMPTS } from "@/lib/prompts/library";
import { mcpNameForSaved, SAVED_PROMPT_LIMIT } from "@/lib/prompts/saved";
import { getStore } from "@/lib/store";
import { ensureReferralCode, MAX_REWARDED, REFERRAL_BONUS, referralStanding } from "@/lib/referrals";
import { ReferralCard } from "@/components/referral-card";
import { ImportContext } from "@/components/import-context";
import { usageNotice } from "@/lib/usage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = metadataFor(PAGE_SEO.dashboard);

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string | string[]; checkout?: string; work?: string | string[]; workPage?: string | string[] }>;
}) {
  const { client, checkout, work, workPage } = await searchParams;
  const user = await requireUser(installDashboard(client));
  const account = await loadCurrentAccount(user);
  const limits = planLimits(account.plan);
  const unlimited = unlimitedToolsFor(account.plan);
  // Every read below is keyed by the signed-in user's id and nothing else.
  const [{ quota, summary, days, keys, recent, activated }, agent, savedPrompts] = await Promise.all([
    loadDashboardData(user.id, account.plan, { unmetered: account.admin }),
    loadAgentData(user.id),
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
  // A run in the log is the same proof as a `start` row in the usage log, and
  // it outlives the window the usage check reads.
  const connected = activated || agent.runs.length > 0;
  const ruleCount = agent.memories.filter((memory) => memory.kind === "rule").length;
  // Shown from 80% of the month's calls, the same point at which a tool response starts to mention it.
  const nearLimit = usageNotice(quota) !== "";
  const nextPlan = upgradeOptions(account.plan)[0] ?? null;

  const referral = await referralStanding(getStore(), user.id);

  return (
    <>
      <SiteNav variant="minimal" />
      <main id="main-content" tabIndex={-1} className="container-page py-10">
        <ConversionEvents plan={account.plan} checkoutSuccess={checkout === "success"} />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-heading text-3xl tracking-tight">Dashboard</h1>
            <p className="mt-1 text-sm text-muted">
              {user.email}
              <span className="mx-2 text-line">/</span>
              <span className="text-ink">{account.admin ? "Admin" : planLabel(account.plan)}</span>
              {account.admin ? (
                <span className="ml-2 rounded-full border border-accent/50 px-2 py-0.5 text-xs text-accent">
                  {planLabel(account.plan)} features
                </span>
              ) : null}
              {account.subscription?.status ? (
                <span className="ml-2 text-xs capitalize text-muted">
                  {account.subscription.status}
                </span>
              ) : null}
            </p>
          </div>
          <div className="flex items-center gap-5">
            {account.admin ? (
              <Link href="/admin" className="inline-flex min-h-10 min-w-10 items-center justify-center text-sm text-muted transition hover:text-ink">
                Admin
              </Link>
            ) : null}
            <Link href="/studio" className="inline-flex min-h-10 min-w-10 items-center justify-center text-sm text-muted transition hover:text-ink">
              Studio
            </Link>
            <Link href="/docs" className="inline-flex min-h-10 min-w-10 items-center justify-center text-sm text-muted transition hover:text-ink">
              Docs
            </Link>
            <SignOutButton />
          </div>
        </div>

        {checkout === "success" ? (
          <div className="mt-6 rounded-card border border-success/40 bg-success/10 px-4 py-3 text-sm text-ink">
            Checkout complete. Your plan updates as soon as Stripe confirms the subscription. Refresh in a few
            seconds.
          </div>
        ) : null}

        {nearLimit ? (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-card border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-ink">
            <p className="min-w-0 leading-relaxed">
              {quota.used.toLocaleString("en-US")} of {quota.limit.toLocaleString("en-US")} calls used this month.{" "}
              <span className="text-muted">
                Resets {resetDate}.
                {quota.remaining <= 0
                  ? " At the limit your rules, permissions and known traps still come back. The plan, skills and routing wait."
                  : ""}
              </span>
            </p>
            {nextPlan && billingEnabled ? (
              <Link href={`/pricing?buy=${nextPlan.plan}`} className="link-underline whitespace-nowrap">
                Get {nextPlan.name} for {formatUsd(nextPlan.price_monthly_usd)} a month
              </Link>
            ) : nextPlan ? (
              <Link href="/pricing" className="link-underline whitespace-nowrap">
                Compare plans
              </Link>
            ) : null}
          </div>
        ) : null}

        <div className="mt-8">
          <ActivationPanel
            initialClient={installClient(client)}
            baseUrl={base}
            initialKey={initialKey}
            activated={connected}
            result={agent.runs.some(hasRecordedEvidence) ? "reported" : agent.runs[0]?.finished_at ? "incomplete" : "waiting"}
            runs={agent.runs.length}
            rules={ruleCount}
          />
        </div>

        {agent.runs.length > 0 ? (
          <div className="mt-4"><DashboardWorkFocus runs={agent.runs} filter={work} page={workPage} /></div>
        ) : null}

        <div className="mt-4">
          <AgentSection
            plan={account.plan}
            inventory={agent.inventory}
            runs={agent.runs}
            memories={agent.memories}
            skills={agent.skills}
          />
        </div>

        {/* Stats */}
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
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
            <p className="mt-2 text-xs text-muted">
              {account.admin ? "Owner account: no monthly cap." : `${quota.remaining.toLocaleString("en-US")} left. Resets ${resetDate}.`}
            </p>
          </div>
          <div className="card p-5">
            <p className="eyebrow">{account.admin ? "Access role" : "Plan"}</p>
            <p className="mt-2 font-heading text-3xl tracking-tight">{account.admin ? "Admin" : planLabel(account.plan)}</p>
            <p className="mt-1 text-xs text-muted">
              {limits.rateLimitPerMinute} requests a minute
              {account.admin ? ". Owner account, no monthly cap." : unlimited.length > 0 ? `. Unlimited: ${unlimited.join(", ")}.` : ""}
            </p>
          </div>
          <div className="card p-5">
            <p className="eyebrow">Cache hits this month</p>
            <p className="mt-2 font-heading text-3xl tracking-tight">{summary.cached}</p>
            <p className="mt-1 text-xs text-muted">Free. Never counted against quota.</p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          {/* Usage */}
          <section className="card p-5" aria-labelledby="usage-heading">
            <div className="flex items-center justify-between">
              <h2 id="usage-heading" className="font-heading text-lg tracking-tight">
                Calls, last 14 days
              </h2>
              <span className="meta">
                {callsInWindow} total, {billableInWindow} billable
              </span>
            </div>
            <div className="mt-6">
              {callsInWindow === 0 ? (
                <EmptyState
                  compact
                  title="No completed calls yet"
                  body="Connect your agent above and give it a task. Each run is one call; completed cached and billable calls both appear here."
                  action={
                    <Link href="/docs#loop" className="inline-flex min-h-10 items-center text-xs text-accent link-underline">
                      Read how a run works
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
              {planLabel(account.plan)}:{" "}
              {limits.priceMonthly > 0 ? `${formatUsd(limits.priceMonthly)} a month, ` : ""}
              {limits.callsPerMonth.toLocaleString("en-US")} calls a month
              {referral.bonus_calls > 0 ? `, plus ${referral.bonus_calls.toLocaleString("en-US")} from referrals` : ""}.
            </p>

            <ul className="mt-4 flex-1 space-y-2 text-sm text-muted">
              {limits.features.slice(0, 3).map((feature) => (
                <li key={feature} className="flex gap-2.5">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                  {feature}
                </li>
              ))}
            </ul>

            <div className="mt-5 space-y-2">
              {account.admin ? (
                <p className="text-xs leading-relaxed text-muted">
                  Owner account: every tool and no monthly cap. No billing needed.
                </p>
              ) : account.plan === "free" ? (
                <>
                  {billingEnabled ? (
                    <Link
                      href="/pricing?buy=pro"
                      className="block w-full rounded-full bg-accent py-2.5 text-center text-sm font-medium text-accent-ink"
                    >
                      Get Pro for {formatUsd(PLANS.pro.priceMonthly)} a month
                    </Link>
                  ) : (
                    <p className="text-xs leading-relaxed text-muted">
                      Billing is not configured on this deployment, so plan changes are disabled.
                    </p>
                  )}
                  <Link href="/pricing" className="mx-auto flex min-h-10 w-fit items-center text-xs text-muted link-underline">
                    Compare plans
                  </Link>
                </>
              ) : user.stripe_customer_id && billingEnabled ? (
                <PortalButton />
              ) : (
                <p className="text-xs leading-relaxed text-muted">
                  {billingEnabled
                    ? "Paid plan active. The billing portal appears once Stripe links a customer."
                    : "Billing is not configured on this deployment, so plan changes are disabled."}
                </p>
              )}

              {account.subscription?.current_period_end ? (
                <p className="meta text-center">
                  Renews {formatDate(account.subscription.current_period_end)}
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
              <span className="meta">
                Completed calls, {summary.period}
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

        <div className="mt-4 space-y-4">
          <ConnectedApps grants={await listGrants(getStore(), user.id).catch(() => [])} />
          <a className="link-underline text-sm" href="/dashboard/connections">Connections · GitHub branch check</a>

          <ImportContext />

          <ReferralCard
            link={`${appUrl()}/r/${await ensureReferralCode(getStore(), user.id)}`}
            active={referral.active_referrals}
            bonus={referral.bonus_calls}
            perReferral={REFERRAL_BONUS}
            max={MAX_REWARDED}
          />

          <SharingSetting initial={await sharingEnabled(getStore(), user.id)} />

          <DeleteAccount email={user.email} />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
