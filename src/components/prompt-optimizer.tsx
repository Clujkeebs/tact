"use client";

import { useState } from "react";
import { optimizePrompt } from "@/lib/prompts/optimize";

const examples = [
  ["Fix a bug", "Um, checkout fails when I tap twice on mobile. Keep the Stripe setup unchanged."],
  ["Launch a site", "Build a launch site for an invoicing app for freelancers. Include pricing and a changelog. No made-up testimonials."],
  ["Draft for X", "Write three X posts for tomorrow’s launch. Keep each under 240 characters. Don’t publish."],
  ["Ask a question", "Hey, what does git rebase do?"],
];

export function PromptOptimizer() {
  const [request, setRequest] = useState(examples[0][1]);
  const [mode, setMode] = useState<"auto" | "brief" | "review">("auto");
  const [copied, setCopied] = useState("");
  const result = optimizePrompt(request, mode);
  const { prompt } = result;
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
          <button type="button" key={label} aria-pressed={request === value} onClick={() => { setRequest(value); setCopied(""); }}
            className="min-h-10 rounded-full border border-line/60 px-4 text-sm text-muted hover:text-ink aria-pressed:border-accent aria-pressed:bg-accent/10 aria-pressed:text-accent">{label}</button>
        ))}
      </div>
      <div className="mt-4 grid overflow-hidden rounded-2xl border border-line/60 bg-surface md:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4 p-5 sm:p-7">
          <div className="flex items-center justify-between">
            <label htmlFor="rough-request" className="text-lg">Your request</label>
            <button onClick={() => { setRequest(""); setCopied(""); }} className="min-h-10 px-1 text-sm text-muted underline underline-offset-4">Clear</button>
          </div>
          <textarea id="rough-request" className="min-h-36 w-full flex-1 resize-y rounded-xl border border-line/50 bg-background p-4 text-lg leading-relaxed"
            spellCheck={false} maxLength={2000} value={request} placeholder="Paste or type a rough task…" onChange={e => { setRequest(e.target.value); setCopied(""); }} />
          <div className="flex justify-between gap-3 text-sm text-muted"><span>Runs in your browser. Your text stays here.</span><span>{request.length}/2000</span></div>
        </div>
        <div className="flex min-w-0 flex-col gap-4 border-t border-line/50 bg-accent/5 p-5 sm:p-7 md:border-l md:border-t-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-body text-lg text-accent">{prompt ? result.kind : "Optimized"} prompt</h2>
            <select aria-label="Prompt detail" className="min-h-10 rounded-lg border border-line/60 bg-surface px-3 text-sm" value={mode} onChange={e => { setMode(e.target.value as typeof mode); setCopied(""); }}>
              <option value="auto">Automatic</option><option value="brief">Brief</option><option value="review">Two reviews</option>
            </select>
          </div>
          <p className="flex-1 whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]">{prompt || "Your optimized prompt will appear here."}</p>
          {result.vague && <p className="text-sm text-accent">What should change, and how would you recognize an improvement?</p>}
          {!!result.constraints.length && <details className="text-sm text-muted">
            <summary className="cursor-pointer py-2 text-accent">Constraints kept ({result.constraints.length})</summary>
            <ul className="list-disc space-y-1 pl-4 [overflow-wrap:anywhere]">{result.constraints.map((s, i) => <li key={i}>{s}</li>)}</ul>
          </details>}
          <button type="button" disabled={!prompt} className="btn-primary self-start disabled:opacity-50" onClick={copy}>{prompt && copied === prompt ? "Copied" : "Copy prompt"}</button>
          {copied === "error" && <p role="status">Clipboard unavailable. Select the prompt above and copy it manually.</p>}
        </div>
      </div>
    </section>
  );
}
