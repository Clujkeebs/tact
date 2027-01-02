import { program as partnerProgram } from "@/lib/partners/config";
import { installClient, installDashboard } from "@/lib/install-client";
import { latestRunReceipt } from "@/lib/agent/run";
import { sharingEnabled } from "@/lib/agent/commons";
import { MEMORY_LIMITS } from "@/lib/agent/memory";
import type { Metadata } from "next";
import Link from "next/link";
import { AccountRow } from "@/components/account-row";
import { ActivationPanel } from "@/components/activation-panel";
import { AgentSection } from "@/components/agent-section";
import { countOf, setupRows } from "@/components/agent-view";
import { ConversionEvents } from "@/components/conversion-events";
import { ConnectedApps } from "@/components/connected-apps";
import { runFocusView } from "@/components/dashboard-run-focus";
import { DashboardWorkFocus } from "@/components/dashboard-work-focus";
import { DeleteAccount } from "@/components/delete-account";
import { listGrants } from "@/lib/oauth";
import { DevPlanSwitch } from "@/components/dev-plan-switch";
import { PortalButton } from "@/components/portal-button";
import { RecentCalls } from "@/components/recent-calls";
import { SavedPrompts } from "@/components/saved-prompts";
import { SharingSetting } from "@/components/sharing-setting";
import { SignOutButton } from "@/components/sign-out-button";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { UsageChart } from "@/components/usage-chart";
import { loadCurrentAccount } from "@/lib/account";
import { broker } from "@/lib/portable/broker";
import { isGuest } from "@/lib/auth/guest";
import { requireUser } from "@/lib/auth/server";
import { appUrl, authMode, stripeReadiness } from "@/lib/env";
import { formatDate, formatUsd } from "@/lib/format";
import { displayKey } from "@/lib/keys";
import { planLabel, planLimits, upgradeOptions } from "@/lib/plans";
import { unlimitedToolsFor } from "@/lib/tool-plans";
import { metadataFor, PAGE_SEO } from "@/lib/seo";
import { loadAgentData, loadDashboardData, windowTotals } from "@/lib/dashboard";
import { describePrompt, PROMPTS } from "@/lib/prompts/library";
import { mcpNameForSaved, SAVED_PROMPT_LIMIT } from "@/lib/prompts/saved";
import { getStore } from "@/lib/store";
import { ensureReferralCode, MAX_REWARDED, REFERRAL_BONUS, referralStanding } from "@/lib/referrals";
import { TrainingPanel } from "@/components/training-panel";
import { trainingView } from "@/lib/agent/training";
import { ReferralCard } from "@/components/referral-card";
import { InvitePanel } from "@/components/invite-panel";
import { inviteView } from "@/lib/growth/account";
import { FOUNDING, growthOpen } from "@/lib/growth/offer";
import { ImportContext } from "@/components/import-context";
import { usageNotice } from "@/lib/usage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = metadataFor(PAGE_SEO.dashboard);

const count = (value: number) => value.toLocaleString("en-US");

/** The meter's fill carries how close the month is to its limit; the track is a lighter step of the same colour. */
const METER = {
  open: { fill: "bg-accent", track: "bg-accent/15" },
  near: { fill: "bg-warning", track: "bg-warning/15" },
  full: { fill: "bg-danger", track: "bg-danger/15" },
} as const;

/** How many tools the month's list names before the rest are summed into one row. */
const TOOL_ROWS = 8;

const HEADER_LINK =
  "inline-flex min-h-10 items-center rounded-control px-3 text-sm text-muted transition hover:text-ink";
const SUB_HEADING = "font-heading text-base tracking-tight";
const TOOL_NAME = "font-mono text-[12.5px] text-ink";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string | string[]; checkout?: string; work?: string | string[]; workPage?: string | string[] }>;
}) {
  const { client, checkout, work, workPage } = await searchParams;
  const user = await requireUser(installDashboard(client));
  const account = await loadCurrentAccount(user);
  const limits = planLimits(account.plan);
  const guest = isGuest(user.email);
  const unlimited = unlimitedToolsFor(account.plan);
  // Every read below is keyed by the signed-in user's id and nothing else.
  const [{ quota, summary, days, keys, recent, activated }, agent, savedPrompts, training] = await Promise.all([
    loadDashboardData(user.id, account.plan, { unmetered: account.admin }),
    loadAgentData(user.id),
    getStore().listSavedPrompts(user.id),
    trainingView(getStore(), user.id, account.plan, new Date()).catch(() => null),
  ]);

  const activeKey = keys.find((key) => !key.revoked_at) ?? null;
  const { total: callsInWindow, billable: billableInWindow } = windowTotals(days);
  const resetDate = formatDate(quota.resets_at);
  const billingEnabled = stripeReadiness().ready;
  const devMode = authMode() === "dev";
  const base = appUrl();
  const byTool = Object.entries(summary.by_tool).sort((a, b) => b[1] - a[1]);
  const toolRows = byTool.slice(0, TOOL_ROWS);
  const otherTools = byTool.slice(TOOL_ROWS);
  const toolMax = Math.max(1, ...byTool.map(([, calls]) => calls));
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
  // Free days run at a paid plan's limits, and the plan to buy is still the first one.
  const freeTime = account.growth?.time ?? null;
  const onFreeTime = !!freeTime?.active || !!account.growth?.by_friends;
  const nextPlan = upgradeOptions(onFreeTime ? account.paid_plan : account.plan)[0] ?? null;
  const trial = account.trial?.active ? account.trial : null;
  const planName = account.giftUntil ? "Pro gift" : onFreeTime ? `${planLabel(account.plan)}, free` : trial ? "Trial" : planLabel(account.plan);

  const metered = !quota.unlimited;
  const atLimit = metered && quota.remaining <= 0;
  const usagePercent = quota.limit > 0 ? Math.min(100, (quota.used / quota.limit) * 100) : 0;
  const meter = atLimit ? METER.full : nearLimit ? METER.near : METER.open;
  // Read at request time: this page is rendered per request, never cached.
  const daysToReset = Math.max(0, Math.ceil((Date.parse(quota.resets_at) - new Date().getTime()) / 86_400_000));
  const waiting = runFocusView(agent.runs, undefined, undefined).counts.unfinished;
  // An account with nothing on record yet gets a short account of what will
  // appear, instead of four empty lists.
  const nothingKept =
    !connected &&
    agent.memories.length === 0 &&
    agent.skills.length === 0 &&
    setupRows(agent.inventory).length === 0;

  // The branch check needs a provider. Without one there is nothing to set up, so the row
  // stays out, unless the account still holds a grant it must be able to remove.
  const connection = await broker(getStore(), user.id, base).status().catch(() => null);
  const showConnections = connection !== null && (connection.configured || connection.saved);

  const referral = await referralStanding(getStore(), user.id);
  // Null while the invite offer is off. After it ends, the panel stays for whoever earned something.
  const invites = await inviteView(getStore(), user.id).catch(() => null);
  const inviting = growthOpen();
  const showInvites = invites !== null && (inviting || invites.grants.length > 0 || invites.joined > 0);
  const referralLink = `${appUrl()}/r/${await ensureReferralCode(getStore(), user.id)}`;

  const upgradeLink = account.giftUntil ? null :
    nextPlan && billingEnabled ? (
      <Link
        href={`/pricing?buy=${nextPlan.plan}`}
        className={`${atLimit && connected ? "btn-primary" : "btn-ghost"} w-full whitespace-nowrap sm:w-auto`}
      >
        Get {nextPlan.name} for {formatUsd(nextPlan.price_monthly_usd)} a month
      </Link>
    ) : nextPlan ? (
      <Link href="/pricing" className="btn-ghost w-full whitespace-nowrap sm:w-auto">
        Compare plans
      </Link>
    ) : null;

  return (
    <>
      <SiteNav variant="minimal" />
      <main id="main-content" tabIndex={-1} className="container-page py-8 sm:py-10">
        <ConversionEvents plan={account.admin ? account.plan : account.paid_plan} checkoutSuccess={checkout === "success"} />
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <h1 className="font-heading text-4xl tracking-tight">Dashboard</h1>
            <p className="mt-1.5 text-sm text-muted [overflow-wrap:anywhere]">
              {guest ? "Guest account" : user.email}
              <span className="mx-2 text-line" aria-hidden="true">/</span>
              <span className="text-ink">{account.admin ? "Admin" : planName}</span>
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
          <nav aria-label="Account" className="-mx-3 flex flex-wrap items-center">
            {account.admin ? (
              <Link href="/admin" className={HEADER_LINK}>
                Admin
              </Link>
            ) : null}
            <Link href="/studio" className={HEADER_LINK}>
              Studio
            </Link>
            <Link href="/docs" className={HEADER_LINK}>
              Docs
            </Link>
            <SignOutButton guest={guest} />
          </nav>
        </header>

        {guest ? (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 rounded-card border border-warning/40 bg-warning/10 px-4 py-3.5 sm:px-5">
            <div className="min-w-0 max-w-prose text-sm leading-relaxed">
              <p className="font-medium text-ink">Only this browser can open this account.</p>
              <p className="mt-0.5 text-muted">
                Add an email to keep your rules and lessons and to open them anywhere. Clearing this browser&apos;s cookies
                before then locks you out.
              </p>
            </div>
            <Link href="/login?next=/dashboard" className="btn-primary w-full whitespace-nowrap sm:w-auto">
              Add your email
            </Link>
          </div>
        ) : null}

        {/* For an account already at work: what is on record and what waits, before any panel. */}
        {connected ? (
          <p className="mt-5 max-w-prose text-[15px] leading-relaxed text-muted">
            Tact has <span className="text-ink">{countOf(agent.runs.length, "run")}</span> and{" "}
            <span className="text-ink">{countOf(agent.memories.length, "memory", "memories")}</span> on record for this
            account.{" "}
            {waiting > 0 ? (
              <>
                <a href="#work-focus" className="link-underline text-ink">
                  {countOf(waiting, "run")} to revisit
                </a>
                .{" "}
              </>
            ) : agent.runs.length > 0 ? (
              "No run is waiting on you. "
            ) : null}
            {metered && !nearLimit ? (
              <>
                <a href="#usage" className="link-underline text-ink">
                  {count(quota.remaining)} of {count(quota.limit)} calls left
                </a>{" "}
                until {resetDate}.
              </>
            ) : null}
          </p>
        ) : null}

        {!account.giftUntil && checkout === "success" ? (
          <div role="status" className="mt-6 max-w-prose rounded-card border border-success/40 bg-success/10 px-4 py-3 text-sm leading-relaxed text-ink">
            Checkout complete. Your plan updates as soon as Stripe confirms the subscription. Refresh in a few
            seconds.
          </div>
        ) : null}

        {nearLimit ? (
          <div
            className={`mt-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 rounded-card border px-4 py-3.5 sm:px-5 ${
              atLimit ? "border-danger/50 bg-danger/10" : "border-warning/40 bg-warning/10"
            }`}
          >
            <div className="min-w-0 max-w-prose text-sm leading-relaxed">
              <p className="font-medium text-ink">
                {atLimit
                  ? `You have used all ${count(quota.limit)} calls for this month.`
                  : `${count(quota.used)} of ${count(quota.limit)} calls used this month. ${count(quota.remaining)} left.`}
              </p>
              <p className="mt-0.5 text-muted">
                {atLimit ? (
                  <>
                    Until {resetDate}, <code className={TOOL_NAME}>start</code> still returns your rules, permissions
                    and known traps. The plan, skills and routing wait.
                  </>
                ) : (
                  `The count resets on ${resetDate}.`
                )}
              </p>
            </div>
            {upgradeLink}
          </div>
        ) : null}

        <div className="mt-8">
          <ActivationPanel
            initialClient={installClient(client)}
            baseUrl={base}
            initialKey={initialKey}
            activated={connected}
            result={latestRunReceipt(agent.runs)}
            runs={agent.runs.length}
            rules={ruleCount}
          />
        </div>

        {agent.runs.length > 0 ? (
          <div className="mt-4"><DashboardWorkFocus runs={agent.runs} filter={work} page={workPage} /></div>
        ) : null}

        {nothingKept ? (
          <section aria-labelledby="after-heading" className="mt-10 border-t border-line/40 pt-8">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h2 id="after-heading" className="font-heading text-xl tracking-tight">
                After the first task
              </h2>
              <Link href="/docs#loop" className="inline-flex min-h-10 items-center text-sm text-muted link-underline hover:text-ink">
                How the loop works
              </Link>
            </div>
            <p className="max-w-prose text-sm leading-relaxed text-muted">
              This page fills in from what your agent sends, starting with its first run.
            </p>
            <ul className="mt-5 grid gap-x-10 gap-y-5 md:grid-cols-3">
              <li className="min-w-0">
                <h3 className={SUB_HEADING}>Runs</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  Each task your agent starts, with its goal and what it reported at the end. Your plan keeps the
                  last {count(limits.agent.runHistory)}.
                </p>
              </li>
              <li className="min-w-0">
                <h3 className={SUB_HEADING}>What it has learned</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  Rules you state and fixes your agent reports. Your agent gets them back at the start of the next
                  task. Your plan keeps {count(MEMORY_LIMITS[account.plan])}.
                </p>
              </li>
              <li className="min-w-0">
                <h3 className={SUB_HEADING}>Work to revisit</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  Runs that never reported a finish, or finished partly, with the steps that remain.
                </p>
              </li>
            </ul>
          </section>
        ) : (
          <div className="mt-4">
            <AgentSection
              plan={account.plan}
              inventory={agent.inventory}
              runs={agent.runs}
              memories={agent.memories}
              skills={agent.skills}
            />
            <div className="mt-4">
              <TrainingPanel view={training} />
            </div>
          </div>
        )}

        {/* Usage: what is left, what counts, the last 14 days, the plan. */}
        <section id="usage" aria-labelledby="usage-heading" className="card mt-10 scroll-mt-24">
          <div className="grid lg:grid-cols-12">
            <div className="min-w-0 p-5 sm:p-6 lg:col-span-5 lg:border-r lg:border-line/40">
              <h2 id="usage-heading" className="font-heading text-xl tracking-tight">
                Usage and plan
              </h2>

              <p className="eyebrow mt-5">{metered ? "Calls left this month" : "Calls this month"}</p>
              <p className="mt-1 font-heading text-6xl leading-none tracking-tight">
                {count(metered ? quota.remaining : quota.used)}
                {metered ? (
                  <span className="ml-2 font-body text-base tracking-normal text-muted">of {count(quota.limit)}</span>
                ) : null}
              </p>

              {metered ? (
                <>
                  <div
                    role="meter"
                    aria-labelledby="quota-label"
                    aria-valuemin={0}
                    aria-valuemax={quota.limit}
                    aria-valuenow={Math.min(quota.used, quota.limit)}
                    aria-valuetext={`${count(quota.used)} of ${count(quota.limit)} calls used`}
                    className={`mt-5 h-2 overflow-hidden rounded-full ${meter.track}`}
                  >
                    <div
                      className={`h-full rounded-full ${meter.fill}`}
                      style={{ width: quota.used > 0 ? `max(${usagePercent}%, 0.5rem)` : 0 }}
                    />
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm text-muted">
                    <p>
                      <span id="quota-label">Quota used this month</span>{" "}
                      <span className="text-ink">
                        {count(quota.used)}
                        <span className="text-muted"> / {count(quota.limit)}</span>
                      </span>
                    </p>
                    <p>
                      Resets {resetDate}
                      {daysToReset > 0 ? `, in ${countOf(daysToReset, "day")}` : ""}
                    </p>
                  </div>
                </>
              ) : (
                <p className="mt-3 text-sm leading-relaxed text-muted">
                  {account.admin ? "Owner account: no monthly cap." : "No monthly cap."}
                </p>
              )}
              {quota.used > summary.billable ? (
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  The count includes calls that started and have not finished.
                </p>
              ) : null}

              <div className="mt-6 border-t border-line/30 pt-5">
                <h3 className={SUB_HEADING}>What counts as a call</h3>
                <dl className="mt-2 space-y-2 text-sm leading-relaxed">
                  <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3">
                    <dt className="text-ink">1 call</dt>
                    <dd className="text-muted">
                      A <code className={TOOL_NAME}>start</code>, which opens a run. Each design tool call.
                    </dd>
                  </div>
                  <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3">
                    <dt className="text-ink">Free</dt>
                    <dd className="text-muted">
                      <code className={TOOL_NAME}>finish</code>, <code className={TOOL_NAME}>setup</code>, saved skills
                      and the other agent tools. A repeat answered from cache
                      {summary.cached > 0 ? `: ${count(summary.cached)} this month` : ""}.
                    </dd>
                  </div>
                </dl>
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  Up to {count(limits.rateLimitPerMinute)} requests a minute.
                  {!account.admin && unlimited.length > 0 ? ` Never counted on your plan: ${unlimited.join(", ")}.` : ""}
                </p>
              </div>
            </div>

            <div className="flex min-w-0 flex-col border-t border-line/40 p-5 sm:p-6 lg:col-span-7 lg:border-t-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h3 className={SUB_HEADING}>Calls, last 14 days</h3>
                {callsInWindow > 0 ? (
                  <p className="meta">
                    {count(callsInWindow)} completed, {count(billableInWindow)} counted
                  </p>
                ) : null}
              </div>
              {/* With no calls yet, the frame fills the column and says what will be drawn in it. */}
              <div className={callsInWindow === 0 ? "mt-4 flex-1" : "mt-3"}>
                <UsageChart
                  days={days}
                  empty={
                    <>
                      <p className="font-heading text-base text-ink">No completed calls yet</p>
                      <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted">
                        {connected ? "Give your agent a task." : "Connect your agent above and give it a task."} A run
                        is one call, and each day&apos;s calls are drawn here once they finish.
                      </p>
                      <Link
                        href="/docs#loop"
                        className="mt-1 inline-flex min-h-10 items-center text-sm text-accent link-underline"
                      >
                        Read how a run works
                      </Link>
                    </>
                  }
                />
              </div>

              {byTool.length > 0 ? (
                <div className="mt-5 border-t border-line/30 pt-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h3 className={SUB_HEADING}>This month by tool</h3>
                    <p className="meta">Completed calls, {summary.period}</p>
                  </div>
                  <ul className="mt-3 space-y-2">
                    {toolRows.map(([tool, calls]) => (
                      <li key={tool} className="grid grid-cols-[8rem_minmax(0,1fr)_2.5rem] items-center gap-x-3 text-[13px] sm:grid-cols-[11rem_minmax(0,1fr)_2.5rem]">
                        <span className="font-mono text-xs text-muted [overflow-wrap:anywhere]">{tool}</span>
                        <span aria-hidden="true" className="h-2">
                          <span
                            className="block h-full rounded-r-[4px] bg-accent/75"
                            style={{ width: `max(${(calls / toolMax) * 100}%, 2px)` }}
                          />
                        </span>
                        <span className="text-right tabular-nums text-ink">{count(calls)}</span>
                      </li>
                    ))}
                  </ul>
                  {otherTools.length > 0 ? (
                    <p className="meta mt-2">
                      {countOf(otherTools.length, "other tool")}:{" "}
                      {countOf(otherTools.reduce((sum, [, calls]) => sum + calls, 0), "call")}.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          <div className="grid gap-x-10 gap-y-5 border-t border-line/40 p-5 sm:p-6 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-7">
              <h3 className={SUB_HEADING}>{account.admin ? "Access" : "Your plan"}</h3>
              <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">
                {planName}:{" "}
                {account.giftUntil ? `No charge through ${account.giftUntil}. ` : onFreeTime
                  ? account.growth?.by_friends
                    ? "Free while the friends you invited pay for a plan. "
                    : `${countOf(freeTime!.days_left, "day")} left, until ${formatDate(freeTime!.ends_at!)}. `
                  : trial ? `${countOf(trial.days_left, "day")} left, until ${formatDate(trial.ends_at)}. ` : limits.priceMonthly > 0 ? `${formatUsd(limits.priceMonthly)} a month, ` : ""}
                {limits.callsPerMonth.toLocaleString("en-US")} calls a month
                {referral.bonus_calls > 0 ? `, plus ${referral.bonus_calls.toLocaleString("en-US")} from referrals` : ""}.
              </p>
              <ul className="mt-3 max-w-prose list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted marker:text-accent">
                {limits.features.slice(0, 3).map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
                {onFreeTime ? <li>Nothing is charged. If you start paying, the days left wait. When they end you are on Free, and your rules, lessons and saved skills stay</li> : trial ? <li>No card on file. When it ends you are on Free and Tact keeps everything it learned</li> : null}
                {invites?.seat && account.paid_plan !== "free" ? <li>One of the first {FOUNDING.seats} paying customers: this price stays while you keep the plan</li> : null}
              </ul>
            </div>

            <div className="min-w-0 space-y-3 lg:col-span-5">
              {account.admin ? (
                <p className="text-sm leading-relaxed text-muted">
                  Owner account: every tool and no monthly cap. No billing needed.
                </p>
              ) : account.giftUntil ? (
                <p className="text-sm text-muted">No card or automatic renewal. Access returns to Free when the gift ends unless you have other access.</p>
              ) : account.paid_plan === "free" ? (
                <>
                  {billingEnabled ? (
                    <Link href={`/pricing?buy=${nextPlan?.plan}`} className="btn-ghost w-full sm:w-auto">
                      Get {nextPlan?.name} for {formatUsd(nextPlan?.price_monthly_usd ?? 0)} a month
                    </Link>
                  ) : (
                    <p className="text-sm leading-relaxed text-muted">
                      Paid plans are not open yet.{" "}
                      <Link href="/pricing#waitlist" className="text-ink link-underline">
                        Join the waitlist
                      </Link>{" "}
                      and we write to you once, when they are.
                    </p>
                  )}
                  <p>
                    <Link href="/pricing" className="inline-flex min-h-10 items-center text-sm text-muted link-underline hover:text-ink">
                      Compare plans
                    </Link>
                  </p>
                </>
              ) : user.stripe_customer_id && billingEnabled ? (
                <PortalButton />
              ) : (
                <p className="text-sm leading-relaxed text-muted">
                  {billingEnabled ? (
                    "Your paid plan is active. Manage billing appears here once Stripe confirms the payment."
                  ) : (
                    <>
                      You cannot change your plan here yet.{" "}
                      <Link href="/contact" className="text-ink link-underline">
                        Write to us
                      </Link>{" "}
                      and we change it for you.
                    </>
                  )}
                </p>
              )}

              {!account.giftUntil && account.subscription?.current_period_end ? (
                <p className="meta">Renews {formatDate(account.subscription.current_period_end)}</p>
              ) : null}

              {devMode ? <DevPlanSwitch current={account.plan} /> : null}
            </div>
          </div>
        </section>

        {showInvites ? (
          <div id="invite" className="mt-4 scroll-mt-24">
            <InvitePanel
              link={referralLink}
              view={invites}
              open={inviting}
              bonusCalls={referral.bonus_calls}
              callsEach={REFERRAL_BONUS}
              maxCallFriends={MAX_REWARDED}
            />
          </div>
        ) : null}

        <div className="mt-4">
          <RecentCalls recent={recent} />
        </div>

        <div className="mt-10">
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

        {/* Settings as one list, with the irreversible one set apart below it. */}
        <section id="account" aria-labelledby="account-heading" className="mt-10 scroll-mt-24">
          <h2 id="account-heading" className="font-heading text-2xl tracking-tight">
            Account
          </h2>
          <div className="card mt-4 divide-y divide-line/40">
            <ConnectedApps grants={await listGrants(getStore(), user.id).catch(() => [])} />

            {showConnections ? (
              <AccountRow
                id="connections-heading"
                title="Connections"
                about="Let your clients read public facts about one GitHub repository and branch, such as the head commit."
              >
                <a className="btn-ghost w-full sm:w-auto" href="/dashboard/connections">
                  {connection?.saved ? "Manage the GitHub branch check" : "Set up the GitHub branch check"}
                </a>
              </AccountRow>
            ) : null}

            <ImportContext />
            {partnerProgram() && <a className="btn-ghost" href="/dashboard/partners">Creator partners</a>}

            {inviting ? null : (
              <ReferralCard
                link={referralLink}
                active={referral.active_referrals}
                bonus={referral.bonus_calls}
                perReferral={REFERRAL_BONUS}
                max={MAX_REWARDED}
              />
            )}

            <SharingSetting initial={await sharingEnabled(getStore(), user.id)} />
          </div>

          <div className="mt-4">
            <DeleteAccount email={user.email} />
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
