"use client";

import type { InstallClient } from "@/lib/install-client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { RULE_PROMPT, type ActivationCallSummary, type ActivationSnippets } from "@/lib/activation";
import { formatTime } from "@/lib/format";
import { AgentFirstPrompt, AgentPrompt } from "./agent-first-prompt";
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
 * Right after the first run it says so and gives the two things that make the
 * second run better: state a rule, then run another task and see the lesson
 * come back. Each is marked done from the account's own data, and once both
 * are, the card shrinks to its heading. How to connect another client and the
 * API key stay behind a disclosure, open while a new key is on screen (the
 * plaintext is held by the parent, which survives the refresh).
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
}: {
  /** The start call this page session saw arrive, if it was the one that connected the account. */
  detected: ActivationCallSummary | null;
  runs: number;
  initialClient?: InstallClient;
  result?: "reported" | "incomplete" | "waiting";
  rules: number;
  keyInfo: KeyInfo;
  plainKey: string | null;
  snippets: ActivationSnippets;
  onChange: (key: CreatedKey) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(plainKey !== null || !!initialClient);
  const keyBlock = useRef<HTMLDivElement>(null);
  const hasRule = rules > 0;
  const ranAgain = runs >= 2;
  const settled = hasRule && ranAgain;

  return (
    <section className="card p-5 sm:p-7" aria-labelledby="activation-heading">
      <div className="max-w-2xl">
        <h2 id="activation-heading" className="font-heading text-2xl tracking-tight">
          {ranAgain ? "Start calls recorded" : "Tact received a start."}
        </h2>
        <p className="mt-2 text-sm text-muted">A start can come from curl or any supported client. It does not confirm a specific client, OAuth sign-in or a finished task.</p>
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

      {!settled || result !== "reported" ? (
        <div className="mt-4 rounded-card border border-line/50 p-4 text-sm" aria-live="polite">
          {result === "reported" ? (
            <p>Finish recorded with agent-reported evidence. Review the result under Your agent below. Tact does not independently verify external actions.</p>
          ) : (
            <>
              <p>{result === "incomplete"
                ? "No completed result with evidence yet. Review the latest run below for what remains."
                : "Waiting for finish. Ask your agent to finish the same run with what it checked or report the exact blocker."}</p>
              <button type="button" className="mt-3 link-underline" onClick={() => router.refresh()}>Check finish</button>
            </>
          )}
        </div>
      ) : null}
      {settled ? null : (
        <ol className="mt-7 space-y-7" aria-label="What to do next">
          <li>
            <div className="flex items-center gap-3">
              <StepMark done={hasRule} label="1" />
              <h3 className="font-heading text-base tracking-tight">State a rule</h3>
              <StepState done={hasRule} />
            </div>
            <div className="mt-3 sm:pl-9">
              <p className="max-w-2xl text-sm leading-relaxed text-muted">
                {hasRule
                  ? "Your rules are saved to this account. start hands them back on every task, in any client you connect."
                  : "Tell your agent one thing it must always or never do. It is saved to this account, and start hands it back on every task, in any client you connect."}
              </p>
              {hasRule ? null : <AgentPrompt className="mt-3" label="Rule prompt" text={RULE_PROMPT} />}
            </div>
          </li>
          <li>
            <div className="flex items-center gap-3">
              <StepMark done={ranAgain} label="2" />
              <h3 className="font-heading text-base tracking-tight">Run a second task</h3>
              <StepState done={ranAgain} />
            </div>
            <div className="mt-3 sm:pl-9">
              <p className="max-w-2xl text-sm leading-relaxed text-muted">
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
        <summary className="cursor-pointer px-4 py-3 text-sm text-ink">
          <h3 className="inline font-body text-sm font-normal">Connect another client or manage your API key</h3>
        </summary>
        <div className="space-y-4 px-4 pb-4">
          <InstallTabs
            initialClient={initialClient}
            snippets={snippets}
            onNeedKey={() => {
              keyBlock.current?.scrollIntoView({ block: "center" });
              keyBlock.current?.querySelector("button")?.focus({ preventScroll: true });
            }}
          />
          <AgentFirstPrompt />
          <div ref={keyBlock}>
            <KeyPanel variant="step" initial={keyInfo} initialPlain={plainKey} onChange={onChange} />
          </div>
        </div>
      </details>
    </section>
  );
}
