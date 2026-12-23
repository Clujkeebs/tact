import { FOUNDING, INVITE } from "@/lib/growth/offer";
import { REALLY_USE } from "@/lib/growth/words";
import { foundingTerms } from "./founding-panel";

/** The terms of the invite offer and the founding places. On the terms page while the offer is on, and in the owner's preview. */
export function OfferTerms({ ended = false }: { ended?: boolean }) {
  return (
    <>
      <h3 id="invites">Invites</h3>
      {ended ? <p>The offer has ended. Nobody new gets the gift or a founding place. What follows still holds for days already given, for friends who joined before the end and for places already taken.</p> : null}
      <ul>
        <li>Someone who creates their first account through your link gets {INVITE.friendDays} days of Pro. It needs no card, never renews and never turns into a charge. Then the account is on Free.</li>
        <li>You get {INVITE.rewardDays} days of Pro for each of them who really uses Tact: {REALLY_USE}. The days are added {INVITE.holdDays} days after that, for up to {INVITE.perMonth} friends in any 30 days and {INVITE.perYear} in any 365. More than that wait their turn.</li>
        <li>Free days wait while you pay for a plan and start when it ends. While {INVITE.payingFriends} people you invited each pay for a plan, your Pro is free. A paid plan you already have keeps being charged until you cancel it in Manage billing.</li>
        <li>One gift for one person. Not allowed: inviting yourself, extra accounts, bulk messages, coupon sites and selling an invite. We can leave out or take back days gained that way.</li>
        <li>When you share your link in public, say that you get something for it. We never give days for a review, a vote or a link to our site. Free days cannot be sold or paid out.</li>
        <li>We can end this offer. Days you already have stay yours, and people who joined before the end still count.</li>
      </ul>
      <h3 id="founding">The first {FOUNDING.seats} paying customers</h3>
      <ul>
        {foundingTerms().map((term) => <li key={term.title}>{term.title}. {term.text}</li>)}
        <li>A place is taken by the first payment for a paid plan and is not given out again. The locked price ends if you cancel. The {FOUNDING.refundDays} days replace the 14 days in section 4 for that first payment.</li>
      </ul>
    </>
  );
}
