import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { MAX_JOBS } from "@/lib/agent/dictation";
import type { optimizePrompt, PromptReading } from "@/lib/prompts/optimize";
import { CopyButton } from "./copy-button";

// Shared by the hero card and the /prompts optimizer, which are both client components.

/** What `optimizePrompt` returns. Only a message of twenty words or more with an ask carries a `reading`. */
export type Optimized = ReturnType<typeof optimizePrompt>;

/** How Tact read the message, or nothing for a short one. */
export function readingOf(result: Optimized): PromptReading | undefined {
  return "reading" in result ? result.reading : undefined;
}

/**
 * The sample the hero opens on: one spoken paragraph about a small shop, written for this page.
 * Read by the optimizer it is five asks, one limit, one line on how to work and one correction
 * made mid-sentence. tests/prompt-reading.test.ts holds it to exactly that.
 */
export const VOICE_NOTE =
  "Okay so, um, the shop's checkout is broken on phones, you know, it charges people twice. And the blog looks dated, not the blog, sorry, the pricing page, make the headline bigger and add a comparison table. I also need you to add a gift note box to the cart. Write a short email about the winter roast. Oh and put our opening hours in the footer. Don't change any prices. Keep going until all of it is done.";

/** Words as a visitor would count them: runs of characters between spaces. */
export function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * What a short request gains: the method and the check that follow the visitor's own words.
 * A prompt that was rebuilt from a long message does not begin with those words, so all of it
 * comes back. Nothing is ever cut at a guessed length.
 */
export function addedByTact(result: Pick<Optimized, "goal" | "prompt">): string {
  const { goal, prompt } = result;
  return (goal && prompt.startsWith(goal) ? prompt.slice(goal.length) : prompt).trim();
}

/**
 * Where each ask sits in the words as typed, as [start, end) character ranges in reading order.
 * Only a clause found letter for letter is marked. Tact rewrites some asks (it drops filler and
 * turns a complaint into "Fix: ..."), and a mark on the wrong words would be worse than none.
 */
export function askSpans(typed: string, jobs: readonly { text: string }[]): [number, number][] {
  const hay = typed.toLowerCase();
  // A few letters change length when lowered, which would shift every range after them.
  if (hay.length !== typed.length) return [];
  const spans: [number, number][] = [];
  let from = 0;
  for (const job of jobs) {
    for (const clause of job.text.replace(/^Fix: /, "").split(/[,;]\s+/)) {
      const needle = clause.trim().toLowerCase();
      // A single word turns up anywhere, so it proves nothing about where the ask was said.
      if (needle.split(/\s+/).length < 2) continue;
      const at = hay.indexOf(needle, from);
      if (at < 0) continue;
      spans.push([at, at + needle.length]);
      from = at + needle.length;
    }
  }
  return spans;
}

/**
 * A half-typed sentence is read one way, then another, so a line comes and goes with single
 * keys. The element this ref is put on grows when it has more to show and then holds that
 * height while the message is being written: the page below never moves up and down under a
 * visitor who is typing. Call `release` when they start over (a sample, an emptied box).
 */
export function useHeldHeight<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const floor = useRef(0);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.style.minHeight = "";
    floor.current = Math.max(floor.current, element.offsetHeight);
    element.style.minHeight = `${floor.current}px`;
  });

  // A turned phone, a narrower window or an opened prompt changes what the element needs.
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const forget = () => {
      floor.current = 0;
      element.style.minHeight = "";
    };
    // Only a new width wraps the lines differently. A phone also reports a resize when its
    // address bar slides away or its keyboard opens, and neither may let the height go.
    let width = window.innerWidth;
    const resized = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      forget();
    };
    window.addEventListener("resize", resized);
    element.addEventListener("toggle", forget, true);
    return () => {
      window.removeEventListener("resize", resized);
      element.removeEventListener("toggle", forget, true);
    };
  }, []);

  const release = useCallback(() => {
    floor.current = 0;
  }, []);
  return [ref, release] as const;
}

/** Bands of the sheet: the name in the margin when the page is wide enough, above the lines when it is not. */
const RULE = "border-t border-[color:var(--sheet-rule)]";
const BAND = `grid gap-x-4 gap-y-1 px-5 py-3.5 ${RULE} [@container_(min-width:26rem)]:grid-cols-[5.25rem_minmax(0,1fr)]`;
const LINE = "min-w-0 text-[14px] leading-[1.5] [overflow-wrap:anywhere]";

function Lines({ items }: { items: readonly string[] }) {
  if (items.length === 1) return <>{items[0]}</>;
  return (
    <ul role="list" className="space-y-1">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

/**
 * How Tact read a message, on the same paper as the run sheets: every ask numbered in the
 * order said, then the limits, how to work and what was corrected while speaking. All of it
 * comes from the `reading` field. The prompt text is printed, never parsed: the sheet only
 * asks it whether it carries a line, so that nothing is shown as handed over when it is not.
 * A short message has no reading, so the sheet shows what Tact adds to it instead.
 */
export function PromptPaper({
  request,
  result,
  copy,
  className = "",
}: {
  request: string;
  result: Optimized;
  /** Name of the copy button. Leave out where the page has its own. */
  copy?: string;
  className?: string;
}) {
  const { prompt } = result;
  const reading = readingOf(result);
  const wordsIn = wordCount(request);
  const title = reading
    ? [`${count(reading.jobs.length, "ask")} kept`, reading.limits.length ? count(reading.limits.length, "limit") : ""].filter(Boolean).join(", ")
    : prompt
      ? "What Tact adds"
      : "Nothing to read yet";
  const note = prompt ? `${result.kind} prompt: ${count(wordsIn, "word")} in, ${wordCount(prompt)} out` : "Read in this tab";

  const rows: [string, ReactNode][] = [];
  if (reading) {
    if (reading.limits.length) rows.push([reading.limits.length === 1 ? "Limit" : "Limits", <Lines key="limits" items={reading.limits} />]);
    if (reading.scope.length) rows.push(["Scope", <Lines key="scope" items={reading.scope} />]);
    if (reading.how.length) rows.push(["How to work", <Lines key="how" items={reading.how} />]);
    if (reading.corrected.length) rows.push(["Corrected", <Lines key="corrected" items={reading.corrected} />]);
    if (reading.words.length) rows.push(["Your terms", <Lines key="terms" items={reading.words.map(word => `"${word.phrase}" means ${word.means}`)} />]);
    // What was said around the asks goes to the agent only while the prompt stays shorter than
    // the message. The sheet asks the prompt which happened, so it never claims a line was passed on.
    const passedOn = reading.details.filter(detail => prompt.includes(detail));
    const leftOut = reading.details.filter(detail => !prompt.includes(detail));
    if (passedOn.length) rows.push(["Also said", <Lines key="details" items={passedOn} />]);
    // The brief setting leaves the check out of the prompt, so it is printed only when the prompt carries it.
    if (result.check && prompt.includes(result.check)) rows.push(["Check", result.check]);
    if (leftOut.length) rows.push(["Left out", <Lines key="left" items={leftOut} />]);
  }

  return (
    <div className={`sheet flex flex-col [container-type:inline-size] ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-5 pb-3 pt-4">
        <p className="text-[15px] font-medium leading-snug" aria-live={reading ? "polite" : undefined}>
          {title}
        </p>
        <p className="sheet-note">{note}</p>
      </div>

      {reading ? (
        <>
          <div className={BAND}>
            <p className="sheet-label">{reading.jobs.length === 1 ? "Ask" : "Asks"}</p>
            <div className="min-w-0">
              {reading.headline ? <p className="sheet-said mb-2">{reading.headline}</p> : null}
              <ol role="list" className="space-y-2">
                {reading.jobs.map((job, index) => (
                  <li key={index} className={`grid grid-cols-[1.375rem_minmax(0,1fr)] ${LINE}`}>
                    <span className="sheet-note pt-[3px]" aria-hidden="true">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p>{job.text}</p>
                      {job.also ? (
                        <p className="sheet-quiet mt-0.5 text-[13px] leading-[1.45]">
                          <span className="sheet-note mr-1.5">also</span>
                          {job.also}
                        </p>
                      ) : null}
                      {job.said ? (
                        <p className="sheet-quiet mt-0.5 text-[13px] leading-[1.45]">
                          <span className="sheet-note mr-1.5">said just before</span>
                          <q className="font-heading text-[15px] italic">{job.said}</q>
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
              {/* Asks run together in one sentence are read as one. Say so, so the count is never taken for all of them. */}
              {reading.jobs.length === 1 && reading.dropped === 0 ? (
                <p className="sheet-quiet mt-2 text-[13px] leading-[1.45]">
                  Read as one ask. If you meant several, put each in its own sentence.
                </p>
              ) : null}
              {reading.dropped > 0 ? (
                <p className="sheet-quiet mt-2 pl-[1.375rem] text-[13px]">
                  {count(reading.dropped, "more ask")} came after these, noted in the full prompt.
                </p>
              ) : null}
            </div>
          </div>
          {rows.length ? (
            <dl className={BAND}>
              {rows.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="sheet-label">{label}</dt>
                  <dd className={`${LINE} pb-1.5 [@container_(min-width:26rem)]:pb-0`}>{value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </>
      ) : (
        <div className={`px-5 py-3.5 ${RULE}`}>
          <p className={`whitespace-pre-wrap ${LINE} ${prompt ? "" : "sheet-quiet"}`}>
            {prompt ? addedByTact(result) : "Type or say what you want done. Tact reads it here as you go."}
          </p>
          {/* Where the numbered list starts and stops, so a short request with no list is not a surprise. */}
          <p className="sheet-quiet mt-3 text-[13px] leading-[1.45]">
            A longer message with several asks becomes a numbered list of up to {MAX_JOBS} jobs.
          </p>
        </div>
      )}

      {prompt ? (
        <div className={`relative mt-auto px-5 py-2 ${RULE}`}>
          <details className="group">
            <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1.5 text-[13px] font-medium [&::-webkit-details-marker]:hidden">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-90">
                <path d="m4.5 2.5 3.5 3.5-3.5 3.5" />
              </svg>
              <span className="group-open:hidden">Show full prompt</span>
              <span className="hidden group-open:inline">Hide full prompt</span>
            </summary>
            <p className="whitespace-pre-wrap pb-2.5 pt-1 text-[13px] leading-relaxed [overflow-wrap:anywhere]">{prompt}</p>
          </details>
          {/* Beside the link where both fit on one line, under it on a narrow sheet. */}
          {copy ? (
            <div className="pb-1.5 [@container_(min-width:18rem)]:absolute [@container_(min-width:18rem)]:right-5 [@container_(min-width:18rem)]:top-2 [@container_(min-width:18rem)]:pb-0">
              <CopyButton key={prompt} label={copy} value={prompt} className="!border-transparent !bg-background !text-ink" />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
