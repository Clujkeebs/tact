"use client";

import { useId, useState } from "react";
import { AccountRow, QUIET_BUTTON } from "./account-row";

type Result = { read: number; saved: number; duplicates: number; not_saved?: number; why?: string };

/** Paste or upload what you already wrote for other assistants; Tact keeps each line as a memory. */
export function ImportContext() {
  const fieldId = useId();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");

  async function send() {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/account/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const body = await response.json();
      if (!body.ok) setError(body.error?.message ?? "Upload failed.");
      else {
        setResult(body);
        setText("");
      }
    } catch {
      setError("Upload failed. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AccountRow
      id="import-heading"
      title="Upload your context"
      about="Bring the rules you already wrote for another assistant: a CLAUDE.md, an AGENTS.md, a rules file or a memory export. Each line becomes a rule, preference, stack choice or fact your agent gets back on every task. Code blocks and anything already saved are skipped."
    >
      <label htmlFor={fieldId} className="eyebrow block">
        Paste the text, or choose the file
      </label>
      <textarea
        id={fieldId}
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={5}
        spellCheck={false}
        placeholder={"## Rules\n- Never use em dashes\n\n## Stack\n- Next.js on Railway"}
        className="mt-1.5 w-full rounded-control border border-line/50 bg-background/60 p-3 font-mono text-[13px] leading-relaxed text-ink outline-none transition focus:border-accent"
      />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {/* The input is hidden, so the label draws the focus ring for it. */}
        <label
          className={`${QUIET_BUTTON} cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-offset-[3px] focus-within:outline-accent`}
        >
          Choose a file
          <input
            type="file"
            accept=".md,.txt,.json,.mdc"
            className="sr-only"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (file) setText(await file.text());
            }}
          />
        </label>
        <button
          type="button"
          disabled={busy || text.trim().length < 4}
          onClick={send}
          className="inline-flex min-h-10 items-center justify-center rounded-control border border-accent/70 px-4 text-[13px] font-medium text-accent transition hover:bg-accent/10 disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save to memory"}
        </button>
      </div>
      <p className={`mt-3 text-sm leading-relaxed ${error ? "text-danger" : "text-muted"}`} aria-live="polite">
        {error ||
          (result
            ? `Read ${result.read} lines: ${result.saved} saved, ${result.duplicates} already known.${result.not_saved ? ` ${result.not_saved} not saved: ${result.why}` : ""}`
            : "")}
      </p>
    </AccountRow>
  );
}
