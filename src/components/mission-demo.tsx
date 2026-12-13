import Link from "next/link";
import { nextStep, startMission } from "@/lib/agent/mission";
import { skillCategories, SKILLS } from "@/lib/agent/skills";

const GOAL = "build a waitlist page for my coffee subscription app";

/**
 * Mission mode, shown with real output: start_mission and one next_step are run
 * at build time on a sample goal, so the transcript is exactly what an agent
 * receives, not a mock-up.
 */
export function MissionDemo() {
  const started = startMission({ goal: GOAL });
  const second = nextStep({ mission: started.mission, outcome: "done", skills_used: ["agent.mission"] });
  // Walk the same mission to its quality gate and report a page that is not good enough yet.
  let token = second.mission;
  let atGate = second;
  while (atGate.step && !atGate.step.gate) {
    atGate = nextStep({ mission: token, outcome: "done", evidence: { grade: "A" } });
    token = atGate.mission;
  }
  const belowBar = nextStep({ mission: token, outcome: "done", evidence: { grade: "C", score: 74 } });
  const passed = nextStep({ mission: belowBar.mission, outcome: "done", evidence: { grade: "B", score: 86 } });
  const categories = skillCategories()
    .filter((entry) => entry.category !== "sections" && entry.category !== "pages")
    .slice(0, 8);

  return (
    <div className="mt-10 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="min-w-0 overflow-hidden rounded-panel border border-line/60 bg-surface/70">
        <div className="flex items-center justify-between border-b border-line/50 px-5 py-3 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
          <span className="text-ink">start_mission → next_step</span>
          <span>real output</span>
        </div>
        <div className="space-y-5 p-5 font-mono text-[12px] leading-relaxed">
          <p className="text-muted">
            <span className="text-accent">goal</span> “{GOAL}”
          </p>
          <div>
            <p className="text-muted">
              <span className="text-accent">plan</span> · {started.kind} · {started.plan.length} steps
            </p>
            <ol className="mt-2 space-y-1 text-ink/90">
              {started.plan.map((line) => (
                <li key={line} className="break-words">
                  {line}
                </li>
              ))}
            </ol>
          </div>
          <div className="border-t border-line/40 pt-4">
            <p className="text-muted">
              <span className="text-accent">next_step</span> outcome “done” → status {second.status} · {second.progress}
            </p>
            {second.step ? (
              <>
                <p className="mt-2 text-ink">
                  step {second.step.number}/{second.step.of} · {second.step.id}
                </p>
                <p className="mt-1 break-words font-sans text-[13px] text-ink/90">{second.step.do}</p>
                <p className="mt-2 break-words text-muted">skills: {second.step.skills.map((skill) => skill.id).join(", ")}</p>
                <p className="mt-1 break-words text-muted">check: {second.step.check}</p>
              </>
            ) : null}
          </div>
          {atGate.step ? (
            <div className="border-t border-line/40 pt-4">
              <p className="text-muted">
                <span className="text-accent">step {atGate.step.number}</span> · {atGate.step.id} · quality gate
              </p>
              <p className="mt-2 text-muted">
                <span className="text-accent">next_step</span> evidence grade “C” → status{" "}
                <span className="text-ink">{belowBar.status}</span>
              </p>
              <p className="mt-1 break-words font-sans text-[13px] text-ink/90">{belowBar.retry_hint}</p>
              <p className="mt-3 text-muted">
                <span className="text-accent">next_step</span> evidence grade “B” → status{" "}
                <span className="text-ink">{passed.status}</span> · {passed.progress}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="min-w-0 space-y-6">
        <ul className="space-y-4 text-sm leading-relaxed text-muted">
          <li>
            <span className="text-ink">It plans.</span> One goal becomes a short list of steps, each with the tools to
            call and a check the agent runs itself.
          </li>
          <li>
            <span className="text-ink">It keeps going.</span> Every reply is the next instruction. A failed step gets one
            retry with a different approach; a blocked step stops with one clear question for you.
          </li>
          <li>
            <span className="text-ink">It won&apos;t let the agent quit early.</span> Quality-gated steps only complete
            with proof: an audit grade of B or better. Below the bar, the agent gets the fixes and goes again.
          </li>
          <li>
            <span className="text-ink">It keeps the thread.</span> save_checkpoint stores the job&apos;s state; after a
            context compaction or in a new session, load_checkpoint hands it back as a resume prompt. context_budget
            says what to drop before the window fills.
          </li>
          <li>
            <span className="text-ink">It checks its sources.</span> check_sources confirms a quote is really on the page
            before the agent states it, and find_mcp_servers searches the official MCP Registry when a capability is
            missing.
          </li>
          <li>
            <span className="text-ink">It learns.</span> Agents report which skills worked; the ones that keep working rank
            higher for everyone.
          </li>
        </ul>
        <div className="rounded-card border border-line/40 bg-surface/40 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">{SKILLS.length} skills</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {categories.map((entry) => (
              <Link
                key={entry.category}
                href={`/skills?category=${entry.category}`}
                className="border border-line/50 px-2.5 py-1 font-mono text-[11px] text-ink/90 transition hover:border-accent"
              >
                {entry.category} · {entry.count}
              </Link>
            ))}
          </div>
          <Link href="/skills" className="mt-4 inline-block text-sm text-ink link-underline">
            Browse every skill →
          </Link>
        </div>
      </div>
    </div>
  );
}
