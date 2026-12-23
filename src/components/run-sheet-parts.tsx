import type { CSSProperties, ReactNode } from "react";

/**
 * The pieces of a run sheet: one `start` response laid out as a document.
 *
 * Two voices share the sheet and are set differently on purpose. Lines the
 * user wrote (their request, rules, permissions, stack, corrections) are in
 * the display serif italic, because they are quotes. Lines Tact wrote (the
 * trap, the routing, the plan, the finish line) are in the body face. What a
 * run learned from earlier runs is marked with a highlighter.
 *
 * No hooks and no browser APIs here, so the client components and the
 * server-rendered comparison can both use these.
 */

/**
 * The fields of a `start` response the sheets read, as written by
 * `npm run demo:runs`. Only the request is required: the file is regenerated
 * whenever the agent code changes, so a sheet prints what it finds and leaves
 * out what is gone instead of failing on a missing field.
 */
export interface StartOutput {
  request: string;
  understood?: { kind?: string; size?: string };
  know?: { rules?: string[]; permissions?: string[]; traps?: string[]; preferences?: string[]; stack?: string[] };
  use?: {
    skills?: { id: string; title?: string }[];
    your_skills?: { name: string; why?: string }[];
    yours?: { name: string; type?: string; why?: string }[];
    tact?: string[];
    missing?: { label: string; why?: string; find?: { tool?: string; query?: string } }[];
  };
  plan?: { steps?: { n: number; do: string; check?: string }[] };
  done_when?: string[];
  watch_out?: string;
  setup?: { age_days?: number };
  record?: { runs: number; done?: number; partial?: number; failed?: number };
}

const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const ORDINAL = ["zeroth", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"];

/** "ten" for 10. Past twelve, the digits. */
export const countWord = (count: number) => SMALL[count] ?? String(count);
/** "eleventh" for 11. Past twelve, the digits. */
export const ordinalWord = (count: number) => ORDINAL[count] ?? `${count}th`;

/** "8 done, 1 partial, 1 failed", leaving out what did not happen. */
export function tally(record: NonNullable<StartOutput["record"]>): string {
  return [
    [record.done, "done"],
    [record.partial, "partial"],
    [record.failed, "failed"],
  ]
    .filter(([count]) => Number(count) > 0)
    .map(([count, label]) => `${count} ${label}`)
    .join(", ");
}

/** How an installed item is named on the sheet, by its setup type. */
const INSTALLED_AS: Record<string, string> = {
  mcp_server: "your server",
  connector: "your connector",
  plugin: "your plugin",
  skill: "your skill",
};

/** A list as written, or none when the field is missing. */
const list = <T,>(value: T[] | null | undefined): T[] => (Array.isArray(value) ? value : []);

/** Position of a line in the load sequence: `--g` is its group, `--i` its place in the group. */
const at = (index: number): CSSProperties => ({ ["--i" as string]: index });

/** A trap arrives as one string that ends "(seen 2 times)". The count is set apart; the words are untouched. */
function splitTrap(text: string): { body: string; seen: string | null } {
  const match = /\s*\((seen \d+ times)\)$/.exec(text);
  return match ? { body: text.slice(0, match.index), seen: match[1] } : { body: text, seen: null };
}

/** One labelled band of the sheet: the name in the margin, the lines beside it. */
export function SheetGroup({ label, order, children }: { label: string; order: number; children: ReactNode }) {
  return (
    <div className="sheet-group" style={{ ["--g" as string]: order }}>
      <p className="sheet-label sheet-line" style={at(0)}>
        {label}
      </p>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** A highlighter mark. `fresh` adds the words a screen reader needs to know why it is marked. */
function Marked({ children, fresh }: { children: ReactNode; fresh?: boolean }) {
  return (
    <mark className="sheet-mark">
      {fresh ? <span className="sr-only">New since the first run: </span> : null}
      {children}
    </mark>
  );
}

export interface KnowsProps {
  run: StartOutput;
  /** Also list the stack and stated preferences. The hero keeps to rules, permissions and traps. */
  full?: boolean;
  /** Lines of an earlier run of the same request. Anything not in it is marked as learned since. */
  since?: StartOutput;
}

/** What Tact returns about the user: their own words in italic, then what earlier runs taught it. */
export function Knows({ run, full = false, since }: KnowsProps) {
  const before = since
    ? new Set([...list(since.know?.rules), ...list(since.know?.permissions), ...list(since.know?.stack), ...list(since.know?.preferences)])
    : null;
  const said = [
    ...list(run.know?.rules),
    ...list(run.know?.permissions),
    ...(full ? list(run.know?.stack) : []),
    ...(full ? list(run.know?.preferences) : []),
  ];
  const traps = list(run.know?.traps).map(splitTrap);

  return (
    <ul className="space-y-1.5">
      {said.map((text, index) => {
        const fresh = before ? !before.has(text) : false;
        return (
          <li key={text} className="sheet-said sheet-line" style={at(index)}>
            {fresh ? <Marked fresh>{text}</Marked> : text}
          </li>
        );
      })}
      {traps.map((trap, index) => (
        <li key={trap.body} className="sheet-line sheet-learned" style={at(said.length + index)}>
          <Marked fresh={Boolean(since)}>{trap.body}</Marked>
          {trap.seen ? <span className="sheet-note ml-3 whitespace-nowrap">{trap.seen}</span> : null}
        </li>
      ))}
      {run.watch_out ? (
        <li className="sheet-line sheet-learned" style={at(said.length + traps.length)}>
          <Marked>{run.watch_out}</Marked>
        </li>
      ) : null}
    </ul>
  );
}

/**
 * The two halves of Knows, for a sheet that prints them as separate bands:
 * what the account said (`Said`) and what its finished runs taught (`Learned`).
 * A preference the account had already stated when `since` was started is
 * something it said; one that arrived after is a correction it made on a run.
 */
function taught(run: StartOutput, since?: StartOutput) {
  const trapsBefore = new Set(list(since?.know?.traps));
  const saidBefore = new Set(list(since?.know?.preferences));
  return {
    traps: list(run.know?.traps).filter((text) => !trapsBefore.has(text)),
    corrections: since ? list(run.know?.preferences).filter((text) => !saidBefore.has(text)) : [],
    warning: run.watch_out && run.watch_out !== since?.watch_out ? run.watch_out : null,
  };
}

/** Whether a routed item is new, or is named for a different reason, since an earlier run: the rows `Uses` marks. */
const rerouted = (item: { name: string; why?: string }, before: Map<string, string>) =>
  !before.has(item.name) || (Boolean(item.why) && before.get(item.name) !== item.why);

const reasons = (items: { name: string; why?: string }[]) => new Map(items.map((item) => [item.name, item.why ?? ""]));

/**
 * How many lines of `run` the same request did not get when `since` was
 * started. It counts exactly the lines `Learned` and `Uses` mark.
 */
export function learnedSince(run: StartOutput, since: StartOutput): number {
  const { traps, corrections, warning } = taught(run, since);
  const skillBefore = reasons(list(since.use?.your_skills));
  const toolBefore = reasons(list(since.use?.yours));
  const skills = list(run.use?.your_skills).filter((item) => rerouted(item, skillBefore));
  const tools = list(run.use?.yours).filter((item) => rerouted(item, toolBefore));
  return traps.length + corrections.length + (warning ? 1 : 0) + skills.length + tools.length;
}

export interface SinceProps {
  run: StartOutput;
  /** The same request started earlier on the same account. */
  since?: StartOutput;
}

/** One finished run of an account: what was asked and how it ended. */
export interface PastRun {
  request: string;
  outcome?: string;
}

/** What the account told its agent to hold to, in its own words. */
export function Said({ run, since }: SinceProps) {
  const { corrections } = taught(run, since);
  const lines = [...list(run.know?.rules), ...list(run.know?.permissions), ...list(run.know?.preferences).filter((text) => !corrections.includes(text))];
  if (lines.length === 0) return <p className="sheet-quiet">Nothing stated yet.</p>;

  return (
    <ul className="space-y-1.5">
      {lines.map((text, index) => (
        <li key={text} className="sheet-said sheet-line" style={at(index)}>
          {text}
        </li>
      ))}
    </ul>
  );
}

/**
 * What the account's finished runs taught: each trap with how often it was
 * met, what the user corrected, how the last run of this kind ended, and the
 * record they come from. With `since`, every line it did not have is marked.
 * With `history`, the record opens to list the runs themselves; it is left out
 * unless it holds exactly as many runs as the record counts. `empty` is the
 * line to print when the run carries none of this.
 */
export function Learned({ run, since, history, empty = "Nothing yet." }: SinceProps & { history?: PastRun[]; empty?: string }) {
  const { traps, corrections, warning } = taught(run, since);
  const fresh = Boolean(since);
  const record = run.record;
  const days = run.setup?.age_days;
  const count = traps.length + corrections.length + (warning ? 1 : 0);
  const past = record && list(history).length === record.runs ? list(history) : [];
  if (count === 0 && !record) return <p className="sheet-quiet">{empty}</p>;

  return (
    <ul className="space-y-2">
      {traps.map(splitTrap).map((trap, index) => (
        <li key={trap.body} className="sheet-line text-balance" style={at(index)}>
          {fresh ? <Marked fresh>{trap.body}</Marked> : trap.body}
          {trap.seen ? <span className="sheet-note ml-3 whitespace-nowrap">{trap.seen}</span> : null}
        </li>
      ))}
      {corrections.map((text, index) => (
        <li key={text} className="sheet-said sheet-line" style={at(traps.length + index)}>
          <Marked fresh>{text}</Marked>
        </li>
      ))}
      {warning ? (
        <li className="sheet-line text-balance" style={at(traps.length + corrections.length)}>
          {fresh ? <Marked fresh>{warning}</Marked> : warning}
        </li>
      ) : null}
      {record ? (
        <li className="sheet-line sheet-note pt-0.5" style={at(count)}>
          from {record.runs} finished {record.runs === 1 ? "run" : "runs"}
          {typeof days === "number" && days > 0 ? ` in ${days} ${days === 1 ? "day" : "days"}` : ""}
          {tally(record) ? `: ${tally(record)}` : ""}
        </li>
      ) : null}
      {past.length > 0 ? (
        <li className="sheet-line !mt-0" style={at(count + 1)}>
          <details>
            <summary className="w-fit cursor-pointer py-[11px] text-[13px] leading-[1.4] underline decoration-[color:var(--sheet-quiet)] decoration-1 underline-offset-4">
              Show the {countWord(past.length)} finished {past.length === 1 ? "run" : "runs"}
            </summary>
            <ol className="space-y-1 pb-1">
              {past.map((item, index) => (
                <li key={`${index}:${item.request}`} className="grid grid-cols-[3.75rem_minmax(0,1fr)] gap-x-2">
                  <span className="sheet-note pt-[5px]">{item.outcome ?? ""}</span>
                  <span className="sheet-said text-[15.5px]">{item.request}</span>
                </li>
              ))}
            </ol>
          </details>
        </li>
      ) : null}
    </ul>
  );
}

/**
 * The reason an item is named. When an earlier run gave a shorter reason, only
 * what was added since is marked; when it gave a different one, all of it is.
 */
function Why({ text, before }: { text: string; before?: string }) {
  if (before === undefined || before === text) return <>{text}</>;
  if (!before || !text.startsWith(before)) return <Marked fresh>{text}</Marked>;
  const added = text.slice(before.length).replace(/^;\s*/, "");
  return (
    <>
      {before}; <Marked fresh>{added}</Marked>
    </>
  );
}

export interface UsesProps {
  run: StartOutput;
  since?: StartOutput;
}

/**
 * The names of Tact's own skills and tools a run is pointed at. An entry that
 * arrives in another shape is skipped, not printed as "[object Object]".
 */
const ownNames = (use: NonNullable<StartOutput["use"]>): string[] =>
  [...list(use.skills).map((skill) => skill?.id), ...list(use.tact)].filter((name): name is string => typeof name === "string" && name !== "");

/** How many lines `Uses` prints for a run. None means the band can be left out. */
export function routedCount(run: StartOutput): number {
  const use = run.use ?? {};
  return list(use.your_skills).length + list(use.yours).length + (ownNames(use).length > 0 ? 1 : 0) + list(use.missing).length;
}

/** What Tact routes the task to: the user's installed skill and servers first, then its own, then what is missing. */
export function Uses({ run, since }: UsesProps) {
  const use = run.use ?? {};
  const skillBefore = reasons(list(since?.use?.your_skills));
  const toolBefore = reasons(list(since?.use?.yours));
  const own = ownNames(use);

  /** One installed item: its name, what it is, and why it is named. A line the earlier run did not have is marked whole. */
  const installed = (name: ReactNode, kind: string, item: { name: string; why?: string }, before: Map<string, string>) => {
    const added = Boolean(since) && !before.has(item.name);
    const body = (
      <>
        {name}
        <span className={added ? undefined : "sheet-quiet"}>
          , {kind}
          {item.why ? <>: {added ? item.why : <Why text={item.why} before={since ? before.get(item.name) : undefined} />}</> : null}
        </span>
      </>
    );
    return added ? <Marked fresh>{body}</Marked> : body;
  };

  const rows: { key: string; missing?: boolean; body: ReactNode }[] = [
    ...list(use.your_skills).map((item) => ({
      key: `skill:${item.name}`,
      body: installed(<code className="sheet-code">{item.name}</code>, "your skill", item, skillBefore),
    })),
    ...list(use.yours).map((item) => ({
      key: `tool:${item.name}`,
      body: installed(<span className="font-medium">{item.name}</span>, INSTALLED_AS[item.type ?? ""] ?? "yours", item, toolBefore),
    })),
    ...(own.length > 0
      ? [
          {
            key: "tact",
            body: (
              <>
                <span className="sheet-quiet">From Tact: </span>
                {own.map((name, index) => (
                  <span key={name}>
                    {index > 0 ? <span className="sheet-quiet">, </span> : null}
                    <code className="sheet-code">{name}</code>
                  </span>
                ))}
              </>
            ),
          },
        ]
      : []),
    ...list(use.missing).map((gap) => ({
      key: `missing:${gap.label}`,
      missing: true,
      body: (
        <>
          <span className="font-medium">{gap.label}</span>
          <span className="sheet-quiet">
            , not installed{gap.why ? `: ${gap.why}` : ""}.
            {gap.find?.tool ? (
              <>
                {" "}
                Find one with <code className="sheet-code">{gap.find.tool}</code>.
              </>
            ) : null}
          </span>
        </>
      ),
    })),
  ];

  return (
    <ul className="space-y-2 text-[14px] leading-[1.5]">
      {rows.map((row, index) => (
        <li key={row.key} className={row.missing ? "sheet-line sheet-missing" : "sheet-line"} style={at(index)}>
          {row.body}
        </li>
      ))}
    </ul>
  );
}

/** How many steps the hero sheet prints before it counts the rest. */
export const STEPS_SHOWN = 3;

/** The plan: each step with the check that proves it. Long plans print their opening steps and count the rest. */
export function Plan({ run }: { run: StartOutput }) {
  const all = list(run.plan?.steps);
  const steps = all.slice(0, STEPS_SHOWN);
  const rest = all.length - steps.length;
  return (
    <>
      <ol className="space-y-2.5">
        {steps.map((step, index) => (
          <li key={step.n ?? index} className="sheet-line grid grid-cols-[1.25rem_minmax(0,1fr)] text-[14px] leading-[1.5]" style={at(index)}>
            <span className="sheet-note pt-[3px]" aria-hidden="true">
              {step.n ?? index + 1}
            </span>
            <div className="min-w-0">
              <p className="sheet-step">{step.do}</p>
              {step.check ? (
                <p className="sheet-quiet mt-0.5 text-[13px] leading-[1.45]">
                  <span className="sheet-note mr-1.5">check</span>
                  {step.check}
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      {rest > 0 ? (
        <p className="sheet-line sheet-quiet mt-2.5 pl-5 text-[13px]" style={at(steps.length)}>
          and {rest} more {rest === 1 ? "step" : "steps"}, each with its check
        </p>
      ) : null}
    </>
  );
}

/** The finish line, as boxes still to be ticked. */
export function DoneWhen({ run }: { run: StartOutput }) {
  return (
    <ul className="space-y-1.5 text-[14px] leading-[1.5]">
      {list(run.done_when).map((text, index) => (
        <li key={text} className="sheet-line grid grid-cols-[1.25rem_minmax(0,1fr)]" style={at(index)}>
          <span className="sheet-box" aria-hidden="true" />
          <span>{text}</span>
        </li>
      ))}
    </ul>
  );
}
