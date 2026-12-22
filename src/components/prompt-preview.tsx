"use client";

import { useState } from "react";
import { optimizePrompt } from "@/lib/prompts/optimize";
import { CopyButton } from "./copy-button";

const SAMPLES = [
  ["Bug fix", "Um, checkout fails when I tap twice on mobile. Keep the Stripe setup unchanged."],
  ["Quick question", "Should I use SQLite or Postgres for a local app?"],
  ["Launch post", "Draft a post for X about our new app. Under 200 characters. No hashtags."],
];

export function PromptPreview() {
  const [request, setRequest] = useState(SAMPLES[0][1]);
  const result = optimizePrompt(request);
  // A short request comes back as itself plus the method and the check. A long one is rebuilt, so all of it is shown.
  const added = (result.prompt.startsWith(result.goal) ? result.prompt.slice(result.goal.length) : result.prompt).trim();
  return (
    <div className="relative isolate min-w-0" role="group" aria-label="Try the prompt optimizer">
      <div aria-hidden="true" className="absolute inset-1 -z-10 rotate-[2deg] rounded-2xl border border-line/70 bg-elevated" />
      <div className="rounded-2xl border border-line/60 bg-surface p-4 shadow-2xl sm:p-6">
        <div className="flex flex-wrap gap-1.5">
          {SAMPLES.map(([name, value]) => (
            <button key={name} type="button" aria-pressed={request === value} onClick={() => setRequest(value)}
              className="min-h-10 rounded-full border border-transparent px-2.5 text-sm text-muted hover:text-ink aria-pressed:border-line aria-pressed:bg-elevated aria-pressed:text-accent sm:px-4">
              {name}
            </button>
          ))}
        </div>
        <div className="mb-4 mt-5">
          <label htmlFor="home-task" className="text-sm text-muted">Your words</label>
          <textarea value={request} id="home-task" maxLength={2000} spellCheck={false} rows={2}
            className="mt-2 block w-full resize-y rounded-lg border border-line/50 bg-background px-4 py-3 text-base leading-relaxed sm:text-lg"
            onChange={e => setRequest(e.target.value)} placeholder="Type your own request…" />
        </div>
        <div className="rounded-lg bg-ink p-5 text-accent-ink">
          <div className="flex items-center gap-2 border-b border-line/30 pb-3 text-sm font-medium">
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="m2 5 2 2 3-4M10 5h8M2 14l2 2 3-4m3 2h8" />
            </svg>
            What Tact adds
          </div>
          <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed [overflow-wrap:anywhere] sm:min-h-28">
            {added || "Try a request to see how Tact would guide your agent."}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#66482e]">{result.prompt ? result.kind + " prompt" : "Local preview"}</span>
            {result.prompt && <CopyButton key={result.prompt} label="Copy full prompt" value={result.prompt} className="!border-transparent !bg-background !text-ink" />}
          </div>
        </div>
      </div>
    </div>
  );
}
