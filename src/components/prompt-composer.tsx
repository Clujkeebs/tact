"use client";

import { useId, useState } from "react";
import { CopyButton } from "./copy-button";

export interface ComposerPrompt {
  name: string;
  title: string;
  description: string;
  tools: string[];
  arguments: { name: string; description: string; required: boolean; example: string }[];
}

export const FIELD_CLASS =
  "mt-1.5 w-full rounded-control border border-line/50 bg-background/60 px-3 py-2.5 text-sm text-ink outline-none transition focus:border-accent";

/**
 * Fill in a workflow prompt's arguments and get the brief to paste into an
 * agent. Rendering happens on the server (POST /api/v1/prompts/{name}), the
 * same code path MCP clients use, so the page can never drift from the API.
 */
export function PromptComposer({ prompt, onRendered }: { prompt: ComposerPrompt; onRendered?: (text: string) => void }) {
  const formId = useId();
  const [values, setValues] = useState<Record<string, string>>({});
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function render(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/prompts/${prompt.name}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ arguments: values }),
      });
      const payload = (await response.json()) as { text?: string; error?: { message?: string } };
      if (!response.ok || typeof payload.text !== "string") {
        setError(payload.error?.message ?? "Could not render the prompt.");
        return;
      }
      setText(payload.text);
      onRendered?.(payload.text);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <form method="post" onSubmit={render} aria-describedby={error ? `${formId}-error` : undefined} className="grid gap-3 sm:grid-cols-2">
        {prompt.arguments.map((arg) => (
          <label key={arg.name} className={`block ${arg.name === "product" || arg.name === "result" ? "sm:col-span-2" : ""}`}>
            <span className="eyebrow">
              {arg.name}
              {arg.required ? <span className="text-accent"> *</span> : null}
            </span>
            <input
              name={arg.name}
              required={arg.required}
              value={values[arg.name] ?? ""}
              onChange={(event) => setValues((current) => ({ ...current, [arg.name]: event.target.value }))}
              placeholder={arg.example || arg.description}
              title={arg.description}
              className={FIELD_CLASS}
            />
          </label>
        ))}
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="submit" disabled={loading} className="btn-primary !min-h-0 !py-2 disabled:opacity-60">
            {loading ? "Writing…" : "Write the brief"}
          </button>
          <span className="font-mono text-[10.5px] text-muted">
            Claude Code: <span className="text-ink">/mcp__tact__{prompt.name}</span>
          </span>
        </div>
      </form>
      <div aria-live="polite">
        {error ? (
          <p id={`${formId}-error`} className="mt-3 text-sm text-danger">
            {error}
          </p>
        ) : null}
        {text ? (
          <div className="mt-4 overflow-hidden rounded-card border border-line/40 bg-background/60">
            <div className="flex items-center justify-between gap-3 border-b border-line/30 px-3 py-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Brief for your agent</span>
              <CopyButton value={text} />
            </div>
            <pre tabIndex={0} className="max-h-[420px] overflow-auto whitespace-pre-wrap p-4 font-mono text-[12px] leading-relaxed text-ink/85">
              {text}
            </pre>
          </div>
        ) : null}
      </div>
    </div>
  );
}
