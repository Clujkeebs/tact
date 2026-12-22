import raw from "@/data/demo-lesson.generated.json";
import { installClients } from "@/lib/install-client";

/**
 * One mistake, once. The left sheet is what an agent reported to `finish`; the
 * right one is what the next `start` on that kind of work handed back.
 *
 * The task and the report are examples; the lesson on the second sheet is
 * the text `startRun` returned, saved by `scripts/demo-lesson.ts` and held to
 * the code by `tests/demo-lesson.test.ts`. No hooks: it reads without a click.
 */

export interface LessonLoopData {
  days: number;
  report: { problems: { what: string; cause: string; fix: string }[] };
  first: { client: string; request: string };
  finish: { learned: { type: string; text: string }[] };
  second: { client: string; request: string; know: { lessons?: string[] } };
}

/** Cursor has no tab of its own in the install list, so it is named here. */
const APP: Record<string, string> = { ...installClients, cursor: "Cursor" };
const appName = (client: string) => APP[client] ?? client;

const sentence = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;

export function LessonLoop({ demo = raw as LessonLoopData, className = "" }: { demo?: LessonLoopData; className?: string }) {
  const { days, report, first, finish, second } = demo;
  const kept = new Set(finish.learned.map((item) => item.text));
  const lesson = second.know.lessons?.find((text) => kept.has(text));
  const problem = report.problems[0];
  if (!lesson || !problem) return null;

  const rows = [
    ["Went wrong", problem.what],
    ["Cause", problem.cause],
    ["Fix", problem.fix],
  ];

  return (
    <figure className={`min-w-0 ${className}`}>
      <ol className="space-y-3">
        <li className="sheet px-5 py-4 sm:px-6 sm:py-5">
          <p className="sheet-quiet text-[13px]">First task, in {appName(first.client)}</p>
          <p className="sheet-said mt-1 text-pretty">{first.request}</p>
          <p className="mt-4 border-t border-[color:var(--sheet-rule)] pt-3 font-medium">
            Your agent tells <span className="sheet-code">finish</span> what happened
          </p>
          <dl className="mt-2 space-y-1.5">
            {rows.map(([label, text]) => (
              <div key={label} className="grid grid-cols-[5.25rem_minmax(0,1fr)] gap-x-3">
                <dt className="sheet-quiet text-[13px]">{label}</dt>
                <dd>{sentence(text)}</dd>
              </div>
            ))}
          </dl>
        </li>
        <li className="sheet px-5 py-4 sm:px-6 sm:py-5">
          <p className="sheet-quiet text-[13px]">
            {days} days later, in {appName(second.client)}
          </p>
          <p className="sheet-said mt-1 text-pretty">{second.request}</p>
          <p className="mt-4 border-t border-[color:var(--sheet-rule)] pt-3 font-medium">
            <span className="sheet-code">start</span> hands the lesson back before the work begins
          </p>
          <p className="mt-2 px-[0.2em] leading-[1.65]">
            <mark className="sheet-mark">{lesson}</mark>
          </p>
        </li>
      </ol>
      <figcaption className="mt-3 text-[13px] leading-relaxed text-muted">
        The tasks and report are examples. The marked line is what Tact returned.
      </figcaption>
    </figure>
  );
}
