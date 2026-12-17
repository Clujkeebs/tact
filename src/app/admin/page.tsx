import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LeadStatusButton } from "@/components/lead-status-button";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { requireUser } from "@/lib/auth/server";
import { formatDateTime } from "@/lib/format";
import { isAdmin } from "@/lib/leads";
import { metadataFor, PAGE_SEO } from "@/lib/seo";
import { getStore } from "@/lib/store";
import { channelReport } from "@/lib/channels";

export const dynamic = "force-dynamic";
export const metadata: Metadata = metadataFor(PAGE_SEO.admin);

/** Operator view of waitlist sign-ups and contact messages. Admins only (the owner plus ADMIN_EMAILS). */
export default async function AdminPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const user = await requireUser("/admin");
  if (!isAdmin(user.email)) notFound();
  const requested = (await searchParams).kind;
  const kind = requested === "waitlist" || requested === "contact" ? requested : undefined;
  const store = getStore();
  const [counts, leads, channels] = await Promise.all([store.countLeads(), store.listLeads({ kind, limit: 200 }), channelReport(store).catch(() => [])]);
  const filters = [
    { label: `All · ${counts.waitlist + counts.contact}`, href: "/admin", active: !kind },
    { label: `Waitlist · ${counts.waitlist}`, href: "/admin?kind=waitlist", active: kind === "waitlist" },
    { label: `Contact · ${counts.contact}`, href: "/admin?kind=contact", active: kind === "contact" },
  ];

  return (
    <>
      <SiteNav variant="minimal" />
      <main id="main-content" tabIndex={-1} className="container-page py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Operator</p>
            <h1 className="mt-2 font-heading text-3xl tracking-tight">Leads</h1>
            <p className="mt-1 text-sm text-muted">Waitlist sign-ups from /pricing and messages from /contact.</p>
          </div>
          {/* A file download, not a page: a plain anchor. */}
          <a href={`/api/admin/leads?format=csv${kind ? `&kind=${kind}` : ""}`} className="btn-ghost !min-h-0 !py-2 text-sm">
            Export CSV
          </a>
        </div>

        <nav aria-label="Filter leads" className="mt-6 flex flex-wrap gap-2">
          {filters.map((filter) => (
            <a
              key={filter.href}
              href={filter.href}
              aria-current={filter.active ? "page" : undefined}
              className={`rounded-full border px-3 py-1.5 text-sm ${filter.active ? "border-accent bg-accent text-accent-ink" : "border-line/50 text-muted hover:text-ink"}`}
            >
              {filter.label}
            </a>
          ))}
        </nav>

        {leads.length === 0 ? (
          <p className="mt-8 text-sm text-muted">No leads yet.</p>
        ) : (
          <ul className="mt-6 divide-y divide-line/30 rounded-card border border-line/40">
            {leads.map((lead) => (
              <li key={lead.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                <div className="min-w-0">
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
        <section className="mt-10" aria-labelledby="channels-heading">
          <h2 id="channels-heading" className="font-heading text-xl tracking-tight">
            Signups by channel
          </h2>
          <p className="mt-1 text-sm text-muted">
            Where each new account came from: the campaign in its first link (utm_source / medium / campaign), a
            referral link, or direct. Counts only.
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {channels.map((month) => (
              <div key={month.month} className="card p-4">
                <h3 className="text-sm font-medium text-ink">{month.month}</h3>
                {month.rows.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">No signups counted yet.</p>
                ) : (
                  <table className="mt-2 w-full text-sm">
                    <tbody>
                      {month.rows.map((row) => (
                        <tr key={row.channel} className="border-t border-line/40">
                          <td className="py-1.5 text-muted">{row.channel}</td>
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
      </main>
      <SiteFooter />
    </>
  );
}
