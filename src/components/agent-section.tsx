import Link from "next/link";
import type { ReactNode } from "react";
import { SETUP_PROMPT } from "@/lib/activation";
import type { Inventory } from "@/lib/agent/inventory";
import { MEMORY_LIMITS, type Memory } from "@/lib/agent/memory";
import { evidenceBackedRunCount, hasRecordedEvidence, runRecord, type RunEntry } from "@/lib/agent/run";
import type { UserSkill } from "@/lib/agent/user-skills";
import { formatDate, formatDateTime, formatShortDate } from "@/lib/format";
import { planLimits } from "@/lib/plans";
import type { Plan } from "@/lib/types";
import { AgentPrompt } from "./agent-first-prompt";
import {
  alsoKept,
  capped,
  countOf,
  learned,
  learnedLabel,
  runOutcome,
  runRecordLine,
  tokensSavedLine,
  setupCounts,
  setupRows,
  skillsByUse,
  skillUse,
  type Tone,
} from "./agent-view";

const TONE_TEXT: Record<Tone, string> = {
  good: "text-success",
  warn: "text-warning",
  bad: "text-danger",
  quiet: "text-muted",
};

const TONE_DOT: Record<Tone, string> = {
  good: "bg-success",
  warn: "bg-warning",
  bad: "bg-danger",
  quiet: "bg-line",
};

const TAG = "text-xs leading-normal";

/** One part of the section: its name and a line about it on the left, the records on the right. */
function Part({ title, about, children }: { title: string; about: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-x-8 gap-y-4 border-t border-line/30 p-5 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <div>
        <h3 className="font-heading text-base tracking-tight">{title}</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted">{about}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="max-w-2xl text-sm leading-relaxed text-muted">{children}</p>;
}

function More({ count, children }: { count: number; children?: ReactNode }) {
  if (count <= 0) return null;
  return (
    <p className="mt-3 border-t border-line/20 pt-3 text-xs leading-relaxed text-muted">
      and {count.toLocaleString("en-US")} more{children ? <>. {children}</> : "."}
    </p>
  );
}

/**
 * The dashboard's "Your agent" section: what Tact keeps for this account and
 * hands back at the start of a task. Server-rendered from the four records the
 * page loaded for the signed-in account. Everything in them was written by the
 * user or their agent, so it is rendered as text and never as HTML. Each piece
 * sits in a bdi element: right-to-left text reads in its own order and cannot
 * reorder the label beside it. Long words wrap; nothing here is cut.
 */
export function AgentSection({
  plan,
  inventory,
  runs,
  memories,
  skills,
}: {
  plan: Plan;
  inventory: Inventory;
  runs: RunEntry[];
  memories: Memory[];
  skills: UserSkill[];
}) {
  const limits = planLimits(plan);
  const setups = setupRows(inventory);
  const recentRuns = capped(runs);
  const evidenceBackedRuns = evidenceBackedRunCount(runs);
  const lessons = learned(memories);
  const kept = alsoKept(memories);
  const savedSkills = capped(skillsByUse(skills));

  return (
    <section className="card" aria-labelledby="agent-heading">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 p-5">
        <div>
          <h2 id="agent-heading" className="font-heading text-lg tracking-tight">
            Your agent
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            What Tact keeps for this account and hands back at the start of a task. All of it came from you or your
            agent.
          </p>
        </div>
        <Link href="/docs#loop" className={`${TAG} inline-flex min-h-10 items-center text-muted hover:text-ink`}>
          How the loop works
        </Link>
      </div>

      <Part
        title="Setup"
        about={
          setups.length === 0
            ? "What your agent has installed, per client."
            : "What your agent has installed, per client. Ask it to call Tact setup again after you add or remove something."
        }
      >
        {setups.length === 0 ? (
          <div className="space-y-3">
            <Empty>
              No setup synced yet. Paste this into your agent and it lists its servers, skills, plugins and connectors
              once. From then on start names the installed one to use for each task.
            </Empty>
            <AgentPrompt label="Setup prompt" text={SETUP_PROMPT} className="max-w-2xl" />
          </div>
        ) : (
          <ul className="divide-y divide-line/20">
            {setups.map((row) => (
              <li
                key={row.client}
                className="grid gap-x-6 gap-y-1 py-2.5 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto] md:items-baseline"
              >
                <p className="min-w-0 break-words text-sm text-ink">
                  <bdi className="font-mono text-[12.5px]">{row.client}</bdi>
                  {row.model ? (
                    <span className="text-muted">
                      {" "}
                      on <bdi>{row.model}</bdi>
                    </span>
                  ) : null}
                </p>
                <p className="text-sm text-muted">{setupCounts(row)}</p>
                <p className={`${TAG} text-muted`}>Synced {formatDate(row.synced_at)}</p>
              </li>
            ))}
          </ul>
        )}
      </Part>

      <Part
        title="Recent runs"
        about={
          runs.length === 0
            ? "Newest first."
            : `${runRecordLine(runRecord(runs))}. ${tokensSavedLine(runs) ? `${tokensSavedLine(runs)}. ` : ""}Your plan keeps the last ${countOf(limits.agent.runHistory, "run")}.`
        }
      >
        {runs.length === 0 ? (
          <Empty>
            A run is one task your agent takes through Tact. No saved runs available. Whether your client called Tact is unknown. Check the tool history in your chat.
          </Empty>
        ) : (
          <>
            {evidenceBackedRuns > 0 ? (
              <p className="mb-3 text-sm text-muted">
                {countOf(evidenceBackedRuns, "run")} with client-reported evidence in saved history.
              </p>
            ) : null}
            <ul className="divide-y divide-line/20">
              {recentRuns.items.map((run) => {
                const outcome = run.finished_at && run.outcome === "done" && !hasRecordedEvidence(run)
                  ? { label: "Reported done", tone: "quiet" as const } : runOutcome(run);
                return (
                  <li
                    key={run.id}
                    className="grid gap-x-6 gap-y-1.5 py-2.5 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,1fr)_6rem_7.5rem_8rem] md:items-baseline"
                  >
                    <p className="min-w-0 break-words text-sm leading-relaxed text-ink">
                      <bdi>{run.goal}</bdi>
                      {hasRecordedEvidence(run) ? <span className="ml-2 text-xs text-muted">Client-reported evidence</span> : null}
                    </p>
                    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 md:contents">
                      <p className="font-mono text-[11px] text-muted">
                        <span className="sr-only">Kind: </span>
                        {run.kind}
                      </p>
                      <p className={`inline-flex items-baseline gap-1.5 ${TAG} ${TONE_TEXT[outcome.tone]}`}>
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 shrink-0 -translate-y-px rounded-full ${TONE_DOT[outcome.tone]}`}
                        />
                        <span className="sr-only">Outcome: </span>
                        {outcome.label}
                      </p>
                      <p className="text-xs text-muted md:text-right">
                        <span className="sr-only">Started: </span>
                        {formatDateTime(run.started_at)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
            <More count={recentRuns.more} />
          </>
        )}
      </Part>

      <Part
        title="What it has learned"
        about={`${memories.length.toLocaleString("en-US")} of ${countOf(MEMORY_LIMITS[plan], "memory", "memories")} used. Traps come first: a lesson that has come up twice or more.`}
      >
        {lessons.items.length === 0 ? (
          <Empty>
            Nothing learned yet. When a run ends with finish, your agent reports what went wrong, what fixed it and
            anything you corrected. Tact keeps it and start hands it to the next run it applies to.
          </Empty>
        ) : (
          <>
            <ul className="divide-y divide-line/20">
              {lessons.items.map((item) => (
                <li
                  key={item.id}
                  className="grid gap-x-6 gap-y-1 py-2.5 first:pt-0 last:pb-0 sm:grid-cols-[6rem_minmax(0,1fr)_auto] sm:items-baseline"
                >
                  <p className={`${TAG} ${item.kind === "trap" ? "text-warning" : "text-muted"}`}>
                    {learnedLabel(item.kind)}
                  </p>
                  <p className="min-w-0 break-words text-sm leading-relaxed text-ink">
                    <bdi>{item.text}</bdi>
                    {item.scope === "global" ? null : (
                      <>
                        {/* An en space, not a margin, and no nowrap: a long project name wraps, and starts flush when it does. */}
                        {" "}
                        <bdi className="font-mono text-[10.5px] text-muted">{item.scope}</bdi>
                      </>
                    )}
                  </p>
                  <p className="text-xs text-muted sm:text-right">
                    {item.kind === "trap" ? `Seen ${countOf(item.seen, "time")}` : formatShortDate(item.at)}
                  </p>
                </li>
              ))}
            </ul>
            <More count={lessons.more}>Ask your agent to recall them.</More>
          </>
        )}
        {kept ? (
          <p
            className={`text-xs leading-relaxed text-muted ${lessons.more > 0 ? "mt-1" : "mt-3 border-t border-line/20 pt-3"}`}
          >
            Also kept, as you stated them: {kept}.
          </p>
        ) : null}
      </Part>

      <Part
        title="Saved skills"
        about={`${skills.length.toLocaleString("en-US")} of ${countOf(limits.agent.savedSkills, "saved skill")} used. Your own way of doing a job, handed back when the same kind of job comes up.`}
      >
        {skills.length === 0 ? (
          <Empty>
            No saved skills yet. When you like how a job was done, ask your agent to save it as a skill with Tact: when
            to use it, the steps, and the check that proves it worked.
          </Empty>
        ) : (
          <>
            <ul className="divide-y divide-line/20">
              {savedSkills.items.map((skill) => (
                <li
                  key={skill.id}
                  className="grid gap-x-6 gap-y-1 py-2.5 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline"
                >
                  <p className="min-w-0 break-words text-sm text-ink">
                    <bdi>{skill.title}</bdi>
                  </p>
                  <p className="text-xs text-muted sm:text-right">{skillUse(skill)}</p>
                </li>
              ))}
            </ul>
            <More count={savedSkills.more} />
          </>
        )}
      </Part>
    </section>
  );
}
