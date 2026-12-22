"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { formatUsd } from "@/lib/format";
import { PLANS } from "@/lib/plans";
import { TAP_TARGET } from "./tap-target";

/** Sent by a plan button while paid plans are closed: choose that plan and put the caret in the email field. */
export const WAITLIST_EVENT = "tact:waitlist";

/** The longest address the mail standards allow. */
const EMAIL_MAX = 254;

const TOPICS = [
  ["support", "Help with my account or the API"],
  ["sales", "Plans, pricing or volume"],
  ["partnership", "Partnership or integration"],
  ["press", "Press"],
  ["security", "Security report"],
  ["other", "Something else"],
] as const;

/** What to put in the message, by topic, so the first reply can already be an answer. */
const TOPIC_HINTS: Record<string, string> = {
  support: "Say what you did, what you expected and what came back. Paste the error code if there is one. Leave out your API key.",
  sales: "Say which plan you are on and roughly how many calls a month you need.",
  partnership: "Say what you make and what you would like to build together.",
  press: "Say who you write for and when you need an answer by.",
  security: "Say where the problem is and the steps to repeat it. Leave out other people's data and working keys.",
  other: "A sentence or two is enough to start.",
};

/**
 * The site's two public forms. `waitlist` takes an email and an optional plan;
 * `contact` takes a name, topic and message. Both post to /api/leads, which
 * stores them for the operator's /admin view.
 */
export function LeadForm({
  mode,
  source,
  defaultPlan,
  plans = ["pro", "builder"],
  compact = false,
}: {
  mode: "waitlist" | "contact";
  source: string;
  defaultPlan?: "pro" | "builder";
  /** The plans on sale. The server decides, since the browser cannot read whether the trial is on. */
  plans?: ("pro" | "builder")[];
  compact?: boolean;
}) {
  const id = useId();
  const [email, setEmail] = useState("");
  const hydrated = useHydrated();
  const [plan, setPlan] = useState<string>(defaultPlan && plans.includes(defaultPlan) ? defaultPlan : plans[0]);
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("support");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "duplicate">("idle");
  const [error, setError] = useState<string | null>(null);
  const sentRef = useRef<HTMLDivElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const contact = mode === "contact";
  const inline = !contact && compact;
  const sent = state === "done" || state === "duplicate";

  // The form, and the button that had focus, are gone once it is sent. Move focus to the
  // confirmation and bring it on screen: on a phone it sits a screen above the button.
  useEffect(() => {
    if (!sent) return;
    sentRef.current?.focus({ preventScroll: true });
    sentRef.current?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [sent]);

  // A plan button on the same page picks the plan here, so nobody is recorded under the wrong one.
  useEffect(() => {
    if (contact) return;
    const choose = (event: Event) => {
      const asked = (event as CustomEvent<string>).detail;
      if (asked !== "pro" && asked !== "builder") return;
      setPlan(asked);
      setError(null);
      // After a sign-up the confirmation stands where the form was: bring the form back first.
      setState((current) => (current === "sending" ? current : "idle"));
      requestAnimationFrame(() => emailRef.current?.focus({ preventScroll: true }));
    };
    window.addEventListener(WAITLIST_EVENT, choose);
    return () => window.removeEventListener(WAITLIST_EVENT, choose);
  }, [contact]);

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
        setError(payload.error?.message ?? "Tact could not save this and gave no reason. Try again in a minute.");
        setState("idle");
        return;
      }
      setState(payload.duplicate ? "duplicate" : "done");
    } catch {
      setError("Could not reach Tact. Check your connection and try again. What you typed is still here.");
      setState("idle");
    }
  }

  if (sent) {
    return (
      <div ref={sentRef} tabIndex={-1} role="status" className="border-l-2 border-success pl-4 text-sm leading-relaxed outline-none">
        <p className="font-medium text-ink">
          {contact ? "Message sent" : state === "duplicate" ? "You are already on the list" : "You are on the list"}
        </p>
        <p className="mt-1 max-w-[54ch] text-muted">
          {contact ? "A person replies within two working days, to " : "We write once, when paid plans open, to "}
          <span className="break-words text-ink">{email}</span>.
        </p>
        {contact ? (
          <button
            type="button"
            className="mt-1 inline-flex min-h-10 items-center text-ink link-underline"
            onClick={() => {
              setMessage("");
              setState("idle");
            }}
          >
            Write another message
          </button>
        ) : null}
      </div>
    );
  }

  const busy = state === "sending";
  const describedBy = error ? `${id}-error` : undefined;

  return (
    <form
      method="post"
      onSubmit={submit}
      aria-busy={busy}
      className={inline ? "flex flex-wrap items-end gap-3" : "grid gap-x-4 gap-y-5 sm:grid-cols-2"}
    >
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
      {contact ? (
        <label className="field content-start">
          <span className="field-label">Name</span>
          <input required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="field-input" />
        </label>
      ) : null}
      <label className={`field content-start ${inline ? "min-w-[220px] flex-1" : ""}`}>
        <span className="field-label">Email</span>
        <input
          ref={emailRef}
          type="email"
          required
          maxLength={EMAIL_MAX}
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          className="field-input"
          aria-describedby={describedBy}
        />
      </label>
      {contact ? (
        <>
          <label className="field sm:col-span-2">
            <span className="field-label">Topic</span>
            <select value={topic} onChange={(e) => setTopic(e.target.value)} className="field-input">
              {TOPICS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <div className="field sm:col-span-2">
            <label htmlFor={`${id}-message`} className="field-label">
              Message
            </label>
            <p id={`${id}-hint`} aria-live="polite" className="field-hint max-w-[62ch]">
              {TOPIC_HINTS[topic]}
            </p>
            <textarea
              id={`${id}-message`}
              required
              minLength={10}
              maxLength={4000}
              rows={6}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              aria-describedby={`${id}-hint`}
              className="field-input"
            />
          </div>
        </>
      ) : (
        <label className="field">
          <span className="field-label">Plan</span>
          <select value={plan} onChange={(e) => setPlan(e.target.value)} className="field-input">
            {plans.map((choice) => <option key={choice} value={choice}>{`${PLANS[choice].name}, ${formatUsd(PLANS[choice].priceMonthly)} a month`}</option>)}
          </select>
        </label>
      )}
      {error ? (
        <p id={`${id}-error`} role="alert" className={`border-l-2 border-danger pl-3 text-sm leading-relaxed text-danger ${inline ? "order-last w-full" : "sm:col-span-2"}`}>
          {error}
        </p>
      ) : null}
      <div className={inline ? "" : "sm:col-span-2"}>
        <button
          type="submit"
          disabled={busy || !hydrated}
          aria-busy={busy}
          className={`btn-primary disabled:opacity-60 ${busy ? "cursor-wait" : ""} ${contact ? "w-full sm:w-auto" : ""}`}
        >
          {busy ? (
            <>
              <span aria-hidden="true" className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-current border-r-transparent" />
              {contact ? "Sending message…" : "Joining the waitlist…"}
            </>
          ) : contact ? (
            "Send message"
          ) : (
            "Join the waitlist"
          )}
        </button>
      </div>
      <p className={`max-w-[54ch] text-[13px] leading-relaxed text-muted ${inline ? "w-full" : "sm:col-span-2"}`}>
        {contact ? "We store what you send so we can reply. We do not add you to a mailing list." : "One email when paid plans open. No newsletter."}{" "}
        <a href="/privacy" className={`${TAP_TARGET} text-ink link-underline`}>
          Privacy policy
        </a>
      </p>
    </form>
  );
}
