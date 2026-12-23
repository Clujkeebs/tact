import type { ReactNode } from "react";
import type { TrainingView } from "@/lib/agent/training";
import { formatShortDate } from "@/lib/format";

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

/**
 * The dashboard's "Training" section: the same counts and cards the `train`
 * tool returns. Server-rendered and read only: an answer goes through the
 * user's agent. What the user or an agent wrote is rendered as text.
 */
export function TrainingPanel({ view }: { view: TrainingView | null }) {
  const progress = view?.progress;
  const { last, previous } = progress?.first_pass ?? {};
  const facts = progress && last && previous ? [
    { label: "First time right, last 10 runs", value: last.of ? `${last.passed} of ${last.of}` : "No runs yet" },
    { label: "First time right, 10 before that", value: previous.of ? `${previous.passed} of ${previous.of}` : "No runs yet" },
    { label: "Mistakes on record", value: String(progress.mistakes.seen) },
    { label: "Came back after it was recorded", value: String(progress.mistakes.came_back) },
  ] : [];
  return (
    <section className="card" aria-labelledby="training-heading">
      <div className="p-5">
        <h2 id="training-heading" className="font-heading text-lg tracking-tight">Training</h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
          {progress ? progress.sentence : "Training numbers are unavailable right now. Refresh to try again."}
        </p>
      </div>
      {view && progress ? (
        <>
          <Part title="Is it getting better" about="Weeks start on Monday, UTC. Counted from the runs and lessons your plan keeps.">
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt className="text-xs text-muted">{fact.label}</dt>
                  <dd className="mt-0.5 font-heading text-xl tabular-nums text-ink">{fact.value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-5 overflow-x-auto" tabIndex={0} role="region" aria-label="Training by week">
              <table className="w-full min-w-[30rem] text-sm">
                <thead>
                  <tr className="text-xs text-muted">
                    <th scope="col" className="py-2 pr-4 text-left font-normal">Week of</th>
                    <th scope="col" className="px-2 py-2 text-right font-normal">Finished</th>
                    <th scope="col" className="px-2 py-2 text-right font-normal">First time right</th>
                    <th scope="col" className="px-2 py-2 text-right font-normal">New mistakes</th>
                    <th scope="col" className="px-2 py-2 text-right font-normal">Came back</th>
                    <th scope="col" className="py-2 pl-2 text-right font-normal">Rules on topic</th>
                  </tr>
                </thead>
                <tbody>
                  {progress.weeks.map((week) => (
                    <tr key={week.week_of} className="border-t border-line/20 tabular-nums text-ink">
                      <th scope="row" className="py-2 pr-4 text-left font-normal text-muted">{formatShortDate(week.week_of)}</th>
                      <td className="px-2 py-2 text-right">{week.finished}</td>
                      <td className="px-2 py-2 text-right">{week.first_pass}</td>
                      <td className="px-2 py-2 text-right">{week.new_mistakes}</td>
                      <td className="px-2 py-2 text-right">{week.came_back}</td>
                      <td className="py-2 pl-2 text-right">{week.rules_used}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Part>
          <Part title="Needs your eye" about={'To answer, tell your agent: "Tact, review what you learned".'}>
            {view.cards.length === 0 ? (
              <p className="max-w-2xl text-sm leading-relaxed text-muted">Nothing to decide right now. To teach Tact something, tell your agent what to do differently and ask it to train Tact on it.</p>
            ) : (
              <ul className="divide-y divide-line/20">
                {view.cards.map((card) => (
                  <li key={card.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="break-words text-sm leading-relaxed text-ink"><bdi>{card.question}</bdi></p>
                    <p className="mt-0.5 break-words text-xs leading-relaxed text-muted"><bdi>{card.because}</bdi></p>
                  </li>
                ))}
              </ul>
            )}
          </Part>
        </>
      ) : null}
    </section>
  );
}
