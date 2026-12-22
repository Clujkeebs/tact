import { countWord, Knows, ordinalWord, SheetGroup, tally, Uses, type StartOutput } from "./run-sheet-parts";

// The home page imports the number words from here.
export { countWord, ordinalWord };

/**
 * The same request started twice by the same account: before any run was
 * finished, and after `later.record.runs` of them. Each sheet prints what
 * `start` returned under Knows and Uses (the plan is the same both times), and
 * the later one marks every line the first did not have.
 */
export function RunCompare({ first, later }: { first: StartOutput; later: StartOutput }) {
  const finished = later.record?.runs ?? 0;
  const days = later.setup?.age_days ?? 0;

  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
      <RunPage
        id="run-first"
        title="The first run"
        note="Day one. No run has finished yet."
        run={first}
      />
      <RunPage
        id="run-later"
        title={`The ${ordinalWord(finished + 1)} run`}
        note={`${days} days later. ${later.record ? `${countWord(finished)[0].toUpperCase()}${countWord(finished).slice(1)} runs finished: ${tally(later.record)}.` : ""}`}
        run={later}
        since={first}
      />
    </div>
  );
}

function RunPage({ id, title, note, run, since }: { id: string; title: string; note: string; run: StartOutput; since?: StartOutput }) {
  return (
    <article className="sheet" aria-labelledby={id}>
      <header className="sheet-title">
        <h3 id={id}>{title}</h3>
        <p>{note}</p>
      </header>
      <div className="sheet-body sheet-body-single">
        <SheetGroup label="Request" order={0}>
          <p className="sheet-said">{run.request}</p>
        </SheetGroup>
        <SheetGroup label="Knows" order={1}>
          <Knows run={run} full since={since} />
        </SheetGroup>
        <SheetGroup label="Uses" order={2}>
          <Uses run={run} since={since} />
        </SheetGroup>
      </div>
    </article>
  );
}
