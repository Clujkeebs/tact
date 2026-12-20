"use client";

import { useId, useState } from "react";
import { chatgptLink, claudeCodeCommand, claudeLink, GO_MAX, goPrompt } from "@/lib/go";
import { optimizePrompt } from "@/lib/prompts/optimize";
import { Dictation } from "./dictation";
import { CopyButton } from "./copy-button";

const EXAMPLES = [
  "Get my first 100 paying customers for my app",
  "Compare SQLite and Postgres for a small offline app",
  "Do the marketing for my launch on X, LinkedIn and Reddit",
];

export function GoComposer({ examples = EXAMPLES, label }: { examples?: readonly string[]; label?: string } = {}) {
  const id = useId();
  const [goal, setGoal] = useState("");
  const preview = optimizePrompt(goal);
  const ready = goal.trim().length >= 3;
  const prompt = goPrompt(goal);

  return (
    <div className="card p-5 sm:p-6">
      <label htmlFor={id} className="font-heading text-xl tracking-tight">
        {label ?? "What do you want done?"}
      </label>
      <p className="mt-1 text-sm text-muted">Type or dictate a task, then check the handoff before opening your agent.</p>
      <textarea
        id={id}
        rows={4}
        maxLength={GO_MAX}
        value={goal}
        onChange={(event) => setGoal(event.target.value)}
        placeholder={examples[0]}
        className="mt-4 w-full resize-y rounded-md border border-line bg-background px-3 py-3 text-base leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-accent"
      />
      <div className="mt-3">
        <Dictation remaining={GO_MAX - goal.length - (goal ? 1 : 0)}
          onText={text => setGoal(value => [value, text].filter(Boolean).join(" ").slice(0, GO_MAX))} />
      </div>
      {ready && (
        <details className="mt-5 text-sm text-muted">
          <summary className="cursor-pointer py-2 text-accent">Preview what goes to your agent</summary>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{prompt}</p>
          <p className="mb-2 mt-4 text-ink">Use the optimized version without a connector</p>
          <p className="mb-3 whitespace-pre-wrap [overflow-wrap:anywhere]">{preview.prompt}</p>
          <CopyButton key={preview.prompt} label="Copy optimized prompt" value={preview.prompt} />
        </details>
      )}

      <div className="mt-6 border-t border-line/40 pt-5">
        <p className="text-sm font-medium">Run it where you already work</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <a
            href={ready ? claudeLink(prompt) : undefined}
            aria-disabled={!ready}
            target="_blank"
            rel="noopener noreferrer"
            className={`btn-primary ${ready ? "" : "pointer-events-none opacity-50"}`}
          >
            Run in Claude
          </a>
          <a
            href={ready ? chatgptLink(prompt) : undefined}
            aria-disabled={!ready}
            target="_blank"
            rel="noopener noreferrer"
            className={`btn-ghost ${ready ? "" : "pointer-events-none opacity-50"}`}
          >
            Run in ChatGPT
          </a>
          <CopyButton value={ready ? claudeCodeCommand(prompt) : ""} label="Copy for Claude Code" className="btn-ghost" />
        </div>
        <p className="mt-3 text-xs text-muted">
          Connect Tact in your chosen app first. Opening a chat puts the request in its URL and may save it in browser history. Leave out sensitive information.
        </p>
      </div>

      <div className="mt-6">
        <p className="text-sm text-muted">Try one:</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {examples.map((example) => (
            <li key={example}>
              <button type="button" onClick={() => setGoal(example)} className="rounded-full border border-line px-3 py-1.5 text-sm text-muted transition hover:text-ink">
                {example}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
