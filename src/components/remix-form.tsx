"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FIELD_CLASS } from "./prompt-composer";

const MOODS = ["modern, clear, confident", "warm, friendly, calm", "luxury, editorial, premium", "bold, vivid, confident", "minimal, clean, calm", "technical, precise, modern"];

/** Remix a page into a new Studio project. */
export function RemixForm() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [mood, setMood] = useState(MOODS[0]);
  const [scheme, setScheme] = useState<"light" | "dark">("light");
  const [keep, setKeep] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/projects/remix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, mood, scheme, keep_brand_color: keep }),
      });
      const payload = (await response.json()) as { project?: { id: string }; error?: { message?: string } };
      if (!response.ok || !payload.project) {
        setError(payload.error?.message ?? "Could not remix that page.");
        return;
      }
      router.push(`/studio/${payload.project.id}`);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <label className="block sm:col-span-2">
        <span className="eyebrow">Page URL</span>
        <input type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://your-site.com" className={FIELD_CLASS} spellCheck={false} />
      </label>
      <label className="block">
        <span className="eyebrow">New look</span>
        <select value={mood} onChange={(e) => setMood(e.target.value)} className={FIELD_CLASS}>
          {MOODS.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="eyebrow">Scheme</span>
        <select value={scheme} onChange={(e) => setScheme(e.target.value as "light" | "dark")} className={FIELD_CLASS}>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm text-muted sm:col-span-2">
        <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
        Keep the site&apos;s brand colour if it declares one
      </label>
      <div className="sm:col-span-2">
        <button type="submit" disabled={busy} className="btn-primary !min-h-0 !py-2.5 disabled:opacity-60">
          {busy ? "Reading the page…" : "Remix into Studio"}
        </button>
        <p className="mt-2 text-xs text-muted">Remix pages you own or have permission to use. Tact keeps the words and structure, never the code or images.</p>
        {error ? (
          <p role="alert" className="mt-2 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </form>
  );
}
