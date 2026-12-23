"use client";

import { AccountRow } from "./account-row";
import { CopyButton } from "./copy-button";

/** The account's referral link, what it has earned and a copy button. */
export function ReferralCard({
  link,
  active,
  bonus,
  perReferral,
  max,
}: {
  link: string;
  active: number;
  bonus: number;
  perReferral: number;
  max: number;
}) {
  return (
    <AccountRow
      id="referral-heading"
      title={`Give ${perReferral} calls, get ${perReferral}`}
      about={`Share your link. When someone signs up with it and makes their first call, you both get ${perReferral} extra calls every month, for up to ${max} people.`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 basis-56 rounded-control border border-line/50 bg-background/60 px-3 py-2.5 font-mono text-xs text-ink [overflow-wrap:anywhere]">
          {link}
        </code>
        <CopyButton value={link} label="Copy link" />
      </div>
      <p className="mt-3 text-sm leading-relaxed text-muted" aria-live="polite">
        {active === 0
          ? "No one has joined with your link yet."
          : `${active} ${active === 1 ? "person has" : "people have"} joined with your link: ${bonus.toLocaleString("en-US")} extra calls a month.`}
      </p>
    </AccountRow>
  );
}
