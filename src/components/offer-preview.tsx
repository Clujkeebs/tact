import { FoundingPanel } from "@/components/founding-panel";
import { InviteLanding } from "@/components/invite-landing";
import { InvitePanel } from "@/components/invite-panel";
import { OfferTerms } from "@/components/offer-terms";
import { channelReport } from "@/lib/channels";
import { appUrl } from "@/lib/env";
import { foundingLeft, growthCounts, viewOf, type GrowthRecord } from "@/lib/growth/account";
import { addGrant, DAY_MS } from "@/lib/growth/free-time";
import { FOUNDING, growthState, INVITE } from "@/lib/growth/offer";
import { inviteLine, OFFER_LINE } from "@/lib/growth/words";
import { MAX_REWARDED, REFERRAL_BONUS } from "@/lib/referrals";
import type { Store } from "@/lib/store/types";
import { supportEmail } from "@/lib/support";

const STATE = {
  off: "Off. Nobody sees any of this, and nothing is stored.",
  open: "On. Everything below is live.",
  closed: "Ended. Nobody new is let in. Free days already given still run.",
} as const;

/** Two made-up accounts, drawn by the same code as a real one. */
function examples(now: Date): { title: string; record: GrowthRecord }[] {
  const at = (days: number) => new Date(now.getTime() + days * DAY_MS).toISOString();
  const none: GrowthRecord = { grants: [], used_ms: 0, since: null, tasks: [], days: [], friends: [] };
  const friend = (n: number, reached?: number, rewarded?: boolean) => ({ id: String(n), joined_at: at(-20), ...(reached ? { reached_at: at(reached) } : {}), ...(rewarded ? { rewarded: true as const } : {}) });
  const first = addGrant(none, { id: "a", reason: "friend", days: INVITE.rewardDays, at: at(-9) }, false, new Date(at(-9)));
  const busy = addGrant(first, { id: "b", reason: "friend", days: INVITE.rewardDays, at: at(-2) }, false, new Date(at(-2)));
  return [
    { title: "A user who has not invited anyone", record: none },
    { title: "A user with four friends, two of them rewarded", record: { ...busy, friends: [friend(1, -16, true), friend(2, -9, true), friend(3, -2), friend(4)] } },
  ];
}

/** Operator only: what the offer has done, and how every part of it looks, whether it is on or not. */
export async function OfferPreview({ store }: { store: Store }) {
  const now = new Date();
  const state = growthState(now);
  const [counts, left, months] = await Promise.all([growthCounts(store).catch(() => null), foundingLeft(store, now).catch(() => null), channelReport(store, now).catch(() => null)]);
  const link = `${appUrl()}/r/abcdefghij`;
  const line = inviteLine({ open: true, moment: { outcome: "done", verified: true, lessons: 1, problems: 0 }, stopped: false, link, now });
  const steps = counts && [
    ["Links opened", counts.opened, "One visitor a day for each link, previews and crawlers left out"],
    ["Signed up with a gift", counts.signups, "Staff and test accounts left out"],
    ["Really used it", counts.activated, `${INVITE.tasks} tasks on ${INVITE.days} days`],
    ["Rewards added", counts.rewarded, `${INVITE.rewardDays} days each`],
    ["Became paying", counts.paid, "First payment of an invited account"],
  ] as const;
  const heading = "font-heading text-xl tracking-tight";
  const frame = "mt-4 overflow-hidden rounded-panel border border-dashed border-line/70";
  return (
    <div className="space-y-12">
      <section aria-labelledby="offer-state">
        <h2 id="offer-state" className={heading}>{STATE[state]}</h2>
        <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">
          Set <code>GROWTH_OFFER_STARTS_AT</code> to a date, for example 2027-01-05, to start it that day. To end it, add the last day
          after a slash: 2027-01-05/2027-06-01. Do not clear it to end it, because that also puts away the days people earned.
        </p>
        <p className="mt-2 text-sm text-ink">Founding places left: {left === null ? `${FOUNDING.seats}, none taken while it is off` : `${left} of ${FOUNDING.seats}`}</p>
      </section>

      <section aria-labelledby="offer-counts">
        <h2 id="offer-counts" className={heading}>What it brought</h2>
        {steps ? (
          <table className="mt-3 w-full max-w-xl text-sm">
            <thead className="sr-only"><tr><th scope="col">Step</th><th scope="col">Count</th></tr></thead>
            <tbody>
              {steps.map(([label, count, note]) => (
                <tr key={label} className="border-t border-line/40">
                  <th scope="row" className="py-2 pr-4 text-left font-normal text-ink">{label}<span className="block text-muted">{note}</span></th>
                  <td className="py-2 text-right font-heading text-lg tabular-nums text-ink">{count.toLocaleString("en-US")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="mt-3 text-sm">The counts are unavailable. Refresh to retry.</p>}
        <ul className="mt-3 space-y-1 text-sm text-muted">
          {months?.map(({ month, rows }) => {
            const all = rows.reduce((sum, row) => sum + row.signups, 0);
            const invited = rows.find((row) => row.channel === "referral")?.signups ?? 0;
            return <li key={month}><span className="text-ink">{month}</span>: {all === 0 ? "no sign-ups recorded" : `${invited} of ${all} sign-ups came from a referral link (${Math.round((invited / all) * 100)}%)`}</li>;
          }) ?? <li>The share of sign-ups is unavailable. Refresh to retry.</li>}
        </ul>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted">Totals for everyone together. No account, name or address is in them. The share covers every new account, test ones too.</p>
      </section>

      <section aria-labelledby="offer-page">
        <h2 id="offer-page" className={heading}>What a friend sees</h2>
        <p className="mt-1 text-sm text-muted">The page behind every invite link. The button is switched off here.</p>
        <div className={frame} inert><InviteLanding startHref="#offer-page" heading="h2" /></div>
      </section>

      <section aria-labelledby="offer-panel">
        <h2 id="offer-panel" className={heading}>What a user sees on the dashboard</h2>
        <p className="mt-1 text-sm text-muted">{OFFER_LINE} Example accounts. You can try the message box: nothing is saved.</p>
        {examples(now).map((example) => (
          <div key={example.title} className="mt-6">
            <h3 className="mb-3 text-sm font-medium text-ink">{example.title}</h3>
            <InvitePanel link={link} view={viewOf(example.record, now)} open bonusCalls={0} callsEach={REFERRAL_BONUS} maxCallFriends={MAX_REWARDED} preview />
          </div>
        ))}
      </section>

      <section aria-labelledby="offer-line">
        <h2 id="offer-line" className={heading}>What the agent says</h2>
        <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">
          One line at the end of a reply, only after checked work that had an earlier lesson in front of it and no problem. At most once in {INVITE.mentionEveryDays} days.
        </p>
        <p className="mt-3 max-w-prose rounded-control border border-line/40 bg-background/70 px-3.5 py-2.5 font-mono text-[12.5px] leading-relaxed text-ink/90 [overflow-wrap:anywhere]">{line}</p>
      </section>

      <section aria-labelledby="offer-founding">
        <h2 id="offer-founding" className={heading}>What the pricing page adds</h2>
        <p className="mt-1 text-sm text-muted">Shown under the plans while places are left and checkout is open.</p>
        <div className="mt-4"><FoundingPanel left={left ?? FOUNDING.seats} email={supportEmail()} /></div>
      </section>

      <section aria-labelledby="offer-terms">
        <h2 id="offer-terms" className={heading}>What the terms add</h2>
        <div className="prose-tact mt-3 max-w-3xl"><OfferTerms /></div>
      </section>
    </div>
  );
}
