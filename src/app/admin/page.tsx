import { program as partnerProgram, reviewer } from "@/lib/partners/config";
import { activationCounts, type ActivationCounts } from "@/lib/activation-counts";
import { TOOLS } from "@/lib/tools";
import { accountQuery, pageSize, signupSnapshot, statuses } from "@/lib/operator";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LeadStatusButton } from "@/components/lead-status-button";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { requireUser } from "@/lib/auth/server";
import { formatDateTime } from "@/lib/format";
import { isAdmin } from "@/lib/leads";
import { metadataFor, PAGE_SEO } from "@/lib/seo";
import { getStore, type Store } from "@/lib/store";
import { channelReport } from "@/lib/channels";
import { AdminImprove } from "@/components/admin-improve";
import { JourneyPanel } from "@/components/journey-panel";
import { OfferPreview } from "@/components/offer-preview";
import { journeyReport } from "@/lib/agent/journey";
import { weeklyReport } from "@/lib/agent/improve";
import { listRuns } from "@/lib/agent/run";

export const dynamic = "force-dynamic";
export const metadata: Metadata = metadataFor(PAGE_SEO.admin);

type Params = { view?: string; kind?: string; page?: string; status?: string };

/** A link that switches the view or the filter: the current one is marked, none of them is a call to action. */
const SWITCH = "inline-flex min-h-10 items-center gap-2 rounded-control border px-3 text-sm transition hover:text-ink";
const SWITCH_ON = "border-line/70 bg-elevated text-ink";
const SWITCH_OFF = "border-line/40 text-muted";
const QUIET_LINK = "inline-flex min-h-10 items-center rounded-control border border-line/60 px-4 text-[13px] font-medium text-ink transition hover:border-ink/40";

export default async function AdminPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requireUser("/admin");
  if (!isAdmin(user.email)) notFound();
  const partners = partnerProgram();
  const params = await searchParams;
  const leads = params.view === "leads" || !!params.kind;
  const offer = !leads && params.view === "offer";
  const store = getStore();
  return (
    <>
      <SiteNav variant="minimal" />
      <main id="main-content" tabIndex={-1} className="container-page py-8 sm:py-10">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <p className="text-sm text-muted">
              <a href="/dashboard" className="link-underline hover:text-ink">Dashboard</a>
              <span className="mx-2 text-line" aria-hidden="true">/</span>
              Operator
            </p>
            <h1 className="mt-1 font-heading text-4xl tracking-tight">{leads ? "Lead inbox" : offer ? "Invites and founding places" : "Accounts"}</h1>
          </div>
          <nav aria-label="Operator views" className="flex flex-wrap gap-2">
            {partners && reviewer(user, partners) && <a href="/admin/partners" className={SWITCH}>Partners</a>}
            <a href="/admin/crm" className={SWITCH}>CRM</a>
            <a href="/admin/gifts" className={SWITCH}>Gifts</a>
            <a href="/admin/reset" className={SWITCH}>Password reset</a>
            <a href="/admin" aria-current={!leads && !offer ? "page" : undefined} className={`${SWITCH} ${leads || offer ? SWITCH_OFF : SWITCH_ON}`}>Accounts</a>
            <a href="/admin?view=leads" aria-current={leads ? "page" : undefined} className={`${SWITCH} ${leads ? SWITCH_ON : SWITCH_OFF}`}>Leads</a>
            <a href="/admin?view=offer" aria-current={offer ? "page" : undefined} className={`${SWITCH} ${offer ? SWITCH_ON : SWITCH_OFF}`}>Offer</a>
          </nav>
        </header>
        {leads ? <Leads store={store} requested={params.kind} /> : offer ? <OfferPreview store={store} /> : <Accounts actor={user.email} store={store} params={params} />}
      </main>
      <SiteFooter />
    </>
  );
}

const utc = (stamp: string) => new Date(stamp).toISOString().slice(0, 16).replace("T", " ");
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

async function Accounts({ actor, store, params }: { actor: string; store: Store; params: Params }) {
  const query = accountQuery(params.page, params.status);
  const page = query.offset / pageSize + 1;
  const href = (n: number) => `/admin?page=${n}${query.status ? "&status=" + query.status : ""}`;
  const now = new Date();
  const [journey, counts, rows, channels, improve] = await Promise.all([
    page === 1 && !query.status ? journeyReport(store, (from, id) => listRuns(from, id, 200), now).catch(() => null) : undefined,
    page === 1 && !query.status ? activationCounts(store, { actor, until: now.toISOString(), tools: Object.keys(TOOLS) }) : undefined,
    store.accountPage(query).catch(() => null),
    page === 1 && !query.status ? channelReport(store, now).catch(() => null) : undefined,
    page === 1 && !query.status ? weeklyReport(store, now).catch(() => null) : undefined,
  ]);
  const fallback = counts === null ? await signupSnapshot(store, now) : null;
  return (
    <>
      {counts && <ActivationPanel rows={counts} until={now.toISOString()} />}
      {fallback && <section aria-label="Account overview">
        <h2 className="font-heading text-xl">Activation unavailable</h2>
        <p>Registrations including internal accounts as of {utc(fallback.until)} UTC, excluding deletions</p>
        {fallback.windows.map(({ days, count }) => <p key={days}>Last {days} days · {count ?? "Unavailable"}</p>)}
        <a className="link-underline" href="/admin">Retry</a>
      </section>}
      {counts === undefined && <a href="/admin" className="link-underline">View account activation</a>}
      {journey !== undefined && <div className="mt-10"><JourneyPanel report={journey} /></div>}
      {improve !== undefined && <div className="mt-10"><AdminImprove report={improve} /></div>}
      <section aria-labelledby="directory" className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="directory" className="font-heading text-xl tracking-tight">Registered accounts</h2>
          <form action="/admin" className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-sm">Subscription status
              <select name="status" defaultValue={query.status ?? ""} className="min-h-10 rounded-control border border-line/50 bg-background px-3">
                <option value="">All statuses</option>
                {statuses.map(s => <option key={s} value={s}>{sentence(s.replaceAll("_", " "))}</option>)}
              </select>
            </label>
            <button className={QUIET_LINK}>Apply</button>
          </form>
        </div>
        <p className="my-3 max-w-prose text-sm leading-relaxed text-muted">Newest first, times in UTC. Registration does not confirm login access. Stored subscriptions may be stale. Evidence dates reflect agent reports in retained work, without independent verification.</p>
        {rows === null ? <p className="text-sm">Account source unavailable. Refresh to retry.</p> : rows.length === 0 ? <p className="text-sm">No accounts on this page.</p> :
          <ul className="divide-y divide-line/30 rounded-card border border-line/40">
            {rows.slice(0, pageSize).map(row => (
              <li key={row.email} className="grid gap-x-6 gap-y-2 p-4 text-sm sm:grid-cols-[minmax(0,1.4fr)_1fr_1fr]">
                <div className="min-w-0 [overflow-wrap:anywhere]"><strong className="font-medium">{row.email}</strong><p className="text-muted">Registered {utc(row.created_at)}</p></div>
                <div>{row.subscription ? <><p>{sentence(row.subscription.plan)}, {row.subscription.status.replaceAll("_", " ")}</p>
                  <p className="text-muted">Updated {utc(row.subscription.updated_at)}</p></> : <p className="text-muted">No subscription record</p>}</div>
                <div><p className="text-muted">Latest evidence</p>{row.evidence === undefined ? "Unavailable" : row.evidence ? utc(row.evidence) : "None retained"}</div>
              </li>
            ))}
          </ul>}
        <nav aria-label="Account pages" className="mt-4 flex flex-wrap items-center justify-end gap-3 text-sm">
          {page > 1 && <a className={QUIET_LINK} href={href(page - 1)}>Previous</a>}
          Page {page}
          {rows && rows.length > pageSize && <a className={QUIET_LINK} href={href(page + 1)}>Next</a>}
        </nav>
      </section>
      {channels !== undefined && (
        <section className="mt-10" aria-labelledby="channels-heading">
          <h2 id="channels-heading" className="font-heading text-xl tracking-tight">
            Signup attribution
          </h2>
          <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">
            Monthly campaign counters, in UTC. Coverage can be partial. These counts may include deleted accounts and can lag registrations.
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {channels === null && <p className="text-sm">Channel source unavailable. Reload to retry.</p>}
            {channels?.map((month) => (
              <div key={month.month} className="card p-4">
                <h3 className="text-sm font-medium text-ink">{month.month}</h3>
                {month.rows.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">No channel data recorded.</p>
                ) : (
                  <table className="mt-2 w-full text-sm">
                    <tbody>
                      {month.rows.map((row) => (
                        <tr key={row.channel} className="border-t border-line/40">
                          <td className="py-1.5 text-muted [overflow-wrap:anywhere]">{row.channel}</td>
                          <td className="py-1.5 text-right tabular-nums text-ink">{row.signups}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

async function Leads({ store, requested }: { store: Store; requested?: string }) {
  const kind = requested === "waitlist" || requested === "contact" ? requested : undefined;
  const [counts, leads] = await Promise.all([store.countLeads(), store.listLeads({ kind, limit: 200 })]);
  const filters = [
    { label: "All", count: counts.waitlist + counts.contact, href: "/admin?view=leads", active: !kind },
    { label: "Waitlist", count: counts.waitlist, href: "/admin?kind=waitlist", active: kind === "waitlist" },
    { label: "Contact", count: counts.contact, href: "/admin?kind=contact", active: kind === "contact" },
  ];

  return (
    <>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-heading text-xl tracking-tight">Waitlist and contact</h2>
            <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">Waitlist entries are requests for access. Contact messages need a reply. Follow up separately, then mark done. Showing the latest 200 in this view.</p>
          </div>
          {/* A file download, not a page: a plain anchor. */}
          <a href={`/api/admin/leads?format=csv${kind ? `&kind=${kind}` : ""}`} className={QUIET_LINK}>
            Export leads CSV
          </a>
        </div>

        <nav aria-label="Filter leads" className="mt-6 flex flex-wrap gap-2">
          {filters.map((filter) => (
            <a
              key={filter.href}
              href={filter.href}
              aria-current={filter.active ? "page" : undefined}
              className={`${SWITCH} ${filter.active ? SWITCH_ON : SWITCH_OFF}`}
            >
              {filter.label} <span className="text-xs tabular-nums">{filter.count}</span>
            </a>
          ))}
        </nav>

        {leads.length === 0 ? (
          <p className="mt-8 max-w-prose text-sm leading-relaxed text-muted">
            No leads in this view. Waitlist requests and contact messages are listed here as they arrive.
          </p>
        ) : (
          <ul className="mt-6 divide-y divide-line/30 rounded-card border border-line/40">
            {leads.map((lead) => (
              <li key={lead.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p className="text-sm text-ink">
                    <a href={`mailto:${lead.email}`} className="link-underline">
                      {lead.email}
                    </a>
                    {lead.name ? <span className="ml-2 text-muted">{lead.name}</span> : null}
                  </p>
                  <p className="meta mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                    <span className="text-ink/85">{sentence(lead.kind)}</span>
                    {lead.plan ? <span>Plan: {lead.plan}</span> : null}
                    {lead.topic ? <span>Topic: {lead.topic}</span> : null}
                    {lead.source ? <span>From {lead.source}</span> : null}
                    <span>{formatDateTime(lead.created_at)} UTC</span>
                  </p>
                  {lead.message ? <p className="mt-2 max-w-prose whitespace-pre-wrap text-sm leading-relaxed text-muted">{lead.message}</p> : null}
                </div>
                <LeadStatusButton id={lead.id} initial={lead.status} />
              </li>
            ))}
          </ul>
        )}
    </>
  );
}

function ActivationPanel({ rows, until }: { rows: ActivationCounts[]; until: string }) {
  const metrics = [
    ["Registered", "registered"], ["Outside accounts", "outside"], ["Guests, no email yet", "guests"],
    ["Completed start", "started"], ["No start receipt", "missing"], ["Tool result", "result"],
    ["No call receipt", "silent"], ["Active subscription", "active"],
  ] as const;
  return (
    <section aria-labelledby="activation" className="max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="activation" className="font-heading text-xl">Account activation</h2>
        <a className="inline-flex min-h-11 items-center link-underline text-sm" href="/admin">Refresh</a>
      </div>
      <p className="text-sm text-muted">Grouped by signup date · {utc(until)} UTC</p>
      <table className="my-4 w-full table-fixed text-sm tabular-nums">
        <caption className="sr-only">Distinct accounts by rolling signup window</caption>
        <thead><tr className="text-right text-muted">
          <th scope="col" className="w-[42%] text-left">Signups</th>
          <th scope="col">All</th><th scope="col">30 days</th><th scope="col">7 days</th>
        </tr></thead>
        <tbody>{metrics.map(([label, key]) => (
          <tr key={key} className="border-t border-line/40">
            <th scope="row" className="py-3 pr-1 text-left font-normal">{label}</th>
            {rows.map(row => <td key={row.days} className="text-right [overflow-wrap:anywhere]">{key === "missing" ? row.outside - row.started : row[key]}</td>)}
          </tr>
        ))}</tbody>
      </table>
      <p className="text-sm leading-relaxed text-muted">“All” covers remaining accounts. Lifetime signups including deleted accounts are unknown. Use the outside total in each column as the denominator for the rows below it. Each account counts once per row.</p>
      <p className="mt-2 text-sm leading-relaxed text-muted">Active means a stored active Pro or Builder subscription with a Stripe subscription ID. Verified paying customers unknown. Check successful payments in Stripe.</p>
      <details className="mt-2 text-sm leading-relaxed text-muted">
        <summary className="cursor-pointer py-3 text-ink">How to read these counts</summary>
        <ul className="list-disc space-y-2 pl-5">
          <li>Outside excludes known admins, internal addresses and reserved test domains. Guests connected without an email and are part of the outside total. Unmarked tests may remain. Leads and public demos don’t count.</li>
          <li>Completed start counts accounts with a recorded MCP start, including terminal tests. Tool result counts a first recorded result from a current catalog tool over MCP or API, including cache hits. This is a proxy for useful work. It cannot prove value or task completion.</li>
          <li>No start receipt includes people who used another tool without a recorded start. No call receipt means no completed usage row. Never connected is unknown. Some calls are unmetered, history can expire, and older backfilled rows may include abandoned holds.</li>
          <li>Windows use the last 7 or 30 days of registrations. Activity uses all retained receipts through the time shown. Subscription status is the latest local record and may lag Stripe.</li>
        </ul>
      </details>
    </section>
  );
}
