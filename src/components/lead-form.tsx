"use client";

import { useId, useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { formatUsd } from "@/lib/format";
import { PLANS } from "@/lib/plans";
import { FIELD_CLASS } from "./prompt-composer";

const TOPICS = [
  ["support", "Help with my account or the API"],
  ["sales", "Plans, pricing or volume"],
  ["partnership", "Partnership or integration"],
  ["press", "Press"],
  ["security", "Security report"],
  ["other", "Something else"],
] as const;

/**
 * The site's two public forms. `waitlist` takes an email and an optional plan;
 * `contact` takes a name, topic and message. Both post to /api/leads, which
 * stores them for the operator's /admin view.
 */
export function LeadForm({
  mode,
  source,
  defaultPlan,
  compact = false,
}: {
  mode: "waitlist" | "contact";
  source: string;
  defaultPlan?: "pro" | "builder";
  compact?: boolean;
}) {
  const id = useId();
  const [email, setEmail] = useState("");
  const hydrated = useHydrated();
  const [plan, setPlan] = useState<string>(defaultPlan ?? "pro");
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("support");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "duplicate">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setState("sending");
    setError(null);
    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "waitlist"
            ? { kind: "waitlist", email, plan, source, website }
            : { kind: "contact", email, name, topic, message, source, website },
        ),
      });
      const payload = (await response.json()) as { duplicate?: boolean; error?: { message?: string } };
      if (!response.ok) {
        setError(payload.error?.message ?? "Could not send. Try again.");
        setState("idle");
        return;
      }
      setState(payload.duplicate ? "duplicate" : "done");
    } catch {
      setError("Network error. Try again.");
      setState("idle");
    }
  }

  if (state === "done" || state === "duplicate") {
    return (
      <p role="status" className="rounded-card border border-success/40 bg-success/10 px-4 py-3 text-sm text-ink">
        {mode === "waitlist"
          ? state === "duplicate"
            ? "You're already on the list. We'll email you when paid plans open."
            : "You're on the list. We'll email you once, when paid plans open."
          : "Thanks, your message is in. We reply from the support address within two working days."}
      </p>
    );
  }

  return (
    <form method="post" onSubmit={submit} className={mode === "waitlist" && compact ? "flex flex-wrap items-end gap-2" : "grid gap-3 sm:grid-cols-2"}>
      {/* Honeypot: hidden from people and assistive tech; bots fill it. */}
      <input
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        name="website"
        value={website}
        onChange={(event) => setWebsite(event.target.value)}
        className="absolute -left-[9999px] h-px w-px opacity-0"
      />
      {mode === "contact" ? (
        <label className="block">
          <span className="eyebrow">Name</span>
          <input required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={FIELD_CLASS} />
        </label>
      ) : null}
      <label className={`block ${mode === "waitlist" && compact ? "min-w-[220px] flex-1" : ""}`}>
        <span className="eyebrow">Email</span>
        <input
          type="email"
          required
          autoComplete="email"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          className={FIELD_CLASS}
          aria-describedby={error ? `${id}-error` : undefined}
        />
      </label>
      {mode === "waitlist" ? (
        <label className="block">
          <span className="eyebrow">Plan</span>
          <select value={plan} onChange={(e) => setPlan(e.target.value)} className={FIELD_CLASS}>
            <option value="pro">Pro, {formatUsd(PLANS.pro.priceMonthly)} a month</option>
            <option value="builder">Builder, {formatUsd(PLANS.builder.priceMonthly)} a month</option>
          </select>
        </label>
      ) : (
        <>
          <label className="block sm:col-span-2">
            <span className="eyebrow">Topic</span>
            <select value={topic} onChange={(e) => setTopic(e.target.value)} className={FIELD_CLASS}>
              {TOPICS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="block sm:col-span-2">
            <span className="eyebrow">Message</span>
            <textarea required minLength={10} maxLength={4000} rows={6} value={message} onChange={(e) => setMessage(e.target.value)} className={FIELD_CLASS} />
          </label>
        </>
      )}
      <div className={mode === "waitlist" && compact ? "" : "sm:col-span-2"}>
        <button type="submit" disabled={state === "sending" || !hydrated} className="btn-primary disabled:opacity-60">
          {state === "sending" ? "Sending…" : mode === "waitlist" ? "Join the waitlist" : "Send message"}
        </button>
      </div>
      <p id={`${id}-error`} role="alert" className={`text-sm text-danger ${error ? "" : "hidden"} ${mode === "waitlist" && compact ? "w-full" : "sm:col-span-2"}`}>
        {error}
      </p>
      <p className={`text-xs text-muted ${mode === "waitlist" && compact ? "w-full" : "sm:col-span-2"}`}>
        {mode === "waitlist" ? "One email when paid plans open. No newsletter." : "We use your address only to reply."}{" "}
        <a href="/privacy" className="link-underline">
          Privacy
        </a>
      </p>
    </form>
  );
}
