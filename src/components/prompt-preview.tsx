"use client";

import { Fragment, type ReactNode, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { optimizePrompt } from "@/lib/prompts/optimize";
import { Dictation } from "./dictation";
import { askSpans, PromptPaper, readingOf, useHeldHeight, VOICE_NOTE } from "./prompt-reading";

const SAMPLES = [
  ["Voice note", VOICE_NOTE],
  ["Bug fix", "Um, checkout fails when I tap twice on mobile. Keep the Stripe setup unchanged."],
  ["Quick question", "Should I use SQLite or Postgres for a local app?"],
  ["Launch post", "Draft a post for X about our new app. Under 200 characters. No hashtags."],
];
const LIMIT = 2000;
const isSample = (value: string) => SAMPLES.some(([, sample]) => sample === value);

/**
 * The words are set once and drawn twice: a silent copy sizes the box and carries the marks,
 * the text box on top of it is what the visitor edits. Both must wrap alike, so they share
 * every measure. iOS pads a text box by 3px a side that no style removes: there the copy is
 * padded to match and the marks are left off, because they could not be checked on a phone.
 * The box grows with the words up to seventeen lines on a phone and ten on a wider screen,
 * which shows the opening sample whole down to a 320px screen, and scrolls after that.
 */
const WORDS =
  "col-start-1 row-start-1 min-h-[5.25rem] max-h-[27.5rem] whitespace-pre-wrap break-words px-4 py-3 font-heading text-[17px] italic leading-[1.42] [scrollbar-gutter:stable] sm:max-h-[16.75rem]";

const noSubscribe = () => () => {};

/** A page reached by a link inside the site keeps the microphone rule of the page it came from. */
function microphoneAllowed(): boolean {
  const policy = (document as Document & { featurePolicy?: { allowsFeature(feature: string): boolean } }).featurePolicy;
  try {
    return policy ? policy.allowsFeature("microphone") : true;
  } catch {
    return true;
  }
}

export function PromptPreview() {
  const [request, setRequest] = useState(VOICE_NOTE);
  const [voiceSession, setVoiceSession] = useState(0);
  const speech = useSyncExternalStore(noSubscribe, microphoneAllowed, () => true);
  const copyOfWords = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  // The sheet holds its tallest height while a message is being written.
  const [paper, release] = useHeldHeight<HTMLDivElement>();
  const result = optimizePrompt(request);
  const spans = askSpans(request, readingOf(result)?.jobs ?? []);

  // The marks stay under their words when a long message scrolls inside the box.
  useLayoutEffect(() => {
    if (copyOfWords.current && box.current) copyOfWords.current.scrollTop = box.current.scrollTop;
  });

  function write(value: string) {
    if (!value) release();
    setRequest(value);
  }

  const marked: ReactNode[] = [];
  let at = 0;
  for (const [start, end] of spans) {
    marked.push(
      <Fragment key={start}>
        {request.slice(at, start)}
        <mark className="rounded-[2px] bg-accent/25 text-transparent supports-[-webkit-touch-callout:none]:bg-transparent">{request.slice(start, end)}</mark>
      </Fragment>,
    );
    at = end;
  }

  return (
    <div className="relative isolate min-w-0" role="group" aria-label="Try the prompt optimizer">
      <div aria-hidden="true" className="absolute inset-1 -z-10 rotate-[1deg] rounded-2xl border border-line/70 bg-elevated" />
      <div className="rounded-2xl border border-line/60 bg-surface p-4 shadow-2xl sm:p-6">
        <div className="flex flex-wrap gap-1.5">
          {SAMPLES.map(([name, value]) => (
            <button key={name} type="button" aria-pressed={request === value}
              onClick={() => { release(); setRequest(value); setVoiceSession(n => n + 1); }}
              className="min-h-10 rounded-full border border-transparent px-2.5 text-sm text-muted hover:text-ink aria-pressed:border-line aria-pressed:bg-elevated aria-pressed:text-accent sm:px-4">
              {name}
            </button>
          ))}
        </div>

        <div className="mt-4 flex items-baseline justify-between gap-3">
          <label htmlFor="home-task" className="whitespace-nowrap text-sm text-muted">Your words</label>
          <p className={`text-right text-xs leading-tight text-muted ${spans.length ? "" : "invisible"} supports-[-webkit-touch-callout:none]:hidden`}>
            <span aria-hidden="true" className="mr-1.5 inline-block h-2.5 w-5 rounded-[2px] bg-accent/25 align-[-1px]" />
            Marked words became an ask
          </p>
        </div>
        <div className="mt-2 grid rounded-lg border border-line/50 bg-background focus-within:border-accent/70">
          <div ref={copyOfWords} aria-hidden="true" className={`${WORDS} overflow-hidden text-transparent forced-colors:invisible supports-[-webkit-touch-callout:none]:px-[19px]`}>
            {marked}
            {request.slice(at)}
            {"\u200b"}
          </div>
          <textarea ref={box} value={request} id="home-task" maxLength={LIMIT} spellCheck={false} rows={1}
            className={`${WORDS} h-full w-full resize-none overflow-y-auto rounded-lg bg-transparent text-ink placeholder:text-muted/70`}
            onChange={event => write(event.target.value)}
            onScroll={event => { if (copyOfWords.current) copyOfWords.current.scrollTop = event.currentTarget.scrollTop; }}
            placeholder="Say it the way you would say it out loud…" />
        </div>

        <div className="mt-3 min-h-[4.25rem] sm:min-h-11">
          {speech ? (
            <Dictation key={voiceSession}
              remaining={isSample(request) ? LIMIT : LIMIT - request.length - (request ? 1 : 0)}
              onText={text => {
                // Speech replaces a sample and adds to the visitor's own words.
                if (isSample(request)) release();
                setRequest(value => (isSample(value) ? text : [value, text].filter(Boolean).join(" ").slice(0, LIMIT)));
              }} />
          ) : (
            <p className="text-xs leading-relaxed text-muted">For voice input, use your keyboard’s dictation button.</p>
          )}
        </div>

        {/* Tall enough for the longest short sample, so a first sentence does not move the page below. */}
        <div ref={paper} className="mt-1 flex flex-col">
          <PromptPaper request={request} result={result} copy="Copy full prompt" className="min-h-[25.25rem] flex-1 sm:min-h-[18.25rem]" />
        </div>
      </div>
    </div>
  );
}
