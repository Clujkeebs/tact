"use client";

import { useState } from "react";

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
  const [copied, setCopied] = useState(false);
  return (
    <section className="card p-5" aria-labelledby="referral-heading">
      <h2 id="referral-heading" className="font-heading text-lg tracking-tight">
        Give {perReferral} calls, get {perReferral}
      </h2>
      <p className="mt-1 max-w-[62ch] text-sm text-muted">
        Share your link. When someone signs up with it and makes their first call, you both get {perReferral} extra calls
        every month, for up to {max} people.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-control border border-line/50 bg-background/60 px-3 py-2 text-xs text-ink">
          {link}
        </code>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(link);
            setCopied(true);
          }}
          className="rounded-control border border-accent px-4 py-2 text-sm text-accent transition hover:bg-accent hover:text-accent-ink"
        >
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>
      <p className="mt-3 text-xs text-muted" aria-live="polite">
        {active === 0
          ? "No one has joined with your link yet."
          : `${active} ${active === 1 ? "person has" : "people have"} joined with your link: ${bonus.toLocaleString("en-US")} extra calls a month.`}
      </p>
    </section>
  );
}
