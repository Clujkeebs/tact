"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { countWord, DoneWhen, Learned, learnedSince, Plan, routedCount, Said, SheetGroup, Uses, type PastRun, type StartOutput } from "./run-sheet-parts";

/**
 * One request on one sample account, as `npm run demo:runs` writes it under
 * `versus`: what `start` returned on the account's first day and what it
 * returned after the account's finished runs. Every field may be missing,
 * because the file is regenerated whenever the agent code changes.
 */
export interface VersusEntry {
  id?: string;
  /** The chip. Falls back to the request. */
  label?: string;
  /** The id of the account that asks. */
  account?: string;
  request?: string;
  first?: StartOutput;
  later?: StartOutput;
}

/** A sample account, as written under `accounts`. */
export interface VersusAccount {
  id?: string;
  /** "A developer working in Claude Code". */
  who?: string;
  /** The runs it finished between its first day and its latest start, oldest first. */
  history?: PastRun[];
}

type Stage = "first" | "later";

/**
 * The widest a line of the sheet may run: under 80 characters at the sheet's
 * 14 px. Lines break so that the last one is not a stray word or two.
 */
const MEASURE = "max-w-[28.5rem] text-pretty";

/** "A developer working in Claude Code" as it reads after a colon. Anything that does not open with an article is left alone. */
const afterColon = (text: string) => (/^An? /.test(text) ? `a${text.slice(1)}` : text);

/**
 * The same request, without Tact and with it.
 *
 * Left: the request alone, the words as typed and nothing else. Right: what
 * `start` returns for those words on a sample account, set as a run sheet. A
 * switch moves the sheet between the account's first day and its latest run,
 * where every line the first day did not have is marked, and where the record
 * opens to list the runs that were finished in between. The chips pick the
 * request. Everything printed, the numbers included, is read from the
 * generated file; what the file does not have is left out.
 */
export function RunVersus({
  entries,
  accounts = [],
  id,
  label = "Sample requests",
}: {
  entries: VersusEntry[];
  accounts?: VersusAccount[];
  id?: string;
  /** The name of the row of chips. Change it if another list of sample requests shares the page. */
  label?: string;
}) {
  const [active, setActive] = useState(0);
  const [stage, setStage] = useState<Stage>("later");
  const baseId = useId();
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const sheet = useRef<HTMLElement | null>(null);

  const shown = (Array.isArray(entries) ? entries : []).filter((entry) => entry && (entry.first || entry.later));
  const entry = shown[Math.min(active, shown.length - 1)];
  if (!entry) return null;

  const view: Stage = entry.later && (stage === "later" || !entry.first) ? "later" : "first";
  const run = (view === "later" ? entry.later : entry.first) as StartOutput;
  const since = view === "later" ? entry.first : undefined;
  const request = entry.request ?? run.request ?? "";
  const words = request.trim().split(/\s+/).filter(Boolean).length;
  const account = (Array.isArray(accounts) ? accounts : []).find((item) => item?.id !== undefined && item.id === entry.account);
  const who = account?.who;

  // Both names are read from the data: the day the first start was made, and
  // the number of the run that follows the ones already finished.
  const firstDay = entry.first?.setup?.age_days;
  const firstName = typeof firstDay === "number" ? `Day ${firstDay + 1}` : "First run";
  const sinceFirst = typeof firstDay === "number" ? `day ${firstDay + 1}` : "the first run";
  const finished = entry.later?.record?.runs;
  const laterName = typeof finished === "number" ? `Run ${finished + 1}` : "A later run";
  const fresh = since ? learnedSince(run, since) : 0;
  const kind = run.understood?.kind;
  const size = run.understood?.size;

  const ran = (count: number) => `${countWord(count)} ${count === 1 ? "run" : "runs"} finished`;
  const before = entry.first?.record?.runs ?? 0;
  const status =
    view === "first"
      ? before > 0
        ? `${firstName}: ${ran(before)}.`
        : `${firstName}: no run has finished yet, so nothing is marked.`
      : [
          typeof finished === "number" ? `${laterName}: ${ran(finished)}.` : `${laterName}.`,
          fresh > 0 ? `The ${fresh === 1 ? "marked line is" : `${countWord(fresh)} marked lines are`} new since ${sinceFirst}.` : "",
        ]
          .filter(Boolean)
          .join(" ");

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const last = shown.length - 1;
    const next =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? (active + 1) % shown.length
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? (active + last) % shown.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : -1;
    if (next < 0) return;
    event.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  }

  /**
   * Moving to the later run lights its marks one after another, top to
   * bottom: the one motion here, and only after the visitor asks for it. With
   * reduced motion the marks are simply there.
   */
  function choose(next: Stage) {
    if (next === view) return;
    flushSync(() => setStage(next));
    if (next !== "later" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    sheet.current?.querySelectorAll<HTMLElement>(".sheet-mark").forEach((mark, index) => {
      mark.animate?.([{ backgroundColor: "transparent", boxShadow: "0.2em 0 0 transparent, -0.2em 0 0 transparent" }, {}], {
        duration: 520,
        delay: 90 + index * 120,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "backwards",
      });
    });
  }

  const stages: { value: Stage; name: string }[] = [
    { value: "first", name: firstName },
    { value: "later", name: laterName },
  ];

  return (
    <div id={id} className="scroll-mt-[calc(var(--nav-h,5rem)+1rem)]">
      <div role="tablist" aria-label={label} className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" onKeyDown={onKeyDown}>
        {shown.map((item, index) => {
          const selected = item === entry;
          return (
            <button
              key={item.id ?? index}
              ref={(node) => {
                tabs.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${index}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel`}
              tabIndex={selected ? 0 : -1}
              className="min-h-11 rounded-control border border-line/80 px-4 py-2 text-left text-sm leading-snug text-ink transition-colors hover:border-ink/60 aria-selected:border-ink aria-selected:bg-ink aria-selected:text-background"
              onClick={() => setActive(index)}
            >
              {item.label ?? item.request ?? item.later?.request ?? item.first?.request}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`${baseId}-panel`}
        aria-labelledby={`${baseId}-tab-${shown.indexOf(entry)}`}
        className="mt-8 grid gap-y-4 lg:grid-cols-[minmax(17rem,1fr)_minmax(0,41rem)] lg:gap-x-12"
      >
        <div className="lg:col-start-1 lg:row-start-1">
          <h3 id={`${baseId}-alone`} className="text-h3 text-ink">
            The request alone
          </h3>
          <p className="mt-1 max-w-[44ch] text-sm leading-normal text-muted">
            {who ? `Typed by a sample account: ${afterColon(who)}.` : "Typed by a sample account."}
          </p>
        </div>

        <div className="lg:col-start-1 lg:row-start-2">
          <div className="sheet px-5 pb-4 pt-5 lg:sticky lg:top-[calc(var(--nav-h,5rem)+1.5rem)]" role="group" aria-labelledby={`${baseId}-alone`}>
            <p className="sheet-label">Request</p>
            <p className="sheet-request mt-2 text-[2rem] leading-[1.12] [overflow-wrap:anywhere]">{request}</p>
            <p className="sheet-note mt-4 text-right">
              {words} {words === 1 ? "word" : "words"}
            </p>
            <span aria-hidden="true" className="pointer-events-none absolute left-full top-[2.75rem] hidden w-12 border-t border-dashed border-line lg:block">
              <span className="absolute bottom-1.5 left-0 w-full text-center font-mono text-[11px] leading-none text-muted">start</span>
            </span>
          </div>
        </div>

        <div className="mt-6 lg:col-start-2 lg:row-start-1 lg:mt-0">
          <h3 id={`${baseId}-with`} className="text-h3 text-ink">
            What Tact returns for it
          </h3>
          <p role="status" className="mt-1 text-sm leading-normal text-muted">
            {status}
          </p>
        </div>

        <article ref={sheet} className="sheet min-w-0 lg:col-start-2 lg:row-start-2" aria-labelledby={`${baseId}-with`}>
          <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-[var(--sheet-pad)] pb-5 pt-[var(--sheet-pad)]">
            {entry.first && entry.later ? (
              <fieldset className="min-w-0">
                <legend className="sr-only">Which run of this request to show</legend>
                <div className="inline-flex rounded-[5px] border border-[color:var(--sheet-ink)] p-[3px]">
                  {stages.map(({ value, name }) => (
                    <label key={value} className="relative cursor-pointer">
                      <input
                        type="radio"
                        className="peer sr-only"
                        name={`${baseId}-stage`}
                        value={value}
                        checked={view === value}
                        onChange={() => choose(value)}
                      />
                      <span className="flex min-h-10 min-w-[5.25rem] items-center justify-center rounded-[3px] px-4 text-[13.5px] font-medium leading-none transition-colors peer-checked:bg-[color:var(--sheet-ink)] peer-checked:text-[color:var(--color-text)] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-[3px] peer-focus-visible:outline-[color:var(--sheet-ink)]">
                        {name}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : (
              <p className="sheet-label">{view === "later" ? laterName : firstName}</p>
            )}
            {kind ? (
              <p className="text-[13px] text-[color:var(--sheet-quiet)]">
                Tact reads it as <code className="sheet-code text-[color:var(--sheet-ink)]">{kind}</code>
                {size ? (
                  <>
                    , <code className="sheet-code text-[color:var(--sheet-ink)]">{size}</code>
                  </>
                ) : null}
              </p>
            ) : null}
          </header>

          <div className="sheet-body sheet-body-single">
            <SheetGroup label="Rules" order={0}>
              <div className={MEASURE}>
                <Said run={run} since={since} />
              </div>
            </SheetGroup>
            <SheetGroup label="Learned" order={1}>
              <div className={MEASURE}>
                <Learned
                  run={run}
                  since={since}
                  history={view === "later" ? account?.history : undefined}
                  empty={view === "first" ? "Nothing yet. No run has finished on this account." : "Nothing new for this request."}
                />
              </div>
            </SheetGroup>
            {routedCount(run) > 0 ? (
              <SheetGroup label="Tools" order={2}>
                <div className={MEASURE}>
                  <Uses run={run} since={since} />
                </div>
              </SheetGroup>
            ) : null}
            {(run.plan?.steps?.length ?? 0) > 0 ? (
              <SheetGroup label="Plan" order={3}>
                <div className={MEASURE}>
                  <Plan run={run} />
                </div>
              </SheetGroup>
            ) : null}
            {(run.done_when?.length ?? 0) > 0 ? (
              <SheetGroup label="Done when" order={4}>
                <div className={MEASURE}>
                  <DoneWhen run={run} />
                </div>
              </SheetGroup>
            ) : null}
          </div>

          <footer className="sheet-foot flex-col">
            <p>Italic lines are the account&apos;s own words.</p>
            {fresh > 0 ? <p>Marked lines were learned on earlier runs.</p> : null}
            <p>Real output of the start call for a sample account.</p>
          </footer>
        </article>
      </div>
    </div>
  );
}
