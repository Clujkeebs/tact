"use client";

import { useId, useState } from "react";
import { CopyButton } from "./copy-button";
import { FIELD_CLASS } from "./prompt-composer";

interface RepromptView {
  status: string;
  summary: string;
  prompt: string;
  focus: { finding_id: string; title: string; severity: string }[];
}

const STATUS_STYLE: Record<string, string> = {
  done: "border-success/50 text-success",
  retry: "border-accent/50 text-accent",
  revert: "border-warning/50 text-warning",
  fix_input: "border-warning/50 text-warning",
  escalate: "border-danger/50 text-danger",
};

/** Paste an audit_page or verify_fix result and see the next instruction. */
export function RepromptPlayground({ sample }: { sample: string }) {
  const id = useId();
  const [result, setResult] = useState("");
  const [attempt, setAttempt] = useState("1");
  const [view, setView] = useState<RepromptView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(result);
    } catch {
      setError("That is not valid JSON. Paste the whole response from audit_page or verify_fix.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/v1/reprompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ result: parsed, attempt: Number(attempt) }),
      });
      const payload = (await response.json()) as { reprompt?: RepromptView; error?: { message?: string } };
      if (!response.ok || !payload.reprompt) {
        setError(payload.error?.message ?? "Could not build the reprompt.");
        return;
      }
      setView(payload.reprompt);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <form onSubmit={submit} className="space-y-3">
        <label className="block" htmlFor={`${id}-result`}>
          <span className="eyebrow">audit_page or verify_fix result (JSON)</span>
        </label>
        <textarea
          id={`${id}-result`}
          required
          rows={8}
          spellCheck={false}
          value={result}
          onChange={(event) => setResult(event.target.value)}
          placeholder='{"ok":true,"tool":"audit_page","data":{"grade":"D","findings":[…]}}'
          className={`${FIELD_CLASS} font-mono text-[12px]`}
        />
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="eyebrow">Attempt</span>
            <select value={attempt} onChange={(event) => setAttempt(event.target.value)} className={`${FIELD_CLASS} !w-24`}>
              {["1", "2", "3"].map((value) => (
                <option key={value} value={value}>
                  {value} of 3
                </option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={loading} className="btn-primary !min-h-0 !py-2.5 disabled:opacity-60">
            {loading ? "Thinking…" : "Get the next instruction"}
          </button>
          <button type="button" onClick={() => setResult(sample)} className="btn-ghost !min-h-0 !py-2.5">
            Use a sample audit
          </button>
        </div>
      </form>
      <div aria-live="polite">
        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        {view ? (
          <div className="mt-5 space-y-3">
            <p className="flex flex-wrap items-center gap-3 text-sm">
              <span
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wide ${STATUS_STYLE[view.status] ?? "border-line/60 text-ink"}`}
              >
                {view.status.replace("_", " ")}
              </span>
              <span className="text-ink/90">{view.summary}</span>
            </p>
            <div className="overflow-hidden rounded-card border border-line/40 bg-background/60">
              <div className="flex items-center justify-between gap-3 border-b border-line/30 px-3 py-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Next prompt</span>
                <CopyButton value={view.prompt} />
              </div>
              <pre tabIndex={0} className="max-h-[420px] overflow-auto whitespace-pre-wrap p-4 font-mono text-[12px] leading-relaxed text-ink/85">
                {view.prompt}
              </pre>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
