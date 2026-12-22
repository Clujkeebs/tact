"use client";

import { useState } from "react";
import { Dictation } from "./dictation";
import { usePromptHandoff } from "./prompt-handoff";
import { AnswerReview } from "./answer-review";
import { PromptPaper, readingOf, useHeldHeight, VOICE_NOTE } from "./prompt-reading";
import { responseRules } from "@/lib/prompts/response";
import { optimizePrompt } from "@/lib/prompts/optimize";

const examples = [
  ["Fix a bug", "Um, checkout fails when I tap twice on mobile. Keep the Stripe setup unchanged."],
  ["Check a reply", 'Write exactly 3 bullet points under 8 words each. Include "Tact". No hashtags.'],
  ["Launch a site", "Build a launch site for an invoicing app for freelancers. Include pricing and a changelog. No made-up testimonials."],
  ["Draft for X", "Write three X posts for tomorrow’s launch. Keep each under 240 characters. Don’t publish."],
  ["Ask a question", "Hey, what does git rebase do?"],
  ["Voice note", VOICE_NOTE],
];

export function PromptOptimizer() {
  const [request, setRequest] = useState(examples[0][1]);
  usePromptHandoff(setRequest);
  const [mode, setMode] = useState<"auto" | "brief" | "review">("auto");
  const [voiceSession, setVoiceSession] = useState(0);
  const [review, setReview] = useState(false);
  const [copied, setCopied] = useState("");
  const result = optimizePrompt(request, mode);
  const { prompt } = result;
  // A long message with an ask is shown the way Tact read it: every ask numbered, then the limits.
  const reading = readingOf(result);
  // The result holds its tallest height while a request is being written, so the page below stays put.
  const [held, release] = useHeldHeight<HTMLDivElement>();
  const rules = responseRules(result.goal);
  const isSample = examples.some(([, value]) => value === request);
  const example = request === examples[1][1] ? "- Try Tact today\n- Ask your favorite coding agent to review your work #launch" : undefined;
  function choose(value: string) {
    release();
    setVoiceSession(n => n + 1);
    setRequest(value);
    setCopied("");
    setReview(value === examples[1][1]);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(prompt);
    } catch {
      setCopied("error");
    }
  }
  return (
    <section className="mt-8 scroll-mt-24" id="optimizer" aria-label="Prompt optimizer">
      <div className="flex flex-wrap gap-2">
        {examples.map(([label, value]) => (
          <button type="button" key={label} aria-pressed={request === value} onClick={() => choose(value)}
            className="min-h-10 rounded-full border border-line/60 px-4 text-sm text-muted hover:text-ink aria-pressed:border-accent aria-pressed:bg-accent/10 aria-pressed:text-accent">{label}</button>
        ))}
      </div>
      <div className="mt-4 grid overflow-hidden rounded-2xl border border-line/60 bg-surface md:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4 p-5 sm:p-7">
          <div className="flex items-center justify-between">
            <label htmlFor="rough-request" className="text-lg">Your request</label>
            <button onClick={() => choose("")} className="min-h-10 px-1 text-sm text-muted underline underline-offset-4">Clear</button>
          </div>
          <textarea id="rough-request" className="min-h-36 max-h-96 w-full flex-1 resize-y rounded-xl border border-line/50 bg-background p-4 text-lg leading-relaxed"
            spellCheck={false} maxLength={2000} value={request} placeholder="Paste or type a rough task…" onChange={e => { if (!e.target.value) release(); setRequest(e.target.value); setCopied(""); }} />
          <div className="flex items-center justify-between gap-3 text-xs text-muted">
            <span>Text is processed in this tab.</span><span>{request.length}/2000</span>
          </div>
          <Dictation key={voiceSession}
            remaining={isSample ? 2000 : 2000 - request.length - (request ? 1 : 0)}
            onText={text => {
              // Speech replaces a sample, so the result starts over at its own height.
              if (isSample) release();
              setRequest(value => examples.some(([, sample]) => sample === value) ? text : [value, text].filter(Boolean).join(" ").slice(0, 2000));
              setCopied("");
              setReview(false);
            }} />
        </div>
        <div className="flex min-w-0 flex-col gap-4 border-t border-line/50 bg-accent/5 p-5 sm:p-7 md:border-l md:border-t-0">
          <div className="flex gap-6 border-b border-line/50 text-sm" role="group" aria-label="Workspace view">
            <button type="button" aria-pressed={!review} onClick={() => setReview(false)} className="min-h-10 border-b-2 border-transparent pb-2 text-muted aria-pressed:border-accent aria-pressed:text-ink">Optimize</button>
            <button type="button" aria-pressed={review} onClick={() => setReview(true)} className="min-h-10 border-b-2 border-transparent pb-2 text-muted aria-pressed:border-accent aria-pressed:text-ink">Check answer{rules.length ? ` · ${rules.length}` : ""}</button>
          </div>
          <div hidden={!review}>
            {prompt ? <AnswerReview key={voiceSession} rules={rules} check={result.check} example={example} /> : <p>Enter the original request first.</p>}
          </div>
          <div ref={held} className={review ? "hidden" : "flex flex-1 flex-col gap-4"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-body text-lg text-accent">{prompt ? result.kind : "Optimized"} prompt</h2>
            <select aria-label="Prompt detail" className="min-h-10 rounded-lg border border-line/60 bg-surface px-3 text-sm" value={mode} onChange={e => { release(); setMode(e.target.value as typeof mode); setCopied(""); }}>
              <option value="auto">Automatic</option><option value="brief">Brief</option><option value="review">Two reviews</option>
            </select>
          </div>
          {reading
            ? <PromptPaper request={request} result={result} className="flex-1" />
            : <p className={`flex-1 whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere] ${prompt ? "" : "min-h-[14.75rem] md:min-h-[10.5rem]"}`}>{prompt || "Your optimized prompt will appear here."}</p>}
          {result.vague && <p className="text-sm text-accent">What should change, and how would you recognize an improvement?</p>}
          {!reading && !!result.constraints.length && <details className="text-sm text-muted">
            <summary className="min-h-10 cursor-pointer py-2.5 text-accent">Constraints kept ({result.constraints.length})</summary>
            <ul className="list-disc space-y-1 pl-4 [overflow-wrap:anywhere]">{result.constraints.map((s, i) => <li key={i}>{s}</li>)}</ul>
          </details>}
          <button type="button" disabled={!prompt} className="btn-primary self-start disabled:opacity-50" onClick={copy}>{prompt && copied === prompt ? "Copied" : "Copy prompt"}</button>
          {copied === "error" && <p role="status">Clipboard unavailable. Select the prompt above and copy it manually.</p>}
          </div>
        </div>
      </div>
    </section>
  );
}
