"use client";

import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { DoneWhen, Knows, Plan, SheetGroup, Uses, type StartOutput } from "./run-sheet-parts";

/** Milliseconds before the first character, per character, and of rest before the groups fill. */
const TYPE_START = 300;
const TYPE_STEP = 42;
const TYPE_REST = 320;

/**
 * The run sheet: a request as a person types it, and the run `start` returns
 * for it, laid out as a document.
 *
 * On load the first request types in and the four groups fill in order. That
 * sequence is CSS only (see "Run sheet" in globals.css): every line is in the
 * layout from the first paint and only its opacity changes, so nothing moves,
 * and with reduced motion everything is simply there.
 *
 * All four runs are rendered in one grid cell and only the selected one is
 * visible, so the sheet is as tall as the tallest run and switching requests
 * never shifts the page.
 */
export function RunSheet({ runs, id }: { runs: StartOutput[]; id?: string }) {
  const [active, setActive] = useState(0);
  const baseId = useId();
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const current = runs[active] ?? runs[0];
  const opening = runs[0]?.request ?? "";
  const typed = TYPE_START + opening.length * TYPE_STEP + TYPE_REST;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const last = runs.length - 1;
    const next =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? (active + 1) % runs.length
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? (active + last) % runs.length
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

  // The file behind the sheet is regenerated with the agent code: with no run to print, print nothing.
  if (!current) return null;

  return (
    <div className="sheet-stack">
      <article
        id={id}
        className="sheet sheet-intro scroll-mt-24"
        aria-label="A run sheet"
        style={{ ["--type-start" as string]: `${TYPE_START}ms`, ["--type-step" as string]: `${TYPE_STEP}ms`, ["--typed" as string]: `${typed}ms` } as CSSProperties}
      >
        <header className="sheet-head">
          <p className="sheet-label">Request</p>
          <div className="min-w-0">
            <div className="grid">
              {runs.map((run, index) => (
                <p
                  key={run.request}
                  className={`sheet-request col-start-1 row-start-1 ${index === active ? "" : "invisible"}`}
                  aria-hidden={index === active ? undefined : true}
                >
                  {index === 0 ? (
                    <>
                      <span className="sr-only">{run.request}</span>
                      <span aria-hidden="true">
                        {Array.from(run.request).map((character, position, all) => (
                          <span
                            key={position}
                            className={position === all.length - 1 ? "sheet-char sheet-char-last" : "sheet-char"}
                            style={{ ["--c" as string]: position }}
                          >
                            {character}
                          </span>
                        ))}
                      </span>
                    </>
                  ) : (
                    run.request
                  )}
                </p>
              ))}
            </div>

            <div className="sheet-tabs" role="tablist" aria-label="Sample requests" onKeyDown={onKeyDown}>
              {runs.map((run, index) => {
                const selected = index === active;
                return (
                  <button
                    key={run.request}
                    ref={(node) => {
                      tabs.current[index] = node;
                    }}
                    type="button"
                    role="tab"
                    id={`${baseId}-tab-${index}`}
                    aria-selected={selected}
                    aria-controls={`${baseId}-panel-${index}`}
                    tabIndex={selected ? 0 : -1}
                    className="sheet-tab"
                    onClick={() => setActive(index)}
                  >
                    {run.request}
                  </button>
                );
              })}
            </div>
          </div>
          {current.understood?.kind ? (
            <p className="sheet-read">
              Tact reads it as <code className="sheet-code">{current.understood.kind}</code>
              {current.understood.size ? (
                <>
                  , <code className="sheet-code">{current.understood.size}</code>
                </>
              ) : null}
            </p>
          ) : null}
        </header>

        <div className="grid">
          {runs.map((run, index) => {
            const selected = index === active;
            return (
              <div
                key={run.request}
                role="tabpanel"
                id={`${baseId}-panel-${index}`}
                aria-labelledby={`${baseId}-tab-${index}`}
                aria-hidden={selected ? undefined : true}
                tabIndex={selected ? 0 : -1}
                className={`sheet-body col-start-1 row-start-1 ${selected ? "" : "invisible"}`}
              >
                <div className="sheet-column">
                  <SheetGroup label="Knows" order={0}>
                    <Knows run={run} />
                  </SheetGroup>
                  <SheetGroup label="Uses" order={1}>
                    <Uses run={run} />
                  </SheetGroup>
                </div>
                <div className="sheet-column">
                  <SheetGroup label="Plan" order={2}>
                    <Plan run={run} />
                  </SheetGroup>
                  <SheetGroup label="Done when" order={3}>
                    <DoneWhen run={run} />
                  </SheetGroup>
                </div>
              </div>
            );
          })}
        </div>

        <footer className="sheet-foot">
          <p>Italic lines are the user&apos;s own words. Marked lines were learned on earlier runs.</p>
          <p>Real output of the start call for a sample account.</p>
        </footer>
      </article>
    </div>
  );
}
