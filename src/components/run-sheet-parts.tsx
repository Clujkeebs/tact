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
 * No hooks and no browser APIs here, so the hero's client component and the
 * server-rendered comparison can both use these.
 */

/** The fields of a `start` response the sheets read, as written by `npm run demo:runs`. */
export interface StartOutput {
  request: string;
  understood: { kind: string; size: string };
  know: { rules?: string[]; permissions?: string[]; traps?: string[]; preferences?: string[]; stack?: string[] };
  use: {
    skills: { id: string; title: string }[];
    your_skills: { name: string; why: string }[];
    yours: { name: string; type: string; why: string }[];
    tact: string[];
    missing: { label: string; why: string; find?: { tool: string; query: string } }[];
  };
  plan: { steps: { n: number; do: string; check: string }[] };
  done_when: string[];
  watch_out?: string;
  setup?: { age_days?: number };
  record?: { runs: number; done: number; partial: number; failed: number };
}

/** How an installed item is named on the sheet, by its setup type. */
const INSTALLED_AS: Record<string, string> = {
  mcp_server: "your server",
  connector: "your connector",
  plugin: "your plugin",
  skill: "your skill",
};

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
    ? new Set([...(since.know.rules ?? []), ...(since.know.permissions ?? []), ...(since.know.stack ?? []), ...(since.know.preferences ?? [])])
    : null;
  const said = [
    ...(run.know.rules ?? []),
    ...(run.know.permissions ?? []),
    ...(full ? (run.know.stack ?? []) : []),
    ...(full ? (run.know.preferences ?? []) : []),
  ];
  const traps = (run.know.traps ?? []).map(splitTrap);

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

/** The reason an item is named. When an earlier run gave a shorter reason, only what was added since is marked. */
function Why({ text, before }: { text: string; before?: string }) {
  if (before === undefined || before === text || !text.startsWith(before)) return <>{text}</>;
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

/** What Tact routes the task to: the user's installed skill and servers first, then its own, then what is missing. */
export function Uses({ run, since }: UsesProps) {
  const skillBefore = new Map(since?.use.your_skills.map((item) => [item.name, item.why]));
  const toolBefore = new Map(since?.use.yours.map((item) => [item.name, item.why]));
  const own = [...run.use.skills.map((skill) => skill.id), ...run.use.tact];

  const rows: { key: string; missing?: boolean; body: ReactNode }[] = [
    ...run.use.your_skills.map((item) => ({
      key: `skill:${item.name}`,
      body: (
        <>
          <code className="sheet-code">{item.name}</code>
          <span className="sheet-quiet">
            , your skill: <Why text={item.why} before={since ? skillBefore.get(item.name) : undefined} />
          </span>
        </>
      ),
    })),
    ...run.use.yours.map((item) => {
      const added = Boolean(since) && !toolBefore.has(item.name);
      const body = (
        <>
          <span className="font-medium">{item.name}</span>
          <span className={added ? undefined : "sheet-quiet"}>
            , {INSTALLED_AS[item.type] ?? "yours"}: {added ? item.why : <Why text={item.why} before={since ? toolBefore.get(item.name) : undefined} />}
          </span>
        </>
      );
      return { key: `tool:${item.name}`, body: added ? <Marked fresh>{body}</Marked> : body };
    }),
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
    ...run.use.missing.map((gap) => ({
      key: `missing:${gap.label}`,
      missing: true,
      body: (
        <>
          <span className="font-medium">{gap.label}</span>
          <span className="sheet-quiet">
            , not installed: {gap.why}.
            {gap.find ? (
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
  const steps = run.plan.steps.slice(0, STEPS_SHOWN);
  const rest = run.plan.steps.length - steps.length;
  return (
    <>
      <ol className="space-y-2.5">
        {steps.map((step, index) => (
          <li key={step.n} className="sheet-line grid grid-cols-[1.25rem_minmax(0,1fr)] text-[14px] leading-[1.5]" style={at(index)}>
            <span className="sheet-note pt-[3px]" aria-hidden="true">
              {step.n}
            </span>
            <div className="min-w-0">
              <p className="sheet-step">{step.do}</p>
              <p className="sheet-quiet mt-0.5 text-[13px] leading-[1.45]">
                <span className="sheet-note mr-1.5">check</span>
                {step.check}
              </p>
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
      {run.done_when.map((text, index) => (
        <li key={text} className="sheet-line grid grid-cols-[1.25rem_minmax(0,1fr)]" style={at(index)}>
          <span className="sheet-box" aria-hidden="true" />
          <span>{text}</span>
        </li>
      ))}
    </ul>
  );
}
