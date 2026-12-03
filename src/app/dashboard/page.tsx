import type { Metadata } from "next";
import Link from "next/link";
import { ConversionEvents } from "@/components/conversion-events";
import { DevPlanSwitch } from "@/components/dev-plan-switch";
import { EmptyState } from "@/components/empty-state";
import { KeyPanel } from "@/components/key-panel";
import { PortalButton } from "@/components/portal-button";
import { SignOutButton } from "@/components/sign-out-button";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { UsageChart } from "@/components/usage-chart";
import { loadCurrentAccount } from "@/lib/account";
import { requireUser } from "@/lib/auth/server";
import { appUrl, authMode, stripeReadiness } from "@/lib/env";
import { displayKey } from "@/lib/keys";
import { planLabel, planLimits } from "@/lib/plans";
import { unlimitedToolsFor } from "@/lib/tool-plans";
import { metadataFor, PAGE_SEO } from "@/lib/seo";
import { loadDashboardData } from "@/lib/dashboard";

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
  const { quota, summary, days, keys, recent } = await loadDashboardData(user.id, account.plan);

  const activeKey = keys.find((key) => !key.revoked_at) ?? null;
  const usagePercent = Math.min(100, Math.round((quota.used / quota.limit) * 100));
  const resetDate = quota.resets_at.slice(0, 10);
  const billingEnabled = stripeReadiness().ready;
  const devMode = authMode() === "dev";
  const base = appUrl();
  const byTool = Object.entries(summary.by_tool).sort((a, b) => b[1] - a[1]);

  return (
    <>
      <SiteNav variant="minimal" />
      <main className="container-page py-10">
        <ConversionEvents plan={account.plan} checkoutSuccess={checkout === "success"} />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Account</p>
            <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight">Dashboard</h1>
            <p className="mt-1 text-sm text-muted">
              {user.email}
              <span className="mx-2 text-line">/</span>
              <span className="text-ink">{planLabel(account.plan)}</span>
              {account.subscription?.status ? (
                <span className="ml-2 font-mono text-[10px] uppercase tracking-wide text-muted">
                  {account.subscription.status}
                </span>
              ) : null}
            </p>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/docs" className="text-sm text-muted transition hover:text-ink">
              Docs
            </Link>
            <SignOutButton />
          </div>
        </div>

        {checkout === "success" ? (
          <div className="mt-6 rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm text-ink">
            Checkout complete. Your plan updates as soon as Stripe confirms the subscription — refresh in a few
            seconds.
          </div>
        ) : null}

        {/* Stats */}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card p-5">
            <p className="eyebrow">Calls this month</p>
            <p className="mt-2 font-heading text-3xl font-semibold tracking-tight">
              {quota.used.toLocaleString("en-US")}
              <span className="text-base font-normal text-muted"> / {quota.limit.toLocaleString("en-US")}</span>
            </p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line/40">
              <div
                className={`h-full rounded-full ${usagePercent > 85 ? "bg-warning" : "bg-accent"}`}
                style={{ width: `${usagePercent}%` }}
              />
            </div>
            {quota.used === 0 ? (
              <p className="mt-2 text-[11px] leading-relaxed text-muted">Your first call will appear here.</p>
            ) : null}
          </div>
          <div className="card p-5">
            <p className="eyebrow">Remaining</p>
            <p className="mt-2 font-heading text-3xl font-semibold tracking-tight">
              {quota.remaining.toLocaleString("en-US")}
            </p>
            <p className="mt-1 text-xs text-muted">Resets {resetDate}</p>
          </div>
          <div className="card p-5">
            <p className="eyebrow">Plan</p>
            <p className="mt-2 font-heading text-3xl font-semibold tracking-tight">{planLabel(account.plan)}</p>
            <p className="mt-1 text-xs text-muted">
              {limits.rateLimitPerMinute} req/min
              {unlimited.length > 0 ? ` · ${unlimited.join(", ")} unlimited` : ""}
            </p>
          </div>
          <div className="card p-5">
            <p className="eyebrow">Cache hits</p>
            <p className="mt-2 font-heading text-3xl font-semibold tracking-tight">{summary.cached}</p>
            <p className="mt-1 text-xs text-muted">Free — never counted against quota</p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          {/* Usage */}
          <section className="card p-5" aria-labelledby="usage-heading">
            <div className="flex items-center justify-between">
              <h2 id="usage-heading" className="font-heading text-lg font-semibold tracking-tight">
                Calls, last 14 days
              </h2>
              <span className="font-mono text-[10px] uppercase tracking-wide text-muted">
                {summary.total} total · {summary.billable} billable
              </span>
            </div>
            <div className="mt-6">
              {summary.total === 0 ? (
                <EmptyState
                  compact
                  title="No calls yet"
                  body="Create a key, then run a tool from your agent or curl. Cached and billable calls both appear here."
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
            {byTool.length > 0 ? (
              <div className="mt-6 flex flex-wrap gap-2 border-t border-line/30 pt-4">
                {byTool.map(([tool, count]) => (
                  <span
                    key={tool}
                    className="rounded-full border border-line/40 px-2.5 py-1 font-mono text-[10.5px] text-muted"
                  >
                    {tool} <span className="text-ink">{count}</span>
                  </span>
                ))}
              </div>
            ) : null}
          </section>

          {/* Plan */}
          <section className="card flex flex-col p-5" aria-labelledby="plan-heading">
            <h2 id="plan-heading" className="font-heading text-lg font-semibold tracking-tight">
              Plan &amp; billing
            </h2>
            <p className="mt-1 text-sm text-muted">
              {planLabel(account.plan)} · ${limits.priceMonthly}/mo ·{" "}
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
              {account.plan === "free" ? (
                <Link
                  href="/pricing"
                  className="block w-full rounded-full bg-accent py-2.5 text-center text-sm font-medium text-accent-ink"
                >
                  Upgrade
                </Link>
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
                  renews {account.subscription.current_period_end.slice(0, 10)}
                </p>
              ) : null}

              {devMode ? <DevPlanSwitch current={account.plan} /> : null}
            </div>
          </section>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.3fr]">
          <KeyPanel
            initial={{
              masked: activeKey ? displayKey(activeKey) : null,
              createdAt: activeKey?.created_at ?? null,
            }}
          />

          <section className="card p-5" aria-labelledby="recent-heading">
            <div className="flex items-center justify-between">
              <h2 id="recent-heading" className="font-heading text-lg font-semibold tracking-tight">
                Recent calls
              </h2>
              <Link href="/docs" className="font-mono text-[10px] uppercase tracking-wide text-muted hover:text-ink">
                API docs
              </Link>
            </div>
            {recent.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  compact
                  title="No calls recorded"
                  body="The first successful tool call — cached or billable — shows up here with its latency and billing status."
                />
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line/30 font-mono text-[10px] uppercase tracking-wide text-muted">
                      <th scope="col" className="pb-2 pr-3 font-normal">
                        Tool
                      </th>
                      <th scope="col" className="pb-2 pr-3 font-normal">
                        When
                      </th>
                      <th scope="col" className="pb-2 pr-3 font-normal">
                        Latency
                      </th>
                      <th scope="col" className="pb-2 font-normal">
                        Billed
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {recent.map((entry) => (
                      <tr key={entry.id} className="border-b border-line/20 last:border-0">
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-ink">{entry.tool}</td>
                        <td className="py-2.5 pr-3 text-muted">
                          {new Date(entry.created_at).toISOString().slice(5, 16).replace("T", " ")}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-muted">{entry.latency_ms}ms</td>
                        <td className="py-2.5">
                          {entry.cached ? (
                            <span className="rounded-full border border-line/40 px-2 py-0.5 font-mono text-[10px] text-muted">
                              cache
                            </span>
                          ) : entry.billable ? (
                            <span className="font-mono text-[10px] text-ink">1 call</span>
                          ) : (
                            <span className="font-mono text-[10px] text-muted">free</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Connect */}
        <section className="card mt-4 p-5" aria-labelledby="connect-heading">
          <h2 id="connect-heading" className="font-heading text-lg font-semibold tracking-tight">
            Connect an agent
          </h2>
          <p className="mt-1 text-sm text-muted">
            Replace <code className="font-mono text-ink">tsk_live_YOUR_KEY</code> with the key above. The endpoint is
            stateless; nothing to host.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
            <pre tabIndex={0} className="code-block">
              <code>{`claude mcp add --transport http taste ${base}/api/mcp \\
  --header "Authorization: Bearer tsk_live_YOUR_KEY"`}</code>
            </pre>
            <pre tabIndex={0} className="code-block">
              <code>{`curl -s ${base}/api/v1/pick_colors \\
  -H "Authorization: Bearer tsk_live_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"mood":"calm, premium","scheme":"dark"}'`}</code>
            </pre>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
