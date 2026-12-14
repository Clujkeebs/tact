import { Knows, SheetGroup, Uses, type StartOutput } from "./run-sheet-parts";

const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const ORDINAL = ["zeroth", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"];

/** "ten" for 10. Past twelve, the digits. */
export const countWord = (count: number) => SMALL[count] ?? String(count);
/** "eleventh" for 11. Past twelve, the digits. */
export const ordinalWord = (count: number) => ORDINAL[count] ?? `${count}th`;

/** "8 done, 1 partial, 1 failed", leaving out what did not happen. */
function tally(record: NonNullable<StartOutput["record"]>): string {
  return [
    [record.done, "done"],
    [record.partial, "partial"],
    [record.failed, "failed"],
  ]
    .filter(([count]) => Number(count) > 0)
    .map(([count, label]) => `${count} ${label}`)
    .join(", ");
}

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
