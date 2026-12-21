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

export const dynamic = "force-dynamic";
export const metadata: Metadata = metadataFor(PAGE_SEO.admin);

type Params = { view?: string; kind?: string; page?: string; status?: string };

export default async function AdminPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requireUser("/admin");
  if (!isAdmin(user.email)) notFound();
  const params = await searchParams;
  const leads = params.view === "leads" || !!params.kind;
  const store = getStore();
  return (
    <>
      <SiteNav variant="minimal" />
      <main id="main-content" tabIndex={-1} className="container-page py-10">
        <p className="eyebrow">Operator</p>
        <div className="mb-7 mt-2 flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-heading text-3xl tracking-tight">{leads ? "Lead inbox" : "Accounts"}</h1>
          <nav aria-label="Operator views" className="flex gap-2">
            <a href="/admin" aria-current={!leads ? "page" : undefined} className={leads ? "btn-ghost" : "btn-primary"}>Accounts</a>
            <a href="/admin?view=leads" aria-current={leads ? "page" : undefined} className={leads ? "btn-primary" : "btn-ghost"}>Leads</a>
          </nav>
        </div>
        {leads ? <Leads store={store} requested={params.kind} /> : <Accounts store={store} params={params} />}
      </main>
      <SiteFooter />
    </>
  );
}

const utc = (stamp: string) => new Date(stamp).toISOString().slice(0, 16).replace("T", " ");

async function Accounts({ store, params }: { store: Store; params: Params }) {
  const query = accountQuery(params.page, params.status);
  const page = query.offset / pageSize + 1;
  const href = (n: number) => `/admin?page=${n}${query.status ? "&status=" + query.status : ""}`;
  const now = new Date();
  const [snapshot, rows, channels] = await Promise.all([
    signupSnapshot(store, now),
    store.accountPage(query).catch(() => null),
    page === 1 && !query.status ? channelReport(store, now).catch(() => null) : undefined,
  ]);
  return (
    <>
      <section aria-label="Account overview">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-xl">New registrations</h2>
          <p className="text-sm text-muted">As of {utc(snapshot.until)} UTC · <a className="link-underline" href={href(page)}>Refresh</a></p>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {snapshot.windows.map(({ days, count }) => (
            <div key={days} className="card p-4">
              <p className="text-sm text-muted">Last {days} days</p>
              <p className={count === null ? "mt-2 text-sm" : "mt-2 font-heading text-3xl tabular-nums"}>{count ?? "Unavailable"}</p>
            </div>
          ))}
          <div className="card p-4 text-sm"><p>24h activation</p><p className="mt-2 text-muted">Unavailable · work history is limited.</p></div>
          <div className="card p-4 text-sm"><p>Active paying</p><p className="mt-2 text-muted">Unavailable · no verified billing total.</p></div>
        </div>
        <p className="mt-3 text-sm text-muted">Distinct app accounts created in each rolling window, excluding deleted accounts. Internal and test accounts may be included. Lifetime history is incomplete.</p>
      </section>
      <section aria-labelledby="directory" className="mt-9">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="directory" className="font-heading text-xl">Registered accounts</h2>
          <form action="/admin" className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-sm">Subscription status
              <select name="status" defaultValue={query.status ?? ""} className="min-h-11 rounded-control border border-line/50 bg-background px-3">
                <option value="">All statuses</option>
                {statuses.map(s => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}
              </select>
            </label>
            <button className="btn-ghost">Apply</button>
          </form>
        </div>
        <p className="my-3 text-sm text-muted">Newest first · UTC. Registration does not confirm login access. Stored subscriptions may be stale. Evidence dates reflect agent reports in retained work, without independent verification.</p>
        {rows === null ? <p>Account source unavailable. Refresh to retry.</p> : rows.length === 0 ? <p>No accounts on this page.</p> :
          <ul className="divide-y divide-line/30 rounded-card border border-line/40">
            {rows.slice(0, pageSize).map(row => (
              <li key={row.email} className="grid gap-3 p-4 text-sm sm:grid-cols-[minmax(0,1.4fr)_1fr_1fr]">
                <div className="min-w-0 [overflow-wrap:anywhere]"><strong>{row.email}</strong><p className="text-muted">Registered {utc(row.created_at)}</p></div>
                <div>{row.subscription ? <><p className="capitalize">{row.subscription.plan} · {row.subscription.status.replaceAll("_", " ")}</p>
                  <p className="text-muted">Updated {utc(row.subscription.updated_at)}</p></> : "No subscription record"}</div>
                <div><p className="text-muted">Latest evidence</p>{row.evidence === undefined ? "Unavailable" : row.evidence ? utc(row.evidence) : "None retained"}</div>
              </li>
            ))}
          </ul>}
        <nav aria-label="Account pages" className="mt-4 flex flex-wrap items-center justify-end gap-3">
          {page > 1 && <a className="btn-ghost" href={href(page - 1)}>Previous</a>}
          Page {page}
          {rows && rows.length > pageSize && <a className="btn-ghost" href={href(page + 1)}>Next</a>}
        </nav>
      </section>
      {channels !== undefined && (
        <section className="mt-10" aria-labelledby="channels-heading">
          <h2 id="channels-heading" className="font-heading text-xl tracking-tight">
            Signup attribution
          </h2>
          <p className="mt-1 text-sm text-muted">
            Monthly campaign counters · UTC. Coverage can be partial. These counts may include deleted accounts and can lag registrations.
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {channels === null && <p>Channel source unavailable. Reload to retry.</p>}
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
    { label: `All · ${counts.waitlist + counts.contact}`, href: "/admin?view=leads", active: !kind },
    { label: `Waitlist · ${counts.waitlist}`, href: "/admin?kind=waitlist", active: kind === "waitlist" },
    { label: `Contact · ${counts.contact}`, href: "/admin?kind=contact", active: kind === "contact" },
  ];

  return (
    <>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-heading text-xl">Waitlist and contact</h2>
            <p className="mt-1 text-sm text-muted">Waitlist entries are requests for access. Contact messages need a reply. Follow up separately, then mark done. Showing the latest 200 in this view.</p>
          </div>
          {/* A file download, not a page: a plain anchor. */}
          <a href={`/api/admin/leads?format=csv${kind ? `&kind=${kind}` : ""}`} className="btn-ghost !min-h-0 !py-2 text-sm">
            Export leads CSV
          </a>
        </div>

        <nav aria-label="Filter leads" className="mt-6 flex flex-wrap gap-2">
          {filters.map((filter) => (
            <a
              key={filter.href}
              href={filter.href}
              aria-current={filter.active ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full border px-3 py-2 text-sm ${filter.active ? "border-accent bg-accent text-accent-ink" : "border-line/50 text-muted hover:text-ink"}`}
            >
              {filter.label}
            </a>
          ))}
        </nav>

        {leads.length === 0 ? (
          <p className="mt-8 text-sm text-muted">No leads in this view.</p>
        ) : (
          <ul className="mt-6 divide-y divide-line/30 rounded-card border border-line/40">
            {leads.map((lead) => (
              <li key={lead.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p className="text-sm text-ink">
                    <a href={`mailto:${lead.email}`} className="link-underline">
                      {lead.email}
                    </a>
                    {lead.name ? <span className="text-muted"> · {lead.name}</span> : null}
                  </p>
                  <p className="font-mono text-[10.5px] uppercase tracking-wide text-muted">
                    {lead.kind}
                    {lead.plan ? ` · ${lead.plan}` : ""}
                    {lead.topic ? ` · ${lead.topic}` : ""}
                    {lead.source ? ` · from ${lead.source}` : ""} · {formatDateTime(lead.created_at)}
                  </p>
                  {lead.message ? <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted">{lead.message}</p> : null}
                </div>
                <LeadStatusButton id={lead.id} initial={lead.status} />
              </li>
            ))}
          </ul>
        )}
    </>
  );
}
