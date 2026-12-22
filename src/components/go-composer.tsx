"use client";

import { useId, useState } from "react";
import { chatgptLink, claudeCodeCommand, claudeLink, GO_EXAMPLES, GO_MAX, goPrompt, standalonePrompt } from "@/lib/go";
import { Dictation } from "./dictation";
import { CopyButton } from "./copy-button";

export function GoComposer({ examples = GO_EXAMPLES, label }: { examples?: readonly string[]; label?: string } = {}) {
  const id = useId();
  const [goal, setGoal] = useState("");
  // The version for an agent without Tact: a goal about customers or marketing gets a plan for that, not a coding recipe.
  const standalone = standalonePrompt(goal);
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
          <summary className="min-h-10 cursor-pointer py-2.5 text-accent">Preview what goes to your agent</summary>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{prompt}</p>
          <p className="mb-2 mt-4 text-ink">Use the optimized version without a connector</p>
          <p className="mb-3 whitespace-pre-wrap [overflow-wrap:anywhere]">{standalone}</p>
          <CopyButton key={standalone} label="Copy optimized prompt" value={standalone} />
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
          {/* With no task there is nothing to copy, and copying nothing would empty the visitor's clipboard. */}
          {ready ? (
            <CopyButton value={claudeCodeCommand(prompt)} label="Copy for Claude Code" className="btn-ghost" />
          ) : (
            <button type="button" disabled className="btn-ghost opacity-50">
              Copy for Claude Code
            </button>
          )}
        </div>
        {ready ? null : <p className="mt-3 text-sm text-muted">Type a task first, or pick one below.</p>}
        <p className="mt-3 text-xs text-muted">
          Connect Tact in your chosen app first. Opening a chat puts the request in its URL and may save it in browser history. Leave out sensitive information.
        </p>
      </div>

      <div className="mt-6">
        <p className="text-sm text-muted">Try one:</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {examples.map((example) => (
            <li key={example}>
              <button type="button" onClick={() => setGoal(example)} className="min-h-10 rounded-full border border-line px-4 py-2 text-left text-sm text-muted transition hover:text-ink">
                {example}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
