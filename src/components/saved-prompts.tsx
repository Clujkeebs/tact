"use client";

import { useState } from "react";
import { formatDate } from "@/lib/format";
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
  const [prompts, setPrompts] = useState(initial);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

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
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="prompts" className="card scroll-mt-24 p-5" aria-labelledby="prompts-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="prompts-heading" className="font-heading text-lg tracking-tight">
          Your prompts
        </h2>
        <span className="meta">
          {prompts.length} of {limit}, served to your agent as <code className="font-mono text-[11px]">my_&lt;name&gt;</code>
        </span>
      </div>
      <p className="mt-1 text-sm text-muted">
        Save briefs you reuse. Your MCP client lists them next to Tact&apos;s workflow prompts, and{" "}
        <code className="font-mono text-[12px] text-ink">GET /api/v1/prompts</code> returns them with your key.
      </p>

      {prompts.length > 0 ? (
        <ul className="mt-4 divide-y divide-line/30 rounded-card border border-line/40">
          {prompts.map((prompt) => (
            <li key={prompt.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm text-ink">{prompt.title}</p>
                <p className="font-mono text-[10.5px] text-muted">
                  {prompt.mcp_name} · updated {formatDate(prompt.updated_at)}
                  {prompt.base ? ` · from ${prompt.base}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <CopyButton value={prompt.body} />
                <button
                  type="button"
                  onClick={() => setForm({ name: prompt.name, title: prompt.title, body: prompt.body, base: prompt.base ?? "" })}
                  className="rounded-full border border-line/50 px-3 py-1 text-xs text-muted hover:text-ink"
                >
                  Edit
                </button>
                {confirmDelete === prompt.id ? (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => remove(prompt.id)}
                      className="rounded-full bg-danger px-3 py-1 text-xs font-medium text-background disabled:opacity-60"
                    >
                      Delete
                    </button>
                    <button type="button" onClick={() => setConfirmDelete(null)} className="text-xs text-muted">
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(prompt.id)}
                    aria-label={`Delete ${prompt.title}`}
                    className="rounded-full border border-line/50 px-3 py-1 text-xs text-muted hover:text-danger"
                  >
                    Delete
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      <form method="post" onSubmit={save} className="mt-5 grid gap-3 sm:grid-cols-2">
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
            className={FIELD_CLASS}
          />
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
            rows={8}
            value={form.body}
            onChange={(event) => setForm({ ...form, body: event.target.value })}
            placeholder="Audit /pricing with goal purchase, then fix the top finding first…"
            className={`${FIELD_CLASS} font-mono text-[12px]`}
          />
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="submit" disabled={busy} className="btn-primary !min-h-10 !py-2 disabled:opacity-60">
            {busy ? "Saving…" : "Save prompt"}
          </button>
          {form.name || form.body ? (
            <button type="button" onClick={() => setForm(EMPTY)} className="text-xs text-muted hover:text-ink">
              Clear
            </button>
          ) : null}
        </div>
      </form>
      <div aria-live="polite">
        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        {notice ? <p className="mt-3 text-sm text-success">{notice}</p> : null}
      </div>
    </section>
  );
}
