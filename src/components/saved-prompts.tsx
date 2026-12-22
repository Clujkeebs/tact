"use client";

import { useId, useRef, useState } from "react";
import { formatDate } from "@/lib/format";
import { DANGER_BUTTON, QUIET_BUTTON } from "./account-row";
import { CopyButton } from "./copy-button";
import { FIELD_CLASS, type ComposerPrompt } from "./prompt-composer";

export interface SavedPromptView {
  id: string;
  name: string;
  title: string;
  body: string;
  base: string | null;
  updated_at: string;
  mcp_name: string;
}

const EMPTY = { name: "", title: "", body: "", base: "" };

/**
 * The account's own prompts. Saved here, they reach the account's agent as
 * MCP prompts named `my_<name>`; editing one by name replaces it.
 */
export function SavedPrompts({
  initial,
  library,
  limit,
}: {
  initial: SavedPromptView[];
  library: ComposerPrompt[];
  limit: number;
}) {
  const baseId = useId();
  const [prompts, setPrompts] = useState(initial);
  const [form, setForm] = useState(EMPTY);
  const [formOpen, setFormOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Deleting a prompt cannot be undone, so it asks for the prompt's name.
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const formDetails = useRef<HTMLDetailsElement>(null);
  const replaces = prompts.find((prompt) => prompt.name === form.name.trim());

  async function startFrom(name: string) {
    setForm((current) => ({ ...current, base: name }));
    const prompt = library.find((item) => item.name === name);
    if (!prompt) return;
    // Prefill with the library brief rendered from its examples; the user edits it.
    const args = Object.fromEntries(prompt.arguments.filter((arg) => arg.example).map((arg) => [arg.name, arg.example]));
    try {
      const response = await fetch(`/api/v1/prompts/${name}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ arguments: args }),
      });
      const payload = (await response.json()) as { text?: string };
      if (payload.text) {
        setForm((current) => ({
          ...current,
          base: name,
          body: payload.text ?? current.body,
          title: current.title || prompt.title,
          name: current.name || name.replace(/_/g, "-"),
        }));
      }
    } catch {
      // Prefill is a convenience; the user can still write the body.
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/prompts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, base: form.base || null }),
      });
      const payload = (await response.json()) as {
        prompt?: SavedPromptView;
        error?: { message?: string; issues?: { path?: (string | number)[]; message?: string }[] };
      };
      if (!response.ok || !payload.prompt) {
        const issue = payload.error?.issues?.[0];
        setError(issue ? `${issue.path?.join(".") ?? "field"}: ${issue.message}` : (payload.error?.message ?? "Could not save."));
        return;
      }
      const saved = payload.prompt;
      setPrompts((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
      setNotice(`Saved. Your agent can run it as ${saved.mcp_name}.`);
      setForm(EMPTY);
      // The form closes on the saved prompt, now first in the list; focus stays on its summary.
      setFormOpen(false);
      formDetails.current?.querySelector("summary")?.focus({ preventScroll: true });
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/prompts/${id}`, { method: "DELETE" });
      if (!response.ok) {
        const payload = (await response.json()) as { error?: { message?: string } };
        setError(payload.error?.message ?? "Could not delete.");
        return;
      }
      setPrompts((current) => current.filter((item) => item.id !== id));
      setConfirmDelete(null);
      setTyped("");
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function edit(prompt: SavedPromptView) {
    setForm({ name: prompt.name, title: prompt.title, body: prompt.body, base: prompt.base ?? "" });
    setNotice(null);
    setFormOpen(true);
    requestAnimationFrame(() => {
      formDetails.current?.scrollIntoView({ block: "nearest" });
      formDetails.current?.querySelector("textarea")?.focus({ preventScroll: true });
    });
  }

  function keep(index: number) {
    setConfirmDelete(null);
    setTyped("");
    requestAnimationFrame(() => document.getElementById(`${baseId}-delete-${index}`)?.focus());
  }

  return (
    <section id="prompts" className="card scroll-mt-24 p-5 sm:p-6" aria-labelledby="prompts-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="prompts-heading" className="font-heading text-xl tracking-tight">
          Your prompts
        </h2>
        <p className="meta">
          {prompts.length} of {limit} saved
        </p>
      </div>
      <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">
        Save a brief you reuse. Every client you connect lists it as{" "}
        <code className="font-mono text-[12.5px] text-ink">my_&lt;name&gt;</code>, next to Tact&apos;s own prompts, and{" "}
        <code className="font-mono text-[12.5px] text-ink">GET /api/v1/prompts</code> returns it with your key.
      </p>

      {prompts.length > 0 ? (
        <ul className="mt-4 divide-y divide-line/30 border-y border-line/30">
          {prompts.map((prompt, index) => (
            <li key={prompt.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink [overflow-wrap:anywhere]">{prompt.title}</p>
                  <p className="meta mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                    <code className="font-mono text-ink/85 [overflow-wrap:anywhere]">{prompt.mcp_name}</code>
                    <span>Updated {formatDate(prompt.updated_at)}</span>
                    {prompt.base ? <span>From {prompt.base}</span> : null}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <CopyButton value={prompt.body} />
                  <button
                    type="button"
                    onClick={() => edit(prompt)}
                    aria-label={`Edit ${prompt.title}`}
                    className={QUIET_BUTTON}
                  >
                    Edit
                  </button>
                  {confirmDelete === prompt.id ? null : (
                    <button
                      id={`${baseId}-delete-${index}`}
                      type="button"
                      onClick={() => {
                        setTyped("");
                        setError(null);
                        setConfirmDelete(prompt.id);
                      }}
                      aria-label={`Delete ${prompt.title}`}
                      className={QUIET_BUTTON}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
              {confirmDelete === prompt.id ? (
                <div
                  className="mt-3 max-w-xl rounded-control border border-danger/30 bg-danger/5 p-3"
                  onKeyDown={(event) => {
                    if (event.key === "Escape" && !busy) keep(index);
                  }}
                >
                  <label htmlFor={`${baseId}-confirm`} className="block text-sm leading-relaxed text-ink">
                    Type <span className="font-mono text-[13px] [overflow-wrap:anywhere]">{prompt.name}</span> to delete
                    this prompt. It cannot be brought back.
                  </label>
                  <input
                    id={`${baseId}-confirm`}
                    autoFocus
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={typed}
                    onChange={(event) => setTyped(event.target.value)}
                    className="mt-2 min-h-10 w-full rounded-control border border-line/60 bg-background/60 px-3 py-2 font-mono text-sm text-ink outline-none transition focus:border-danger"
                  />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy || typed.trim() !== prompt.name}
                      onClick={() => remove(prompt.id)}
                      className={DANGER_BUTTON}
                    >
                      {busy ? "Deleting…" : "Delete prompt"}
                    </button>
                    <button type="button" onClick={() => keep(index)} disabled={busy} className={QUIET_BUTTON}>
                      Keep prompt
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 max-w-prose text-sm leading-relaxed text-muted">
          Nothing saved yet. Start from one of the {library.length} library prompts below and change it, or write your
          own.
        </p>
      )}

      <details
        ref={formDetails}
        open={formOpen}
        onToggle={(event) => setFormOpen(event.currentTarget.open)}
        className="mt-4 rounded-card border border-line/40"
      >
        <summary className="cursor-pointer px-4 py-2.5 text-sm text-ink">Write a prompt</summary>
        <form method="post" onSubmit={save} className="grid gap-3 px-4 pb-4 pt-1 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="eyebrow">Start from</span>
            <select value={form.base} onChange={(event) => startFrom(event.target.value)} className={FIELD_CLASS}>
              <option value="">A blank prompt</option>
              {library.map((prompt) => (
                <option key={prompt.name} value={prompt.name}>
                  {prompt.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="eyebrow">Name</span>
            <input
              required
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="pricing-fix"
              pattern="[a-zA-Z0-9][a-zA-Z0-9_\-]{1,47}"
              spellCheck={false}
              autoCapitalize="none"
              aria-describedby={`${baseId}-name-help`}
              className={FIELD_CLASS}
            />
            <span id={`${baseId}-name-help`} className="meta mt-1.5 block">
              {replaces
                ? `A prompt named ${replaces.name} exists. Saving replaces it.`
                : "Letters, numbers, dashes and underscores. Your agent sees it with my_ in front."}
            </span>
          </label>
          <label className="block">
            <span className="eyebrow">Title</span>
            <input
              required
              minLength={2}
              maxLength={80}
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="Fix the pricing page"
              className={FIELD_CLASS}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="eyebrow">Prompt</span>
            <textarea
              required
              minLength={20}
              maxLength={8000}
              rows={6}
              value={form.body}
              onChange={(event) => setForm({ ...form, body: event.target.value })}
              placeholder="Audit /pricing with goal purchase, then fix the top finding first…"
              className={`${FIELD_CLASS} font-mono text-[13px] leading-relaxed`}
            />
          </label>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button type="submit" disabled={busy} className="btn-primary !min-h-10 !py-2 disabled:opacity-60">
              {busy ? "Saving…" : "Save prompt"}
            </button>
            {form.name || form.body ? (
              <button type="button" onClick={() => setForm(EMPTY)} className={QUIET_BUTTON}>
                Clear
              </button>
            ) : null}
          </div>
        </form>
      </details>
      {/* Under the form: a save error is read where the Save button is, and the saved notice where the form closed. */}
      <div aria-live="polite">
        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        {notice ? <p className="mt-3 text-sm text-success">{notice}</p> : null}
      </div>
    </section>
  );
}
