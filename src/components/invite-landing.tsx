import Link from "next/link";
import { TAP_TARGET } from "@/components/tap-target";
import { MEMORY_LIMITS } from "@/lib/agent/memory";
import { totals } from "@/lib/benchmark";
import { FREE_TIME_PLAN, INVITE } from "@/lib/growth/offer";
import { REALLY_USE } from "@/lib/growth/words";
import { PLANS } from "@/lib/plans";

const count = (value: number) => value.toLocaleString("en-US");
const more = (a: number, b: number) => Math.round((a / b - 1) * 100);

const GOOD_FOR = [
  "You use Claude Code, Cursor or another MCP client most days",
  "You keep typing the same correction in new chats",
  "A repeated mistake costs you more than a slower task",
];

/** What a friend sees after opening an invite link: what they get, whether it is for them, and one button. */
export function InviteLanding({
  startHref,
  used = false,
  heading: Heading = "h1",
}: {
  /** A plain link through /r/<code>, so the invite is remembered even when this page was opened by its own address. */
  startHref: string;
  /** This browser already has a Tact account. The gift is for someone new. */
  used?: boolean;
  heading?: "h1" | "h2";
}) {
  const plan = PLANS[FREE_TIME_PLAN];
  const none = totals("all", "none");
  const tact = totals("all", "tact");
  const Sub = Heading === "h1" ? "h2" : "h3";
  const button = used ? (
    <Link href="/dashboard" className="btn-primary w-full sm:w-auto">Open your dashboard</Link>
  ) : (
    // Not a Link: this one sets the cookie on its way and must not run ahead of the press.
    <a href={startHref} className="btn-primary w-full sm:w-auto">Create a free account</a>
  );
  return (
    <>
      <section className="container-page grid gap-x-16 gap-y-10 pb-14 pt-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:pb-20 lg:pt-20">
        <div className="min-w-0">
          <Heading className="max-w-[16ch] font-heading text-4xl tracking-tight sm:text-6xl">
            {used ? "This offer is for new accounts" : `Invite offer · ${INVITE.friendDays} days of Tact Pro`}
          </Heading>
          <p className="mt-5 max-w-[50ch] text-lg leading-relaxed text-muted">
            Your AI stops making the same mistake twice. Correct your coding agent once, and Tact hands it that correction
            before the next task.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
            {button}
            <p className="text-sm leading-relaxed text-muted">
              {used ? "This browser already has a Tact account, and the gift is for someone new." : "No card. It cannot turn into a charge."}
            </p>
          </div>
        </div>

        <div className="card self-start p-5 sm:p-6">
          <Sub className="font-heading text-xl tracking-tight">How the offer works</Sub>
          <dl className="mt-3 divide-y divide-line/30 text-sm leading-relaxed">
            {[
              [`For ${INVITE.friendDays} days`, `${count(plan.callsPerMonth)} calls a month, ${count(MEMORY_LIMITS[plan.id])} rules and lessons, and every tool. One task is one call.`],
              ["After that", `You are on Free, with ${count(PLANS.free.callsPerMonth)} calls a month. Your rules, lessons and saved skills stay.`],
              ["The inviter", `Gets ${INVITE.rewardDays} free days too, if you really use it: ${REALLY_USE}. They see a count, never who you are.`],
            ].map(([term, text]) => (
              <div key={term} className="grid gap-x-4 gap-y-0.5 py-3 sm:grid-cols-[6.5rem_minmax(0,1fr)]">
                <dt className="font-medium text-ink">{term}</dt>
                <dd className="text-muted">{text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="border-t border-line/30 py-12 lg:py-16">
        <div className="container-page grid gap-x-16 gap-y-10 lg:grid-cols-2">
          <div>
            <Sub className="font-heading text-2xl tracking-tight">Three steps to the first task</Sub>
            <ol role="list" className="mt-5 space-y-4 text-sm leading-relaxed">
              {[
                ["Create an account.", "An email address is all it asks about you."],
                ["Connect your agent.", "Your dashboard has the one line for Claude Code, Cursor, Codex and others."],
                ["Give it a task.", "Correct it once when it gets something wrong. The next task starts with that correction."],
              ].map(([title, text], index) => (
                <li key={title} className="flex gap-4">
                  <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line/60 text-xs tabular-nums text-muted">{index + 1}</span>
                  <p className="max-w-[54ch] text-muted"><span className="font-medium text-ink">{title}</span> {text}</p>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <Sub className="font-heading text-2xl tracking-tight">It is for you if</Sub>
            <ul className="mt-5 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted marker:text-accent">
              {GOOD_FOR.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </div>
        </div>
      </section>

      <section className="border-t border-line/30 py-12 lg:py-16">
        <div className="container-page grid items-end gap-x-16 gap-y-8 lg:grid-cols-2">
          <div>
            <Sub className="font-heading text-2xl tracking-tight">What it does, and what it costs you</Sub>
            <p className="mt-3 max-w-[58ch] leading-relaxed text-muted">
              In our test, corrected mistakes came back {none.repeats} of {none.chances} times without Tact and{" "}
              {tact.repeats} of {tact.chances} times with it. A task also took {more(tact.seconds, none.seconds)}% longer and
              cost {more(tact.costUsd, none.costUsd)}% more in model use, because the agent reads and writes more.{" "}
              <Link href="/benchmark" className={`${TAP_TARGET} text-ink link-underline`}>Every run is published</Link>.
            </p>
          </div>
          <div className="lg:justify-self-end">{button}</div>
        </div>
      </section>
    </>
  );
}
