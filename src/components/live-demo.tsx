"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { CopyButton } from "./copy-button";
import { DemoProblem, type Problem } from "./demo-problem";
import {
  ColorsResult,
  CreativesResult,
  FontsResult,
  LogoResult,
  type ColorsData,
  type CreativesData,
  type FontsData,
  type LogoData,
  type SubmittedMark,
} from "./demo-results";

import {
  BRIEF_DEMO_TOOLS,
  DEMO_DEFAULTS,
  DEMO_VIBES,
  demoProblem,
  demoRequest,
  headlineLimits,
  type BriefDemoTool,
  type DemoFields,
  type DemoTool,
  type FontSpecimen,
  type SavedDemo,
  type SavedDemos,
} from "@/lib/demo-tools";

/** The origin in the curl sample: this deployment's public address, or production. */
const ORIGIN = (process.env.NEXT_PUBLIC_APP_URL || "https://www.tactmcp.com").replace(/\/+$/, "");

/**
 * The demos, in the order the page lists them. `proves` is what a visitor can
 * check for themselves in that demo; `blurb` says what the form's tool returns.
 */
const TABS: { tool: DemoTool; label: string; proves: string; blurb: string; action?: string }[] = [
  {
    tool: "audit_page",
    label: "Audit",
    proves: "Tact grades a page, names what to fix first, then grades the fix.",
    blurb: "",
  },
  {
    tool: "pick_fonts",
    label: "Fonts",
    proves: "One call returns a pairing, its type scale and the reason for it.",
    blurb: "A Google Fonts pairing and type scale.",
  },
  {
    tool: "pick_colors",
    label: "Colour",
    proves: "Every text pair is checked against WCAG AA and adjusted if it fails.",
    blurb: "A WCAG-checked palette with roles.",
  },
  {
    tool: "make_creatives",
    label: "Creatives",
    proves: "Ad images at each placement's exact size, each with its fit checks.",
    blurb: "Social and ad images at each placement's exact size, with the product name in type.",
  },
  {
    tool: "design_logo",
    label: "Logos",
    proves: "Three logos from a name, and a draft that breaks a rule gets no files.",
    blurb: "Three logos built from the name using fixed SVG rules. Review the shapes and legibility with your agent before selecting a mark.",
    action: "Show me logos",
  },
];

interface DemoResponse {
  tool?: string;
  ok?: boolean;
  data?: unknown;
  error?: { code?: string; message?: string };
  meta?: { cached?: boolean; latency_ms?: number; demo?: { calls_remaining_today?: number } };
}

/** The result on screen for one tool: a saved first result, or what a call returned. */
interface Shown {
  /** The fields-only request this result answers, as text, to tell when the form has moved on. */
  brief: string;
  data: unknown;
  saved: boolean;
  specimen?: FontSpecimen | null;
  meta?: DemoResponse["meta"];
}

const fromSaved = (saved: SavedDemo): Shown => ({
  brief: JSON.stringify(saved.request),
  data: saved.data,
  saved: true,
  specimen: saved.specimen,
});

const FIELD =
  "mt-1.5 w-full rounded-control border border-line/50 bg-background/60 px-3 py-2.5 text-sm text-ink outline-none focus:border-accent";

/**
 * A panel cannot be mounted without its saved first result. The demo page
 * passes every saved result and the page audit demo as `audit`; a free-tool
 * page passes `only` and that one tool's saved result.
 */
export type LiveDemoProps =
  | { only: BriefDemoTool; saved: SavedDemo; audit?: undefined }
  | { only?: undefined; saved: SavedDemos; audit: ReactNode };

/**
 * The keyless demo. With `only`, it is a single embedded tool (the free
 * generator pages); without it, the demo page's tour of every tool, which
 * opens on the page audit. Every panel opens on a saved result: nothing is
 * sent until a visitor presses a button.
 */
export function LiveDemo(props: LiveDemoProps) {
  const { only } = props;
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [tool, setTool] = useState<DemoTool>(only ?? "audit_page");
  const [fields, setFields] = useState<DemoFields>(DEMO_DEFAULTS);
  const [view, setView] = useState<"preview" | "json">("preview");
  // The drawing the logo review on screen is about: one a visitor pasted in
  // their agent's place, or the example first draft. Null while only the brief shows.
  const [reviewed, setReviewed] = useState<SubmittedMark | null>(null);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<Partial<Record<BriefDemoTool, Shown>>>(() => {
    if (props.only) return { [props.only]: fromSaved(props.saved) };
    const all: Partial<Record<BriefDemoTool, Shown>> = {};
    for (const name of BRIEF_DEMO_TOOLS) all[name] = fromSaved(props.saved[name]);
    return all;
  });
  const [error, setError] = useState<Problem | null>(null);
  // True after a press that the result on screen already answers, so no call was made.
  const [same, setSame] = useState(false);

  const brief = tool === "audit_page" ? null : tool;
  const shown = brief ? (results[brief] ?? null) : null;
  const set = (patch: Partial<DemoFields>) => {
    setFields((current) => ({ ...current, ...patch }));
    setSame(false);
  };

  // A live font pairing loads the exact Google Fonts URLs it returns, so the
  // preview renders in the real faces. A saved result never does: the privacy
  // page says these load only when a visitor runs the demo.
  const fontUrls = (() => {
    if (brief !== "pick_fonts" || !shown || shown.saved) return [];
    const pair = (shown.data as { pairs?: { heading: { google_fonts_url: string }; body: { google_fonts_url: string } }[] }).pairs?.[0];
    return pair ? [pair.heading.google_fonts_url, pair.body.google_fonts_url] : [];
  })();
  const fontKey = [...new Set(fontUrls.filter((href) => href.startsWith("https://fonts.googleapis.com/")))].join(" ");

  useEffect(() => {
    if (!fontKey) return;
    const links = fontKey.split(" ").map((href) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      document.head.appendChild(link);
      return link;
    });
    return () => links.forEach((link) => link.remove());
  }, [fontKey]);

  /**
   * Run the selected tool. The form sends the fields alone, which for the logo
   * coach means the brief and nothing else; `draft` adds a drawing for review.
   */
  async function run(event?: FormEvent, draft?: SubmittedMark) {
    event?.preventDefault();
    if (loading || !brief) return;
    const called = brief;
    const request = demoRequest(called, fields);
    const wrong = draft ? null : demoProblem(called, fields);
    if (wrong) {
      setError({ message: wrong });
      return;
    }
    setError(null);
    // The result on screen is what the tool returns for these fields. Say so, and spend no call on it.
    // A saved font pairing becomes a run one, which is what loads its two web fonts.
    if (!draft && shown && !(called === "design_logo" && reviewed) && shown.brief === JSON.stringify(request)) {
      setResults((current) => ({ ...current, [called]: { ...shown, saved: false } }));
      setView("preview");
      setSame(true);
      return;
    }
    setSame(false);
    setLoading(true);
    try {
      const res = await fetch(`/api/demo/${called}`, {
        method: "POST",
        signal: AbortSignal.timeout(25000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft ? demoRequest(called, fields, draft.svg) : request),
      });
      const payload = (await res.json()) as DemoResponse;
      if (!res.ok || !payload?.ok || payload.tool !== called || !payload.data) {
        setError({
          message: payload?.error?.message || "No usable result came back. Check the input and try again.",
          limit: payload?.error?.code === "demo_limit_reached",
        });
      } else {
        setResults((current) => ({ ...current, [called]: { brief: JSON.stringify(request), data: payload.data, saved: false, meta: payload.meta } }));
        if (called === "design_logo") setReviewed(draft ?? null);
        setView("preview");
      }
    } catch (cause) {
      setError({
        message: cause instanceof Error && cause.name === "TimeoutError"
          ? "The request timed out. No result was confirmed."
          : "Could not read a demo result. Check your connection and try again.",
      });
    } finally {
      setLoading(false);
    }
  }

  function select(next: DemoTool) {
    setTool(next);
    setError(null);
    setSame(false);
  }

  const activeIndex = TABS.findIndex((tab) => tab.tool === tool);
  const active = TABS[activeIndex];
  const action = active.action ?? `Run ${active.label.toLowerCase()}`;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const forward = event.key === "ArrowRight" || event.key === "ArrowDown";
    const back = event.key === "ArrowLeft" || event.key === "ArrowUp";
    const next = forward
      ? (activeIndex + 1) % TABS.length
      : back
        ? (activeIndex - 1 + TABS.length) % TABS.length
        : event.key === "Home"
          ? 0
          : event.key === "End"
            ? TABS.length - 1
            : -1;
    if (next < 0) return;
    event.preventDefault();
    select(TABS[next].tool);
    tabRefs.current[next]?.focus();
  }

  const request = brief ? demoRequest(brief, fields) : null;
  // The fields have moved on from the result on screen.
  const stale = Boolean(shown && request && shown.brief !== JSON.stringify(request));
  const curl = request
    ? `curl ${ORIGIN}/api/v1/${tool} \\
  -H "Authorization: Bearer $TACT_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(request).replace(/'/g, "'\\''")}'`
    : "";
  const limits = brief === "make_creatives" ? headlineLimits(shown?.data) : [];
  const status = loading
    ? "Waiting for a response…"
    : error
      ? "No new result. The message beside this form says why."
      : !shown
        ? "Nothing sent yet."
        : stale
          ? "The fields changed. The result on screen is for the earlier input."
          : same
            ? "The result on screen already answers this. No call was used."
          : shown.saved
            ? "A saved result for this example is on screen. Nothing sent yet."
            : shown.meta?.cached
              ? "Cached result ready below."
              : "Result ready below.";

  return (
    <div className="space-y-5">
      {only ? null : (
        <div>
          <h2 id={`${baseId}-proves`} className="eyebrow">
            What each demo proves
          </h2>
          <div
            role="tablist"
            aria-labelledby={`${baseId}-proves`}
            onKeyDown={onKeyDown}
            className="mt-3 grid gap-1.5 lg:grid-cols-5 lg:gap-2"
          >
            {TABS.map((tab, index) => {
              const selected = tool === tab.tool;
              return (
                <button
                  key={tab.tool}
                  ref={(node) => {
                    tabRefs.current[index] = node;
                  }}
                  type="button"
                  role="tab"
                  id={`${baseId}-tab-${tab.tool}`}
                  aria-selected={selected}
                  aria-controls={selected ? `${baseId}-panel-${tab.tool === "audit_page" ? "audit" : "tool"}` : undefined}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => select(tab.tool)}
                  className={`flex min-h-11 items-baseline gap-3 rounded-control border px-3 py-2 text-left transition lg:flex-col lg:gap-1 lg:p-3 ${
                    selected ? "border-accent bg-accent/10" : "border-line/50 hover:border-line"
                  }`}
                >
                  <span className={`w-[4.5rem] shrink-0 text-sm font-medium lg:w-auto ${selected ? "text-accent" : "text-ink"}`}>
                    {tab.label}
                  </span>{" "}
                  <span className="text-xs leading-relaxed text-muted">
                    {tab.proves}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* The page audit keeps its place while another demo is open, so a grade a visitor asked for is still there on return. */}
      {only ? null : (
        <div role="tabpanel" id={`${baseId}-panel-audit`} aria-labelledby={`${baseId}-tab-audit_page`} hidden={tool !== "audit_page"}>
          {props.audit}
        </div>
      )}

      {brief && request ? (
        <div
          role={only ? undefined : "tabpanel"}
          id={only ? undefined : `${baseId}-panel-tool`}
          aria-labelledby={only ? undefined : `${baseId}-tab-${tool}`}
          className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]"
        >
          <form method="post" onSubmit={run} className="card space-y-3 p-5">
            <p className="text-sm leading-relaxed text-muted">{active.blurb}</p>

            {brief !== "pick_fonts" ? (
              <label className="block">
                <span className="eyebrow">{brief === "make_creatives" ? "Product" : "Brand"}</span>
                <input name="brand" required maxLength={40} value={fields.brand} onChange={(e) => set({ brand: e.target.value })} className={FIELD} />
              </label>
            ) : null}
            {brief === "make_creatives" ? (
              <>
                <label className="block">
                  <span className="eyebrow">Headline</span>
                  <input name="headline" required minLength={3} maxLength={90} value={fields.headline} onChange={(e) => set({ headline: e.target.value })} aria-describedby={limits.length ? `${baseId}-limits` : undefined} className={FIELD} />
                  {limits.length ? (
                    <span id={`${baseId}-limits`} className="mt-1.5 block text-xs leading-relaxed text-muted">
                      {fields.headline.trim().length} characters. The sizes here take up to {limits.join(", ").replace(/, (\d+)$/, " or $1")}; a longer
                      one is cut down and marked.
                    </span>
                  ) : null}
                </label>
                <label className="block">
                  <span className="eyebrow">Button</span>
                  <input name="cta" required minLength={2} maxLength={24} value={fields.cta} onChange={(e) => set({ cta: e.target.value })} className={FIELD} />
                </label>
              </>
            ) : null}
            <label className="block">
              <span className="eyebrow">Brand vibe</span>
              <select name="vibe" value={fields.vibe} onChange={(e) => set({ vibe: e.target.value })} className={FIELD}>
                {DEMO_VIBES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="eyebrow">Industry</span>
              <input name="industry" maxLength={60} value={fields.industry} onChange={(e) => set({ industry: e.target.value })} className={FIELD} />
            </label>

            <button type="submit" disabled={loading} aria-busy={loading} className="btn-primary w-full disabled:opacity-60">
              {action}
            </button>
            <p role="status" className="text-sm leading-relaxed text-muted">
              {status}
            </p>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-muted">POST /api/demo/{tool}</span>
              <CopyButton value={curl} label="Copy curl" />
            </div>
          </form>

          <div className="card overflow-hidden">
            <div className="flex min-h-[52px] flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line/40 py-1.5 pl-2 pr-1.5">
              <div role="group" aria-label="Response view" className="flex items-center gap-1">
                {(["preview", "json"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={view === option}
                    onClick={() => setView(option)}
                    className={`min-h-10 rounded-control px-3 text-[13px] transition ${
                      view === option ? "bg-elevated text-ink" : "text-muted hover:text-ink"
                    }`}
                  >
                    {option === "json" ? "JSON" : "Preview"}
                  </button>
                ))}
              </div>
              {/* On a phone this row wraps under the view buttons: the figures sit left and the copy button right. */}
              <div className="flex w-full items-center justify-between gap-3 whitespace-nowrap pl-2 text-xs text-muted sm:w-auto sm:justify-start sm:pl-0">
                <span className="flex items-center gap-3">
                  {shown?.saved ? <span>Saved example for {DEMO_DEFAULTS.brand}</span> : null}
                  {shown?.meta?.cached ? <span>Cache hit</span> : null}
                  {typeof shown?.meta?.latency_ms === "number" ? <span>{shown.meta.latency_ms} ms</span> : null}
                  {typeof shown?.meta?.demo?.calls_remaining_today === "number" ? (
                    <span>{shown.meta.demo.calls_remaining_today} left today</span>
                  ) : null}
                </span>
                {shown ? <CopyButton value={JSON.stringify(shown.data, null, 2)} label="Copy JSON" /> : null}
              </div>
            </div>

            <div className="min-h-[380px] p-4">
              {/* The last result stays under the message: an empty panel tells a visitor nothing. */}
              {error ? <DemoProblem problem={error} className="mb-4" /> : null}
              {!shown ? null : view === "json" ? (
                <pre tabIndex={0} className="max-h-[520px] overflow-auto rounded-control bg-background/80 p-4 font-mono text-[11.5px] leading-relaxed text-ink/85">
                  {JSON.stringify(shown.data, null, 2)}
                </pre>
              ) : brief === "pick_fonts" ? (
                <FontsResult data={shown.data as FontsData} loaded={!shown.saved} specimen={shown.specimen} action={action} />
              ) : brief === "pick_colors" ? (
                <ColorsResult data={shown.data as ColorsData} />
              ) : brief === "design_logo" ? (
                <LogoResult data={shown.data as LogoData} brand={String((JSON.parse(shown.brief) as { brand?: string }).brand ?? fields.brand)} industry={(JSON.parse(shown.brief) as { industry?: string }).industry} busy={loading} submitted={reviewed} onReview={(draft) => void run(undefined, draft)} />
              ) : (
                <CreativesResult data={shown.data as CreativesData} />
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
