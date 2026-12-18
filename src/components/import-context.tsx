"use client";

import { useState } from "react";

type Result = { read: number; saved: number; duplicates: number; not_saved?: number; why?: string };

/** Paste or upload what you already wrote for other assistants; Tact keeps each line as a memory. */
export function ImportContext() {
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
    <section className="card p-5" aria-labelledby="import-heading">
      <h2 id="import-heading" className="font-heading text-lg tracking-tight">
        Upload your context
      </h2>
      <p className="mt-1 max-w-[62ch] text-sm text-muted">
        Paste a CLAUDE.md, AGENTS.md, rules file or a memory export from another assistant, or pick the file. Each line
        becomes a rule, preference, stack choice or fact your agent gets back on every task. Code blocks and anything
        already saved are skipped.
      </p>
      <label className="mt-4 block text-sm">
        <span className="sr-only">Context to upload</span>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={6}
          placeholder={"## Rules\n- Never use em dashes\n\n## Stack\n- Next.js on Railway"}
          className="w-full rounded-control border border-line/50 bg-background/60 p-3 font-mono text-xs text-ink"
        />
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label className="cursor-pointer rounded-control border border-line/60 px-4 py-2 text-sm text-ink hover:border-accent">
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
          className="rounded-control border border-accent px-4 py-2 text-sm text-accent transition hover:bg-accent hover:text-accent-ink disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save to memory"}
        </button>
      </div>
      <p className="mt-3 text-xs text-muted" aria-live="polite">
        {error ||
          (result
            ? `Read ${result.read} lines: ${result.saved} saved, ${result.duplicates} already known.${result.not_saved ? ` ${result.not_saved} not saved: ${result.why}` : ""}`
            : "")}
      </p>
    </section>
  );
}
