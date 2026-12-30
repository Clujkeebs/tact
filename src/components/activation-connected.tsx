"use client";

import type { InstallClient } from "@/lib/install-client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { RULE_PROMPT, type ActivationCallSummary, type ActivationSnippets } from "@/lib/activation";
import { formatTime } from "@/lib/format";
import { AgentFirstPrompt, AgentPrompt } from "./agent-first-prompt";
import { CallReceipt } from "./call-receipt";
import { InstallTabs } from "./install-tabs";
import { KeyPanel, type CreatedKey, type KeyInfo } from "./key-panel";

/** The numbered marker of a step; a check once the step is done. */
export function StepMark({ done = false, label }: { done?: boolean; label: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-[11px] ${
        done ? "border-accent bg-accent text-accent-ink" : "border-line/60 text-muted"
      }`}
    >
      {done ? "✓" : label}
    </span>
  );
}

function StepState({ done }: { done: boolean }) {
  return (
    <span className="meta ml-auto">{done ? "Done" : "Next"}</span>
  );
}

/**
 * The connected state of the dashboard's activation surface.
 *
 * Right after the first run it shows the call that arrived and gives the two
 * things that make the second run better: state a rule, then run another task
 * and see the lesson come back. Each is marked done from the account's own
 * data, and once both are, the card shrinks to its heading. How to connect
 * another client and the API key stay behind a disclosure, open while a new
 * key is on screen (the plaintext is held by the parent, which survives the
 * refresh).
 */
export function ActivationConnected({
  detected,
  result,
  initialClient,
  runs,
  rules,
  keyInfo,
  plainKey,
  snippets,
  onChange,
  keyShown,
  onKeyShownChange,
}: {
  /** The start call this page session saw arrive, if it was the one that connected the account. */
  detected: ActivationCallSummary | null;
  runs: number;
  initialClient?: InstallClient;
  result?: ReturnType<typeof import("@/lib/agent/run").latestRunReceipt>;
  rules: number;
  keyInfo: KeyInfo;
  plainKey: string | null;
  snippets: ActivationSnippets;
  onChange: (key: CreatedKey) => void;
  /** Whether a key created in this page session is readable on screen. */
  keyShown?: boolean;
  onKeyShownChange?: (shown: boolean) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(plainKey !== null || !!initialClient);
  const keyBlock = useRef<HTMLDivElement>(null);
  const hasRule = rules > 0;
  const ranAgain = runs >= 2;
  const settled = hasRule && ranAgain;
  const stepHeading = "font-heading text-lg tracking-tight";

  return (
    <section id="connect" className="card scroll-mt-24 p-5 sm:p-7" aria-labelledby="activation-heading">
      <div className="max-w-2xl">
        <h2 id="activation-heading" className="font-heading text-2xl tracking-tight">
          {ranAgain ? "Start calls recorded" : "Tact received a start."}
        </h2>
        <div role={detected ? "status" : undefined} aria-live={detected ? "polite" : undefined}>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {detected
              ? `Tact received the start call at ${formatTime(detected.created_at)} UTC. The run is listed under Your agent below.`
              : settled
                ? "See saved runs and lessons under Your agent below."
                : "Two things make the next task better than the first."}
          </p>
        </div>
      </div>

      {detected ? <CallReceipt call={detected} /> : null}

      <p className="meta mt-3 max-w-prose">
        A start can come from curl or any supported client. It does not confirm a specific client, OAuth sign-in or a
        finished task.
      </p>

      <div className="mt-5 max-w-2xl rounded-card border border-line/50 p-4 text-sm leading-relaxed" aria-live="polite">
        <h3 className="font-heading text-lg tracking-tight">Latest task</h3>
        <p className="mt-1">{{
          reported: "Finish recorded with agent-reported evidence. Confirm any external result at its source.",
          incomplete: "The agent stopped before completing this task. Review what remains before resuming.",
          unchecked: "The agent reported completion without accepted evidence. Ask for the check and its result.",
          abandoned: "This task was set aside. Start a new task if you want to return to it.",
          waiting: "Waiting for finish. Ask your agent to finish the same run with what it checked or report the exact blocker.",
          unknown: "No task receipt is available. Refresh after your agent starts a task.",
        }[result ?? "unknown"]}</p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          {runs > 0 && result && result !== "abandoned" && result !== "unknown" ? (
            <Link prefetch={false} className="link-underline inline-flex min-h-11 items-center text-ink"
              href={result === "reported" || result === "unchecked" ? "/dashboard?work=done#work-focus" : "/dashboard?work=unfinished#work-focus"}>
              View latest receipt
            </Link>
          ) : null}
          {runs === 1 && result === "reported" && (
            <Link prefetch={false} href="/pricing" className="link-underline inline-flex min-h-11 items-center text-ink">
              Compare plans
            </Link>
          )}
          <button type="button" className="btn-ghost !min-h-11 !px-4 !py-2 text-sm" onClick={() => router.refresh()}>
            {result === "waiting" || result === "unknown" ? "Check finish" : "Refresh status"}
          </button>
        </div>
      </div>
      {settled ? null : (
        <ol className="mt-7 grid gap-x-10 gap-y-7 lg:grid-cols-2" aria-label="What to do next">
          <li className="min-w-0">
            <div className="flex items-center gap-3">
              <StepMark done={hasRule} label="1" />
              <h3 className={stepHeading}>State a rule</h3>
              <StepState done={hasRule} />
            </div>
            <div className="mt-3">
              <p className="max-w-prose text-sm leading-relaxed text-muted">
                {hasRule
                  ? "Your rules are saved to this account. start hands them back on every task, in any client you connect."
                  : "Tell your agent one thing it must always or never do. It is saved to this account, and start hands it back on every task, in any client you connect."}
              </p>
              {hasRule ? null : <AgentPrompt className="mt-3" label="Rule prompt" text={RULE_PROMPT} />}
            </div>
          </li>
          <li className="min-w-0">
            <div className="flex items-center gap-3">
              <StepMark done={ranAgain} label="2" />
              <h3 className={stepHeading}>Run a second task</h3>
              <StepState done={ranAgain} />
            </div>
            <div className="mt-3">
              <p className="max-w-prose text-sm leading-relaxed text-muted">
                {ranAgain
                  ? "A run that ends with finish leaves what it reported for the next run it applies to: what went wrong, what fixed it and what you corrected."
                  : "Give your agent another task. When a run ends with finish, Tact keeps what it reported, and start hands it to the next run it applies to: what went wrong, what fixed it and what you corrected."}
              </p>
            </div>
          </li>
        </ol>
      )}

      <details
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
        className="mt-7 rounded-card border border-line/40"
      >
        <summary className="cursor-pointer px-4 py-2.5 text-sm text-ink">
          <h3 className="inline font-body text-sm font-normal">Connect another client or manage your API key</h3>
        </summary>
        <div className="grid gap-x-10 gap-y-6 px-4 pb-4 pt-1 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7">
            <InstallTabs
              initialClient={initialClient}
              snippets={snippets}
              secret={plainKey}
              secretShown={keyShown}
              onNeedKey={() => {
                keyBlock.current?.scrollIntoView({ block: "center" });
                keyBlock.current?.querySelector("button")?.focus({ preventScroll: true });
              }}
            />
          </div>
          <div className="min-w-0 space-y-6 lg:col-span-5">
            <AgentFirstPrompt />
            <div ref={keyBlock}>
              <KeyPanel
                variant="step"
                initial={keyInfo}
                initialPlain={plainKey}
                onChange={onChange}
                shown={keyShown}
                onShownChange={onKeyShownChange}
              />
            </div>
          </div>
        </div>
      </details>
    </section>
  );
}
