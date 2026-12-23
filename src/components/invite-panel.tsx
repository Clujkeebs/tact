"use client";

import { useId, useState } from "react";
import type { InviteView } from "@/lib/growth/account";
import { INVITE, MILESTONES } from "@/lib/growth/offer";
import { OFFER_LINE, REALLY_USE, shareMessages } from "@/lib/growth/words";
import { formatDate } from "@/lib/format";
import { QUIET_BUTTON } from "./account-row";
import { CopyButton } from "./copy-button";

const people = (n: number) => `${n} ${n === 1 ? "friend" : "friends"}`;
const REASON = { welcome: "Welcome gift from the friend who invited you", friend: "A friend you invited really used Tact" } as const;

function timeLine(view: InviteView): string {
  const { time } = view;
  if (!time) return view.grants.length > 0 ? "Your free days are used up. You are on the plan shown under Usage and plan." : "No free days yet.";
  const days = `${time.days_left} free ${time.days_left === 1 ? "day" : "days"} of Pro`;
  if (!time.ends_at) return `${days} saved. They wait while your plan is covered another way, and start when that ends.`;
  return time.active ? `${days} left, until ${formatDate(time.ends_at)}.` : `${days}, starting after your trial, until ${formatDate(time.ends_at)}.`;
}

/** The account's invite link, messages to send, the next milestone and what was earned. */
export function InvitePanel({
  link,
  view,
  open,
  bonusCalls,
  callsEach,
  maxCallFriends,
  preview = false,
}: {
  link: string;
  view: InviteView;
  /** False once the offer has ended: what was earned stays on screen, the asking goes. */
  open: boolean;
  /** Extra calls a month from the first referral program, which goes on beside this one. */
  bonusCalls: number;
  callsEach: number;
  maxCallFriends: number;
  /** The owner's preview: nothing is saved. */
  preview?: boolean;
}) {
  const id = useId();
  const messages = shareMessages(link);
  const [chosen, choose] = useState(messages[0].id);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [mentions, setMentions] = useState(view.mentions);
  const [problem, setProblem] = useState<string | null>(null);
  const message = messages.find((entry) => entry.id === chosen)!;
  const text = texts[chosen] ?? message.text;

  async function toggle() {
    const next = !mentions;
    setMentions(next);
    setProblem(null);
    if (preview) return;
    try {
      const response = await fetch("/api/account/invites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mentions: next }) });
      if (!response.ok) throw new Error("save failed");
    } catch {
      setMentions(!next);
      setProblem("The setting could not be saved. Try again.");
    }
  }

  return (
    <section aria-labelledby={`${id}-title`} className="card">
      <div className="p-5 sm:p-6">
        <h2 id={`${id}-title`} className="font-heading text-2xl tracking-tight">{open ? "Invite a friend" : "Your free days"}</h2>
        <p className="mt-1.5 max-w-prose leading-relaxed text-muted">
          {open ? OFFER_LINE : "The invite offer has ended. Everything you earned stays, and friends who already joined still count."}
        </p>
        {open ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 basis-56 rounded-control border border-line/50 bg-background/60 px-3 py-2.5 font-mono text-xs text-ink [overflow-wrap:anywhere]">{link}</code>
            <CopyButton value={link} label="Copy link" />
          </div>
        ) : null}
      </div>

      <div className="grid border-t border-line/40 lg:grid-cols-2">
        <div className="min-w-0 p-5 sm:p-6 lg:border-r lg:border-line/40">
          <h3 className="font-heading text-lg tracking-tight">
            {view.next ? `${people(view.next.friends - view.active)} to go for ${view.next.days} days` : "You reached the last milestone"}
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {view.joined === 0
              ? "No one has joined with your link yet."
              : `${people(view.joined)} joined, ${view.active} really using it${view.waiting > 0 ? `, ${view.waiting} waiting to be added` : ""}.`}
          </p>
          <ol role="list" className="mt-4 divide-y divide-line/30 border-y border-line/30 text-sm">
            {MILESTONES.map((step) => {
              const done = view.active >= step.friends;
              return (
                <li key={step.friends} className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-3 py-2.5">
                  <span aria-hidden="true" className={`flex h-5 w-5 items-center justify-center rounded-full border text-[11px] ${done ? "border-accent bg-accent text-accent-ink" : "border-line/60"}`}>{done ? "✓" : ""}</span>
                  <span className={done ? "text-ink" : "text-muted"}>{people(step.friends)}{done ? <span className="sr-only">, reached</span> : null}</span>
                  <span className="tabular-nums text-ink">{step.days} days</span>
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            <span className="text-ink">{INVITE.payingFriends} friends on a paid plan at the same time:</span> your Pro is free for as long as they stay.
            {view.paying > 0 ? ` ${view.paying} now.` : ""}
          </p>
        </div>

        <div className="min-w-0 border-t border-line/40 p-5 sm:p-6 lg:border-t-0">
          <h3 className="font-heading text-lg tracking-tight">What you have</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted" aria-live="polite">{timeLine(view)}</p>
          {view.grants.length > 0 ? (
            <ul className="mt-3 divide-y divide-line/30 border-y border-line/30 text-sm">
              {view.grants.map((grant, index) => (
                <li key={index} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-2.5">
                  <span className="text-ink">{grant.days} days</span>
                  <span className="text-muted">{grant.state === "used" ? "Used" : grant.ends_at ? `Until ${formatDate(grant.ends_at)}` : "Waiting"}</span>
                  <span className="w-full text-xs text-muted">{REASON[grant.reason]}, added {formatDate(grant.given_at)}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {bonusCalls > 0 || open ? (
            <p className="mt-3 text-sm leading-relaxed text-muted">
              {bonusCalls > 0 ? `You also have ${bonusCalls.toLocaleString("en-US")} extra calls a month from referrals. ` : ""}
              {open ? `Each friend who makes a first call still adds ${callsEach} calls a month for both of you, for up to ${maxCallFriends} friends.` : ""}
            </p>
          ) : null}
        </div>
      </div>

      {open ? (
        <div className="border-t border-line/40 p-5 sm:p-6">
          <h3 className="font-heading text-lg tracking-tight">A message you can send</h3>
          <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">Edit it, then send it yourself. Tact never sends or posts anything for you.</p>
          <div role="group" aria-label="Where to send it" className="mt-3 flex flex-wrap gap-2">
            {messages.map((entry) => (
              <button
                key={entry.id}
                type="button"
                aria-pressed={entry.id === chosen}
                onClick={() => choose(entry.id)}
                className="min-h-10 rounded-control border border-line/40 px-3 text-sm text-muted transition hover:text-ink aria-pressed:border-accent/60 aria-pressed:bg-elevated aria-pressed:text-ink"
              >
                {entry.label}
              </button>
            ))}
          </div>
          <label htmlFor={`${id}-text`} className="sr-only">Message for {message.label}</label>
          <textarea
            id={`${id}-text`}
            value={text}
            rows={8}
            onChange={(event) => setTexts({ ...texts, [chosen]: event.target.value })}
            className="mt-3 w-full resize-y [field-sizing:content] min-h-48 rounded-control border border-line/50 bg-background/60 px-3 py-2.5 text-base leading-relaxed text-ink sm:text-sm"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <CopyButton value={text} label="Copy message" />
            {chosen === "x" ? (
              <a className={QUIET_BUTTON} href={`https://x.com/intent/post?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">Open in X</a>
            ) : null}
            {chosen === "email" ? (
              <a className={QUIET_BUTTON} href={`mailto:?subject=${encodeURIComponent(message.subject ?? "")}&body=${encodeURIComponent(text)}`}>Open in your mail app</a>
            ) : null}
            {text !== message.text ? (
              <button type="button" className={QUIET_BUTTON} onClick={() => setTexts({ ...texts, [chosen]: message.text })}>Undo my edits</button>
            ) : null}
          </div>
          <p className="mt-3 max-w-prose text-xs leading-relaxed text-muted">
            Leave in the part that says you get something for it. Send it to people you know, or where such posts are welcome.
          </p>
        </div>
      ) : null}

      {open ? <div className="border-t border-line/40 px-5 py-3 sm:px-6">
        <details className="text-sm leading-relaxed">
          <summary className="min-h-10 cursor-pointer py-2 text-ink">What counts, and the limits</summary>
          <ul className="mb-3 max-w-prose list-disc space-y-1.5 pl-5 text-muted marker:text-line">
            <li>A friend counts after {REALLY_USE}. The same task twice is one task.</li>
            <li>Your days are added {INVITE.holdDays} days later, the next time you use Tact.</li>
            <li>Up to {INVITE.perMonth} friends in 30 days and {INVITE.perYear} in a year. More than that wait their turn.</li>
            <li>One gift for one person. A second account of your own does not count, and many sign-ups from one place stop counting.</li>
            <li>Free days wait while you pay for a plan. They never charge you and never renew.</li>
          </ul>
        </details>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-line/30 py-2 text-sm">
          <p className="max-w-prose text-muted">
            {mentions ? `Your agent may mention your link after a task that went well, at most once in ${INVITE.mentionEveryDays} days.` : "Your agent never mentions your link."}
          </p>
          <button type="button" onClick={toggle} className={QUIET_BUTTON}>{mentions ? "Stop that for good" : "Allow it again"}</button>
          {problem ? <p role="alert" className="w-full text-danger">{problem}</p> : null}
        </div>
      </div> : null}
    </section>
  );
}
