"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MAX_OFFERS, parseOffers } from "@/lib/projects/brief-copy";
import { FIELD_CLASS } from "./prompt-composer";

const MOODS = ["modern, clear, confident", "warm, friendly, calm", "luxury, editorial, premium", "bold, vivid, confident", "minimal, clean, calm", "technical, precise, modern"];
const MATCH = "Match the reference site";

type Source = "page" | "brief";

/** Remix a page, or a short brief of the business, into a new Studio project. */
export function RemixForm() {
  const router = useRouter();
  const [source, setSource] = useState<Source>("page");
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [cta, setCta] = useState("");
  const [offers, setOffers] = useState("");
  const [reference, setReference] = useState("");
  const [mood, setMood] = useState(MOODS[0]);
  const [scheme, setScheme] = useState<"auto" | "light" | "dark">("auto");
  const [keep, setKeep] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasReference = reference.trim().length > 0;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const listed = parseOffers(offers);
    if (source === "brief" && listed.length > MAX_OFFERS) {
      setError(`List up to ${MAX_OFFERS} offers here. You have ${listed.length}.`);
      return;
    }
    setBusy(true);
    setError(null);
    const ref = reference.trim();
    const body: Record<string, unknown> = { keep_brand_color: keep };
    if (source === "page") body.url = url.trim();
    else body.business = { name: name.trim(), description: description.trim(), ...(cta.trim() ? { cta: cta.trim() } : {}), ...(listed.length ? { features: listed } : {}) };
    if (ref) body.reference_url = /^https?:\/\//i.test(ref) ? ref : `https://${ref}`;
    if (!(ref && mood === MATCH)) body.mood = mood === MATCH ? MOODS[0] : mood;
    if (scheme !== "auto") body.scheme = scheme;
    try {
      const response = await fetch("/api/projects/remix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as { project?: { id: string }; error?: { message?: string } };
      if (!response.ok || !payload.project) {
        setError(payload.error?.message ?? "Could not build that page.");
        return;
      }
      router.push(`/studio/${payload.project.id}`);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const tab = (id: Source, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={source === id}
      onClick={() => setSource(id)}
      className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${source === id ? "bg-ink text-background" : "text-muted hover:text-ink"}`}
    >
      {label}
    </button>
  );

  return (
    <form method="post" onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <div role="tablist" aria-label="Where the words come from" className="flex w-fit gap-1 rounded-full border border-line p-1 sm:col-span-2">
        {tab("page", "I have a page")}
        {tab("brief", "No site yet")}
      </div>

      {source === "page" ? (
        <label className="block sm:col-span-2">
          <span className="eyebrow">Your page</span>
          <input type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://your-site.com" className={FIELD_CLASS} spellCheck={false} />
        </label>
      ) : (
        <>
          <label className="block">
            <span className="eyebrow">Business name</span>
            <input required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="Cluj Keebs" className={FIELD_CLASS} />
          </label>
          <label className="block">
            <span className="eyebrow">Main button</span>
            <input maxLength={40} value={cta} onChange={(e) => setCta(e.target.value)} placeholder="Shop keyboards" className={FIELD_CLASS} />
          </label>
          <label className="block sm:col-span-2">
            <span className="eyebrow">What it is and who it is for</span>
            <textarea required maxLength={300} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Hand-built mechanical keyboards. Tuned and lubed before they ship." className={FIELD_CLASS} />
          </label>
          <label className="block sm:col-span-2">
            <span className="eyebrow">What you offer, one per line</span>
            <textarea
              rows={4}
              maxLength={2000}
              value={offers}
              onChange={(e) => setOffers(e.target.value)}
              placeholder={"Full build: tuned, lubed and tested. $240\nSwitch tuning: any board, five days. $60\nRepairs: free quote"}
              className={FIELD_CLASS}
            />
            <span className="mt-1 block text-xs text-muted">Optional, and what fills the page. Add a price at the end of a line and three or more become a price list.</span>
          </label>
        </>
      )}

      <label className="block sm:col-span-2">
        <span className="eyebrow">Borrow the look of a site you like</span>
        <input
          value={reference}
          onChange={(e) => {
            setReference(e.target.value);
            if (e.target.value.trim() && mood !== MATCH) setMood(MATCH);
            if (!e.target.value.trim() && mood === MATCH) setMood(MOODS[0]);
          }}
          placeholder="apple.com"
          className={FIELD_CLASS}
          spellCheck={false}
          autoCapitalize="none"
        />
        <span className="mt-1 block text-xs text-muted">Optional. Tact reads its design traits only: light or dark, colour family, type, corners, hero style and section order.</span>
      </label>

      <label className="block">
        <span className="eyebrow">Mood</span>
        <select value={mood} onChange={(e) => setMood(e.target.value)} className={FIELD_CLASS}>
          {hasReference ? <option>{MATCH}</option> : null}
          {MOODS.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="eyebrow">Scheme</span>
        <select value={scheme} onChange={(e) => setScheme(e.target.value as "auto" | "light" | "dark")} className={FIELD_CLASS}>
          <option value="auto">{hasReference ? "Match the reference" : "Light"}</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
      {source === "page" ? (
        <label className="flex items-center gap-2 text-sm text-muted sm:col-span-2">
          <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
          Keep my site&apos;s brand colour if it declares one
        </label>
      ) : null}
      <div className="sm:col-span-2">
        <button type="submit" disabled={busy} className="btn-primary !min-h-0 !py-2.5 disabled:opacity-60">
          {busy ? "Reading…" : hasReference ? "Build it in that style" : "Build it in Studio"}
        </button>
        <p className="mt-2 text-xs text-muted">
          Your words stay yours. From a reference site Tact takes the look only, never its text, images, logo or code.
        </p>
        {error ? (
          <p role="alert" className="mt-2 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </form>
  );
}
