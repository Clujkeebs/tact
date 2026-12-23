"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import demo from "@/data/demo-audit.generated.json";
import { DEMO_BODY_LIMIT, demoAuditRequest } from "@/lib/demo-tools";
import { CopyButton } from "./copy-button";
import { DemoProblem, type Problem } from "./demo-problem";

/**
 * The page audit demo: grade it, fix it, grade it again.
 *
 * It opens on a saved result, with no call made: a weak sample page beside its
 * grade and the fixes Tact asks the agent for. "Apply the fixes" swaps in the
 * page after two fix rounds and its second grade. Both grades, and what happened
 * to each finding, come from scripts/demo-audit.ts, which runs the real audit,
 * verify_fix and the reprompt step on the two pages. Below that, a visitor can
 * grade their own page through the keyless demo endpoint.
 *
 * The sample pages are shown in sandboxed frames, so nothing in them can run
 * or reach the site, and the frames are inert: they are pictures of the pages.
 */

interface Finding {
  id: string;
  severity: string;
  title: string;
  evidence?: string;
  fix: string;
}

interface Focus {
  finding_id: string;
  title: string;
  severity: string;
  fix: string;
  acceptance: string;
}

/** The reprompt step's answer. `prompt` is only ever copied, never read. */
interface NextPrompt {
  status: string;
  summary: string;
  focus: Focus[];
  stop_rule: string;
  prompt?: string;
}

interface AuditData {
  grade?: string;
  scores?: Record<string, number>;
  findings?: Finding[];
  source?: { value?: string };
  page?: { kind?: string; skipped?: unknown[] };
}

interface AuditResponse {
  ok?: boolean;
  tool?: string;
  data?: AuditData;
  error?: { code?: string; message?: string };
  meta?: { cached?: boolean; latency_ms?: number; reprompt?: NextPrompt; demo?: { calls_remaining_today?: number } };
}

const CATEGORIES = ["hierarchy", "cta", "trust", "clarity", "mobile", "speed"] as const;
const BLOCKING = ["critical", "high"];

const STATUS_STYLE: Record<string, string> = {
  done: "border-success/50 text-success",
  retry: "border-accent/50 text-accent",
  revert: "border-warning/50 text-warning",
  fix_input: "border-warning/50 text-warning",
  escalate: "border-danger/50 text-danger",
};

const FIELD =
  "mt-1.5 w-full rounded-control border border-line/50 bg-background/60 px-3 py-2.5 text-sm text-ink outline-none focus:border-accent";

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function Tick({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={`h-4 w-4 shrink-0 ${className}`}>
      <path d="M3 8.6l3.1 3.1L13 4.9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The score as an arc. It moves when the score changes, and turns green once the page passes. */
function Ring({ value, grade, passing }: { value: number; grade: string; passing: boolean }) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg viewBox="0 0 100 100" className="h-24 w-24 shrink-0 text-ink" role="img" aria-label={`Score ${value} of 100, grade ${grade}`}>
      <circle cx="50" cy="50" r={radius} fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="8" />
      <circle
        cx="50"
        cy="50"
        r={radius}
        fill="none"
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={`${(value / 100) * circumference} ${circumference}`}
        transform="rotate(-90 50 50)"
        className={`transition-[stroke-dasharray,stroke] duration-700 ease-out ${passing ? "stroke-success" : "stroke-accent"}`}
      />
      <text x="50" y="47" textAnchor="middle" fontSize="24" fill="currentColor">
        {value}
      </text>
      <text x="50" y="66" textAnchor="middle" fontSize="11" fill="currentColor" opacity="0.7">
        grade {grade}
      </text>
    </svg>
  );
}

/** The ring beside the grade, with one line under them. A status region, so a new grade is announced. */
function ScoreHead({ value, grade, passing, line, detail }: { value: number; grade: string; passing: boolean; line: string; detail: string }) {
  return (
    <div role="status">
      <div className="flex items-center gap-4">
        <Ring value={value} grade={grade} passing={passing} />
        <div className="min-w-0">
          <p className="font-heading text-2xl tracking-tight text-ink">Grade {grade}</p>
          <p className="mt-0.5 text-sm leading-relaxed text-muted">{line}</p>
        </div>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-muted">{detail}</p>
    </div>
  );
}

/** The six category scores. With `was`, each shows how far it moved. */
function Bars({ scores, was }: { scores: Record<string, number>; was?: Record<string, number> }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fit,minmax(112px,1fr))] gap-x-4 gap-y-2.5">
      {CATEGORIES.map((category) => {
        const score = Math.round(scores[category] ?? 0);
        const moved = was ? score - Math.round(was[category] ?? 0) : 0;
        return (
          <li key={category}>
            <div className="flex items-baseline justify-between gap-2 text-xs text-muted">
              <span className="inline-block first-letter:uppercase">{category === "cta" ? "Main button" : category}</span>{" "}
              <span className="text-ink">
                {score}
                {moved !== 0 ? (
                  <span className={`ml-1.5 text-[11px] ${moved > 0 ? "text-success" : "text-warning"}`}>
                    {moved > 0 ? "+" : ""}
                    {moved}
                  </span>
                ) : null}
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line/30" aria-hidden="true">
              <div
                className={`h-full rounded-full transition-[width] duration-700 ease-out ${score < 60 ? "bg-warning" : "bg-accent"}`}
                style={{ width: `${score}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function StatusPill({ status }: { status: string }) {
  return (
    <span className={`inline-block shrink-0 rounded-full border px-2.5 py-0.5 text-xs first-letter:uppercase ${STATUS_STYLE[status] ?? "border-line/60 text-ink"}`}>
      {status.replace("_", " ")}
    </span>
  );
}

/** The title row of a panel. A copy button sits flush right; anything else gets the panel's own inset. */
function PanelHeader({ title, flush, children }: { title: string; flush?: boolean; children: ReactNode }) {
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-3 border-b border-line/40 py-1.5 pl-4 pr-1.5">
      <p className="text-[13px] font-medium leading-snug text-ink">{title}</p>
      {flush ? children : <span className="shrink-0 pr-2.5">{children}</span>}
    </div>
  );
}

/**
 * What the reprompt step tells the agent: the status, one line on where the
 * page stands, the findings to work on with the check for each, and when to
 * stop. Built from the structured fields; the prompt text is only copied.
 */
function PromptPanel({ title, next, copy }: { title: string; next: NextPrompt; copy?: string }) {
  const done = next.status === "done";
  return (
    <section className="card overflow-hidden">
      <PanelHeader title={title} flush={Boolean(copy)}>
        {copy ? <CopyButton value={copy} label="Copy next prompt" /> : <StatusPill status={next.status} />}
      </PanelHeader>
      <div className="space-y-3 p-4">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm leading-relaxed text-ink/90">
          {copy ? <StatusPill status={next.status} /> : null}
          <span className="min-w-0 max-w-[58ch]">{next.summary}</span>
        </p>
        {next.focus.length > 0 ? (
          <>
            <p className="eyebrow">{done ? "Optional polish" : "Fix these, in order"}</p>
            <ol className="space-y-2">
              {next.focus.map((item, index) => (
                <li key={item.finding_id} className="flex gap-3 rounded-control border border-line/30 px-3 py-2.5">
                  <span aria-hidden="true" className="mt-0.5 w-3 shrink-0 text-right font-mono text-[11px] text-muted">
                    {index + 1}
                  </span>
                  <div className="min-w-0 break-words">
                    <p className="text-sm text-ink">
                      {item.title}
                      <span className="ml-2 text-xs capitalize text-warning">{item.severity}</span>
                    </p>
                    <p className="mt-1 max-w-[58ch] text-xs leading-relaxed text-muted">{item.fix}</p>
                    {copy ? (
                      <p className="mt-1 max-w-[58ch] text-xs leading-relaxed text-muted">
                        <span className="text-ink/90">Done when:</span> {item.acceptance}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          </>
        ) : null}
        <p className="max-w-[52ch] text-xs leading-relaxed text-muted">
          <span className="text-ink/90">When to stop:</span> {next.stop_rule}
        </p>
      </div>
    </section>
  );
}

/** Every finding with the evidence the audit gives for it. */
function AllFindings({ label, findings }: { label: string; findings: Finding[] }) {
  if (findings.length === 0) return null;
  return (
    <details className="card px-4">
      <summary className="cursor-pointer py-3 text-[13px] font-medium text-muted hover:text-ink">{label}</summary>
      <ul className="space-y-2.5 pb-4">
        {findings.map((finding) => (
          <li key={finding.id} className="max-w-[58ch] break-words text-xs leading-relaxed">
            <span className="text-ink">{finding.title}</span>
            <span className="ml-2 capitalize text-warning">{finding.severity}</span>
            {finding.evidence ? <span className="mt-0.5 block text-muted">{finding.evidence}</span> : null}
          </li>
        ))}
      </ul>
    </details>
  );
}

function leftOpen(findings: Finding[]): string {
  if (findings.length === 0) return "No findings left";
  const blocking = findings.filter((finding) => BLOCKING.includes(finding.severity)).length;
  return `${plural(findings.length, "finding")} left, ${blocking === 0 ? "none" : blocking} critical or high`;
}

/**
 * A visitor's own page, through the keyless demo endpoint. Nothing is sent
 * until the form is submitted.
 */
function YourPage({ level, primary, onTyped }: { level: 2 | 3 | 4; primary: boolean; onTyped: (typed: boolean) => void }) {
  const id = useId();
  const Heading = `h${level}` as "h2" | "h3" | "h4";
  const [mode, setMode] = useState<"url" | "html">("url");
  const [url, setUrl] = useState("");
  const [html, setHtml] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Problem | null>(null);
  const [result, setResult] = useState<AuditResponse | null>(null);

  function typed(nextMode: "url" | "html", nextUrl: string, nextHtml: string) {
    onTyped((nextMode === "url" ? nextUrl : nextHtml).trim().length > 0);
  }

  async function grade(event: FormEvent) {
    event.preventDefault();
    if (loading) return;
    if (mode === "url" && !/^(https?:\/\/)?[^\s/]+\.[^\s/]+/i.test(url.trim())) {
      setError({ message: "Enter a page address, such as yoursite.com/pricing." });
      return;
    }
    if (mode === "html" && html.trim().length < 50) {
      setError({ message: "Paste the whole page, at least 50 characters of HTML." });
      return;
    }
    const request = demoAuditRequest(mode === "url" ? { url: url.trim() } : { html });
    const body = JSON.stringify(request);
    if (body.length > DEMO_BODY_LIMIT) {
      setError({
        message: `That is more HTML than the demo reads (about ${DEMO_BODY_LIMIT.toLocaleString("en-US")} characters). Give the page's address instead.`,
      });
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/demo/audit_page", {
        method: "POST",
        signal: AbortSignal.timeout(25000),
        headers: { "Content-Type": "application/json" },
        body,
      });
      const payload = (await res.json()) as AuditResponse;
      if (!res.ok || !payload?.ok || payload.tool !== "audit_page" || !payload.data) {
        setError({
          message: payload?.error?.message || "No usable result came back. Check the input and try again.",
          limit: payload?.error?.code === "demo_limit_reached",
        });
      } else {
        setResult(payload);
      }
    } catch (cause) {
      setError({
        message:
          cause instanceof Error && cause.name === "TimeoutError"
            ? "The request timed out. No result was confirmed."
            : "Could not read a result. Check your connection and try again.",
      });
    } finally {
      setLoading(false);
    }
  }

  const data = result?.data;
  const next = result?.meta?.reprompt;
  const findings = data?.findings ?? [];
  const skipped = data?.page?.skipped?.length ?? 0;
  const status = loading
    ? "Waiting for a response…"
    : error
      ? "No new result. See the message below."
      : result
        ? result.meta?.cached
          ? "Cached result ready below."
          : "Result ready below."
        : "Nothing sent yet.";

  return (
    <section className="mt-10 border-t border-line/30 pt-8" aria-labelledby={`${id}-heading`}>
      <Heading id={`${id}-heading`} className="font-heading text-2xl tracking-tight text-ink">
        Now your page
      </Heading>
      <p className="mt-2 max-w-[58ch] text-sm leading-relaxed text-muted">
        Give a public address or paste the HTML. Tact grades it with the same checks and writes the prompt your agent
        would get. It reads the HTML as sent and runs no scripts. No key and no sign-in.
      </p>

      <form method="post" onSubmit={grade} className="mt-5 max-w-2xl space-y-4">
        <fieldset>
          <legend className="eyebrow">What to grade</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {(["url", "html"] as const).map((option) => (
              <label
                key={option}
                className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm transition ${
                  mode === option ? "border-accent bg-accent/10 text-ink" : "border-line/50 text-muted hover:text-ink"
                }`}
              >
                <input
                  type="radio"
                  name={`${id}-source`}
                  value={option}
                  checked={mode === option}
                  onChange={() => {
                    setMode(option);
                    setError(null);
                    typed(option, url, html);
                  }}
                  className="h-4 w-4 accent-accent"
                />
                {option === "url" ? "A public address" : "Pasted HTML"}
              </label>
            ))}
          </div>
        </fieldset>

        {mode === "url" ? (
          <label className="block">
            <span className="eyebrow">Page address</span>
            <input
              type="text"
              name="url"
              inputMode="url"
              autoComplete="url"
              autoCapitalize="off"
              spellCheck={false}
              required
              placeholder="yoursite.com/pricing"
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
                typed(mode, event.target.value, html);
              }}
              className={FIELD}
            />
          </label>
        ) : (
          <div>
            <label className="block" htmlFor={`${id}-html`}>
              <span className="eyebrow">Page HTML</span>
            </label>
            <textarea
              id={`${id}-html`}
              name="html"
              required
              rows={6}
              spellCheck={false}
              aria-describedby={`${id}-html-hint`}
              placeholder="<!doctype html>"
              value={html}
              onChange={(event) => {
                setHtml(event.target.value);
                typed(mode, url, event.target.value);
              }}
              className={`${FIELD} font-mono text-[12px] leading-relaxed`}
            />
            <p id={`${id}-html-hint`} className="mt-1.5 max-w-[58ch] text-xs leading-relaxed text-muted">
              The demo reads about {DEMO_BODY_LIMIT.toLocaleString("en-US")} characters of HTML. For a longer page, give its address.
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="submit" disabled={loading} aria-busy={loading} className={`${primary ? "btn-primary" : "btn-ghost"} w-full disabled:opacity-60 sm:w-auto`}>
            Grade my page
          </button>
          <p role="status" className="text-sm leading-relaxed text-muted">
            {status}
          </p>
        </div>
      </form>

      {error ? <DemoProblem problem={error} className="mt-4 max-w-2xl" /> : null}

      {data && next ? (
        <div className="mt-6 flex flex-wrap items-start gap-5">
          <div className="card min-w-0 flex-[1_1_260px] space-y-4 p-4 sm:p-5">
            <ScoreHead
              value={Math.round(data.scores?.overall ?? 0)}
              grade={data.grade ?? "?"}
              passing={next.status === "done"}
              line={`${Math.round(data.scores?.overall ?? 0)} of 100`}
              detail={`${plural(findings.length, "finding")} from ${plural(demo.rules - skipped, "check")}.`}
            />
            <Bars scores={data.scores ?? {}} />
            <p className="break-words text-xs leading-relaxed text-muted">
              {data.source?.value ? <span className="text-ink/90">{data.source.value}</span> : null}
              {data.page?.kind ? <span>{data.source?.value ? ", " : ""}graded as a {data.page.kind} page</span> : null}
              {typeof result?.meta?.latency_ms === "number" ? <span>, {result.meta.latency_ms} ms</span> : null}
              {typeof result?.meta?.demo?.calls_remaining_today === "number" ? (
                <span>, {plural(result.meta.demo.calls_remaining_today, "call")} left today</span>
              ) : null}
            </p>
          </div>
          <div className="min-w-0 flex-[2_1_380px] space-y-5">
            <PromptPanel title="What Tact would tell your agent" next={next} copy={next.prompt} />
            <AllFindings label={`All ${plural(findings.length, "finding")}`} findings={findings} />
          </div>
        </div>
      ) : null}
    </section>
  );
}

/**
 * `level` is the heading level for "Now your page": one below the heading the
 * component sits under. `intro={false}` leaves out the opening sentence, for a
 * page that has already said whose page this is. `yourPage={false}` leaves out
 * the form. `defaultApplied` opens on the fixed page, which is how a test reads
 * the second half without a click.
 */
export function AuditRegrade({
  level = 3,
  intro = true,
  yourPage = true,
  defaultApplied = false,
}: {
  level?: 2 | 3 | 4;
  intro?: boolean;
  yourPage?: boolean;
  defaultApplied?: boolean;
}) {
  const [applied, setApplied] = useState(defaultApplied);
  const [typed, setTyped] = useState(false);
  const side = applied ? demo.after : demo.before;
  const overall = Math.round(side.scores.overall);
  const was = Math.round(demo.before.scores.overall);
  const checks = demo.rules - side.skipped;
  const first = demo.before.reprompt;
  // What the first prompt asked for. If it listed nothing, fall back to the audit's own order.
  const asked: { finding_id: string; title: string }[] =
    first.focus.length > 0 ? first.focus : demo.before.findings.slice(0, 5).map((finding) => ({ finding_id: finding.id, title: finding.title }));
  const fixed = asked.filter((item) => demo.verify.resolved.includes(item.finding_id)).length;
  // The smaller findings that cleared, named so a tick never claims more than was done.
  const notes: Record<string, string | undefined> = demo.notes;
  const also = demo.before.findings.filter(
    (finding) => demo.verify.resolved.includes(finding.id) && !asked.some((item) => item.finding_id === finding.id),
  );
  const moved = overall > was ? "up from" : overall < was ? "down from" : "the same as";

  return (
    <div>
      {intro ? (
        <p className="mb-6 max-w-[58ch] text-sm leading-relaxed text-muted">
          {demo.business} is a made-up invoicing app. Tact graded its landing page with the audit your agent calls, then
          wrote the agent a prompt from the result. Both grades here are saved results of that audit.
        </p>
      ) : null}

      {/* The page, its grade and the prompt sit in a row where there is room. The row wraps by its own width, not the window's. */}
      <div className="flex flex-wrap items-start gap-5">
        <figure className="min-w-0 flex-[1_1_340px]">
          <div className="overflow-hidden rounded-card border border-line/60">
            <div className="flex items-center justify-between gap-3 border-b border-line/40 bg-surface/80 px-4 py-2.5">
              <span className="text-[13px] font-medium text-ink">{side.label}</span>
              <span className="meta">{demo.business} landing page</span>
            </div>
            {/* Both pages are loaded so the swap is instant. The frames are sandboxed and inert: pictures, not controls. */}
            <div inert className="pointer-events-none relative h-[320px] overflow-hidden bg-white sm:h-[420px]">
              {[demo.before, demo.after].map((page) => (
                <iframe
                  key={page.label}
                  title={`${demo.business} landing page: ${page.label}`}
                  sandbox=""
                  srcDoc={page.html}
                  tabIndex={-1}
                  className={`absolute left-0 top-0 h-[133.34%] w-[133.34%] origin-top-left scale-75 border-0 bg-white transition-opacity duration-500 ${
                    page === side ? "opacity-100" : "opacity-0"
                  }`}
                />
              ))}
            </div>
          </div>
          <figcaption className="mt-2.5 max-w-[58ch] text-xs leading-relaxed text-muted">{side.caption}</figcaption>
          <details className="text-xs">
            <summary className="cursor-pointer py-3 text-muted hover:text-ink">The HTML that was graded</summary>
            <pre tabIndex={0} className="max-h-64 overflow-auto rounded-control border border-line/40 bg-background/80 p-3 font-mono text-[11.5px] leading-relaxed text-ink/85">
              {side.html}
            </pre>
          </details>
        </figure>

        <div className="card min-w-0 flex-[1_1_260px] space-y-4 p-4 sm:p-5">
          <ScoreHead
            value={overall}
            grade={side.grade}
            passing={side.reprompt.status === "done"}
            line={applied ? `${overall} of 100, ${moved} ${was}` : `${overall} of 100`}
            detail={applied ? `${leftOpen(side.findings)}.` : `${plural(side.findings.length, "finding")} from ${plural(checks, "check")}.`}
          />
          <button
            type="button"
            onClick={() => setApplied((current) => !current)}
            className={`${applied || typed ? "btn-ghost" : "btn-primary"} w-full`}
          >
            {applied ? "Show the first draft" : "Apply the fixes"}
          </button>
          <Bars scores={side.scores} was={applied ? demo.before.scores : undefined} />
          <p className="text-xs leading-relaxed text-muted">
            {applied
              ? "This is the page after two fix rounds. It has no customer quotes: Tact lists missing proof as not scored, so an agent has no reason to invent any. An A means no known faults, not good design."
              : "Two fix rounds: the agent makes the fixes Tact's prompt lists, then the smaller ones from the full list."}
          </p>
        </div>

        <div className="min-w-0 flex-[1.25_1_380px] space-y-5">
          {applied ? (
            <>
              <section className="card overflow-hidden">
                <PanelHeader title="What Tact told the agent to fix">
                  <span className={`text-xs ${fixed === asked.length ? "text-success" : "text-warning"}`}>
                    {fixed} of {asked.length} fixed
                  </span>
                </PanelHeader>
                <ul className="space-y-2 p-4">
                  {asked.map((item) => {
                    const done = demo.verify.resolved.includes(item.finding_id);
                    return (
                      <li key={item.finding_id} className="flex items-center gap-3 rounded-control border border-line/30 px-3 py-2">
                        {done ? <Tick className="text-success" /> : <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-full border border-warning/70" />}
                        <span className="min-w-0 flex-1 break-words text-sm text-ink">
                          {item.title}
                          {done && notes[item.finding_id] ? (
                            <span className="mt-0.5 block text-xs leading-relaxed text-muted">{notes[item.finding_id]}</span>
                          ) : null}
                        </span>
                        <span className={`shrink-0 text-xs ${done ? "text-success" : "text-warning"}`}>{done ? "Fixed" : "Still open"}</span>
                      </li>
                    );
                  })}
                </ul>
                {also.length > 0 ? (
                  <div className="px-4 pb-4 text-xs leading-relaxed text-muted">
                    <p className="text-ink/90">Also fixed in the second round</p>
                    <ul className="mt-1.5 max-w-[58ch] space-y-1">
                      {also.map((finding) => (
                        <li key={finding.id}>
                          {finding.title}
                          {notes[finding.id] ? `: ${notes[finding.id]}` : ""}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <p className="max-w-[58ch] px-4 pb-4 text-xs leading-relaxed text-muted">
                  From verify_fix, the tool that compares two versions of a page. Its verdict:{" "}
                  <span className="text-ink/90">{demo.verify.verdict}</span>.
                </p>
              </section>
              <PromptPanel title="What Tact tells the agent next" next={side.reprompt} copy={demo.next_prompt} />
            </>
          ) : (
            <PromptPanel title="What Tact tells the agent" next={first} />
          )}

          {side.findings.length > 0 ? <AllFindings
            label={applied ? `The ${plural(side.findings.length, "finding")} still open` : `All ${plural(side.findings.length, "finding")} on the first draft`}
            findings={side.findings}
          /> : null}
        </div>
      </div>

      {yourPage ? <YourPage level={level} primary={applied || typed} onTyped={setTyped} /> : null}
    </div>
  );
}
