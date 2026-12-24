import { appUrl } from "@/lib/env";
import { PartnerTerms } from "./partner-terms";
import { terms, type Program } from "@/lib/partners/config";
import type { Summary } from "@/lib/partners/store";
import { SiteNav } from "./site-nav";
import { CopyButton } from "./copy-button";
import { PartnerAction } from "./partner-actions";

const money = (cents: number) => "$" + (cents / 100).toFixed(2);
export function PartnerBoard({ rows, policy, page }: { rows: Summary[] | null; policy: Program; page?: number }) {
  const admin = page !== undefined;
  const fixture = policy.mode === "fixture";
  const paused = policy.mode === "drain";
  return (
    <>
      <SiteNav signedIn />
      <main id="main-content" className="container-page max-w-5xl space-y-7 py-10">
        <a className="text-sm text-muted underline" href={admin ? "/admin" : "/dashboard"}>
          ← {admin ? "Admin" : "Dashboard"}
        </a>
        <header className="space-y-3">
          <p className="text-small text-accent">
            {fixture ? "Private preview · Synthetic records only" : "Affiliate program"}
          </p>
          <h1 className="font-heading text-4xl">{admin ? "Partner review" : "Creator partners"}</h1>
          <p className="max-w-2xl text-muted">
            {fixture
              ? "No real commission or payment. Keep test links private."
              : paused
                ? "Applications, new attribution and payouts are paused. History remains available."
                : "Separate from friend invites. Applications require manual review."}
          </p>
        </header>
        {!admin && <PartnerTerms />}
        {!rows ? (
          <p role="alert">Records unavailable. Refresh before making changes.</p>
        ) : !rows.length ? (
          admin || paused ? (
            <p>No applications here.</p>
          ) : (
            <div className="card space-y-4 p-5">
              <h2 className="type-h3">Apply for review</h2>
              <p>Submit a public channel you control for an ownership and audience review.</p>
              <PartnerAction body={{ action: "apply" }} label="Submit for review" />
            </div>
          )
        ) : (
          rows.slice(0, 20).map((row) => {
            const { id, revision, state } = row;
            const link = new URL("/partners/" + row.code, appUrl()).href;
            return (
              <article key={id + ":" + revision} className="card min-w-0 space-y-5 p-5 sm:p-7">
                <header className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="min-w-0 font-heading text-2xl [overflow-wrap:anywhere]">{row.channel}</h2>
                  <span className="chip capitalize">{state}</span>
                </header>
                {!paused && state === "approved" && !admin && (
                  <div className="space-y-2">
                    <p className="text-muted">
                      Disclosure example: “I may earn a commission if you subscribe through my link.”
                    </p>
                    <code className="block text-sm [overflow-wrap:anywhere]">{link}</code>
                    <CopyButton label={fixture ? "Copy test link" : "Copy affiliate link"} value={link} />
                  </div>
                )}
                {state === "pending" && <p>Waiting for operator review. There is no active link yet.</p>}
                {state === "paused" && (
                  <p>New attribution and payout entries are paused. Existing history stays visible.</p>
                )}
                {admin && !paused && (
                  <div className="flex flex-wrap gap-3">
                    {(state === "pending" || state === "paused") && (
                      <PartnerAction
                        body={{ action: "review", id, revision, state: "approved" }}
                        label={state === "paused" ? "Resume link" : "Approve link"}
                      />
                    )}
                    {state === "pending" && (
                      <PartnerAction
                        body={{ action: "review", id, revision, state: "declined" }}
                        label="Decline"
                      />
                    )}
                    {state === "approved" && (
                      <PartnerAction
                        body={{ action: "review", id, revision, state: "paused" }}
                        label="Pause link"
                      />
                    )}
                  </div>
                )}
                <dl className="grid grid-cols-2 gap-4 border-y border-line/50 py-5 sm:grid-cols-4">
                  {Object.entries({
                    "Opt-in clicks": row.clicks,
                    Signups: row.signups,
                    "Paying customers": row.customers,
                    Accrued: money(row.accrued),
                    "On hold": money(row.held),
                    Eligible: money(row.eligible),
                    "Recorded paid": money(row.paid),
                    "Negative carry": money(row.deficit),
                  }).map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-small text-muted">{label}</dt>
                      <dd className="font-heading text-2xl tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="text-sm text-muted">
                  All time · USD. Clicks count accepted visits only. Customers have a positive net payment,
                  regardless of current plan. Accrued includes held amounts. Eligible excludes the hold and prior
                  payouts. Refunds and disputes can reduce both.
                </p>
                {row.unresolved && (
                  <p role="status">
                    Payout on hold for a dispute or tax allocation review. Amounts are provisional.
                  </p>
                )}
                {admin &&
                  !paused &&
                  !row.unresolved &&
                  state === "approved" &&
                  (row.this_month ? (
                    <p>Already recorded this UTC month.</p>
                  ) : row.eligible >= terms.minimum ? (
                    <PartnerAction
                      body={{ action: "payout", id, revision, cents: row.eligible }}
                      label={
                        (fixture ? "Record simulated payout · " : "Record completed payout · ") +
                        money(row.eligible)
                      }
                    />
                  ) : (
                    <p className="text-sm">Below the payout minimum of {money(terms.minimum)}.</p>
                  ))}
                <h3 className="font-medium">Latest activity</h3>
                <ul className="divide-y divide-line/40 text-sm">
                  {row.history.map((h) => (
                    <li key={h.revision} className="flex flex-wrap justify-between gap-2 py-2">
                      <span className="capitalize">
                        {h.action} {h.amount ? money(h.amount) : ""}
                      </span>
                      <time dateTime={h.recorded}>
                        {new Date(h.recorded).toISOString().slice(0, 16).replace("T", " ")} UTC
                      </time>
                    </li>
                  ))}
                  {!row.history.length && <li>Application received</li>}
                </ul>
              </article>
            );
          })
        )}
        {admin && !paused && (
          <nav className="flex gap-4">
            {page > 0 && (
              <a className="btn-ghost" href={"?page=" + (page - 1)}>
                Previous
              </a>
            )}
            {rows && rows.length > 20 && (
              <a className="btn-ghost" href={"?page=" + (page + 1)}>
                Next
              </a>
            )}
          </nav>
        )}
      </main>
    </>
  );
}
