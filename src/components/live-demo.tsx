"use client";

import { useEffect, useState } from "react";
import { CopyButton } from "./copy-button";
import {
  AuditResult,
  ColorsResult,
  CreativesResult,
  FontsResult,
  LogoResult,
  type AuditData,
  type ColorsData,
  type CreativesData,
  type FontsData,
  type LogoData,
  type RepromptMeta,
  type SubmittedMark,
} from "./demo-results";

import type { DemoTool } from "@/lib/demo-tools";

/** The origin in the curl sample: this deployment's public address, or production. */
const ORIGIN = (process.env.NEXT_PUBLIC_APP_URL || "https://www.tactmcp.com").replace(/\/+$/, "");

const TABS: { tool: DemoTool; label: string; blurb: string; action?: string }[] = [
  { tool: "audit_page", label: "Audit", blurb: "Checks fetched HTML for headings, calls to action and other signals. Test the rendered page separately on real screens." },
  { tool: "pick_fonts", label: "Fonts", blurb: "A Google Fonts pairing and type scale." },
  { tool: "pick_colors", label: "Colour", blurb: "A WCAG-checked palette with roles." },
  { tool: "make_creatives", label: "Creatives", blurb: "Social and ad images at each placement's exact size, with the product name in type." },
  {
    tool: "design_logo",
    label: "Logos",
    blurb: "Three logos built from the name using fixed SVG rules. Review the shapes and legibility with your agent before selecting a mark.",
    action: "Show me logos",
  },
];

const VIBES = [
  "technical, bold, editorial",
  "warm, friendly, calm",
  "luxury, editorial, premium",
  "playful, bright, modern",
  "institutional, trustworthy, clean",
];

interface DemoResponse {
  tool?: string;
  ok?: boolean;
  data?: unknown;
  error?: { message?: string };
  meta?: { cached?: boolean; latency_ms?: number; reprompt?: RepromptMeta; demo?: { calls_remaining_today?: number } };
}

const FIELD =
  "mt-1.5 w-full rounded-control border border-line/50 bg-background/60 px-3 py-2.5 text-sm text-ink outline-none focus:border-accent";

/**
 * The keyless demo. With `only`, it is a single embedded tool (the free
 * generator pages); without it, the demo page's tabbed tour of every tool.
 */
export function LiveDemo({ only }: { only?: DemoTool } = {}) {
  const [tool, setTool] = useState<DemoTool>(only ?? "audit_page");
  const [vibe, setVibe] = useState(VIBES[0]);
  const [industry, setIndustry] = useState("developer tools");
  const [brand, setBrand] = useState("Northwind");
  const [headline, setHeadline] = useState("Ship invoices in one click");
  const [cta, setCta] = useState("Start free");
  const [url, setUrl] = useState("https://example.com");
  const [view, setView] = useState<"preview" | "json">("preview");
  // The drawing the logo review on screen is about: one a visitor pasted in
  // their agent's place, or the example first draft. Null while only the brief shows.
  const [reviewed, setReviewed] = useState<SubmittedMark | null>(null);
  const [loading, setLoading] = useState(false);
  const [responses, setResponses] = useState<Partial<Record<DemoTool, DemoResponse>>>({});
  const [error, setError] = useState<string | null>(null);
  const response = responses[tool] ?? null;

  function body(mark: string | undefined = reviewed?.svg): Record<string, unknown> {
    switch (tool) {
      case "pick_fonts":
        return { vibe, industry, use_case: "landing", count: 1 };
      case "pick_colors":
        return { brand, mood: vibe, industry, scheme: "dark", count: 1 };
      case "design_logo":
        return { brand, industry, vibe, scheme: "light", ...(mark?.trim() ? { mark_svg: mark.trim() } : {}) };
      case "make_creatives":
        return {
          product: brand,
          headline,
          cta,
          vibe,
          industry,
          scheme: "dark",
          formats: ["og", "instagram_square", "instagram_story", "display_mrec"],
        };
      case "audit_page":
        return { url, goal: "signup" };
    }
  }

  // Load the exact Google Fonts URLs the result returns, so previews render in
  // the real faces and weights.
  const fontUrls = (() => {
    const data = response?.data as Record<string, unknown> | undefined;
    if (!data) return [];
    if (tool === "pick_fonts") {
      const pair = (data as { pairs?: { heading: { google_fonts_url: string }; body: { google_fonts_url: string } }[] }).pairs?.[0];
      return pair ? [pair.heading.google_fonts_url, pair.body.google_fonts_url] : [];
    }
    if (tool === "design_logo") {
      const kit = (data as LogoData).kit;
      return kit ? [kit.font.google_fonts_url] : [];
    }
    if (tool === "make_creatives") {
      const font = (data as { brand?: { font?: { google_fonts_url: string } } }).brand?.font;
      return font ? [font.google_fonts_url] : [];
    }
    return [];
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
  async function run(event?: React.FormEvent, draft?: SubmittedMark) {
    event?.preventDefault();
    if (loading) return;
    const called = tool;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/demo/${called}`, {
        method: "POST",
        signal: AbortSignal.timeout(25000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body(draft?.svg ?? "")),
      });
      const payload = (await res.json()) as DemoResponse;
      if (!res.ok || !payload?.ok || payload.tool !== called || !payload.data) {
        setError(payload?.error?.message || "No usable result came back. Check the input and try again.");
      } else {
        setResponses((current) => ({ ...current, [called]: payload }));
        if (called === "design_logo") setReviewed(draft ?? null);
        setView("preview");
      }
    } catch (cause) {
      setError(cause instanceof Error && cause.name === "TimeoutError"
        ? "The request timed out. No result was confirmed."
        : "Could not read a demo result. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  const curl = `curl ${ORIGIN}/api/v1/${tool} \\
  -H "Authorization: Bearer $TACT_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(body()).replace(/'/g, "'\\''")}'`;
  const active = TABS.find((tab) => tab.tool === tool)!;
  // A drawing the logo coach could not take (not SVG, too long) is reported
  // above the brief, so the brief and the paste box stay on screen.
  const keepResult = Boolean(error && response && tool === "design_logo");

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Demo tool" className={`flex flex-wrap gap-2 ${only ? "hidden" : ""}`}>
        {TABS.map((tab) => (
          <button
            key={tab.tool}
            type="button"
            disabled={loading}
            role="tab"
            aria-selected={tool === tab.tool}
            onClick={() => {
              setTool(tab.tool);
              setError(null);
            }}
            className={`min-h-10 rounded-full border px-4 text-sm transition ${
              tool === tab.tool ? "border-accent bg-accent text-accent-ink" : "border-line/50 text-muted hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <form method="post" onSubmit={run} className="card space-y-3 p-5">
          <p className="eyebrow">Live call: {tool}</p>
          <p className="text-sm leading-relaxed text-muted">{active.blurb} Deterministic demo. No AI agent is connected here.</p>

          {tool === "audit_page" ? (
            <label className="block">
              <span className="eyebrow">Page URL</span>
              <input type="text" inputMode="url" autoComplete="url" autoCapitalize="off" required placeholder="example.com" value={url} onChange={(e) => setUrl(e.target.value)} className={FIELD} spellCheck={false} />
            </label>
          ) : (
            <>
              {tool !== "pick_fonts" ? (
                <label className="block">
                  <span className="eyebrow">{tool === "make_creatives" ? "Product" : "Brand"}</span>
                  <input required maxLength={40} value={brand} onChange={(e) => setBrand(e.target.value)} className={FIELD} />
                </label>
              ) : null}
              {tool === "make_creatives" ? (
                <>
                  <label className="block">
                    <span className="eyebrow">Headline</span>
                    <input required minLength={3} maxLength={90} value={headline} onChange={(e) => setHeadline(e.target.value)} className={FIELD} />
                  </label>
                  <label className="block">
                    <span className="eyebrow">Button</span>
                    <input required minLength={2} maxLength={24} value={cta} onChange={(e) => setCta(e.target.value)} className={FIELD} />
                  </label>
                </>
              ) : null}
              <label className="block">
                <span className="eyebrow">Brand vibe</span>
                <select value={vibe} onChange={(e) => setVibe(e.target.value)} className={FIELD}>
                  {VIBES.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="eyebrow">Industry</span>
                <input maxLength={60} value={industry} onChange={(e) => setIndustry(e.target.value)} className={FIELD} />
              </label>
            </>
          )}

          <button type="submit" disabled={loading} className="btn-primary w-full disabled:opacity-60">
            {loading ? "Running…" : (active.action ?? `Run ${active.label.toLowerCase()}`)}
          </button>
          <p role="status" className="text-sm leading-relaxed text-muted">
            {loading ? "Waiting for a response…" : error ? "No new result. See the error below."
              : response ? (response.meta?.cached ? "Cached result ready below." : "Result ready below.") : "Nothing sent yet."}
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
                {response?.meta?.cached ? <span>Cache hit</span> : null}
                {typeof response?.meta?.latency_ms === "number" ? <span>{response.meta.latency_ms} ms</span> : null}
                {typeof response?.meta?.demo?.calls_remaining_today === "number" ? (
                  <span className="hidden sm:inline">{response.meta.demo.calls_remaining_today} left today</span>
                ) : null}
              </span>
              {response ? <CopyButton value={JSON.stringify(response.data, null, 2)} label="Copy JSON" /> : null}
            </div>
          </div>

          <div className="min-h-[380px] p-4">

            {error && keepResult ? (
              <p role="alert" className="mb-3 rounded-control border border-danger/40 px-3 py-2 text-xs leading-relaxed text-danger">
                {error}
              </p>
            ) : null}
            {error && !keepResult ? (
              <div className="flex min-h-[340px] items-center justify-center px-6 text-center">
                <p role="alert" className="max-w-sm text-sm leading-relaxed text-danger">
                  {error}
                </p>
              </div>
            ) : !response ? (
              <div className="flex min-h-[340px] flex-col items-center justify-center gap-3 text-center">
                <span className="grid h-10 w-10 grid-cols-2 gap-1" aria-hidden="true">
                  <span className="rounded-sm bg-accent/70" />
                  <span className="rounded-sm bg-accent/25" />
                  <span className="rounded-sm bg-accent/25" />
                  <span className="rounded-sm bg-accent/70" />
                </span>
                <p className="text-sm text-muted">Run the demo to inspect the result.</p>
              </div>
            ) : view === "json" ? (
              <pre tabIndex={0} className="max-h-[520px] overflow-auto rounded-control bg-background/80 p-4 font-mono text-[11.5px] leading-relaxed text-ink/85">
                {JSON.stringify(response.data, null, 2)}
              </pre>
            ) : tool === "pick_fonts" ? (
              <FontsResult data={response.data as FontsData} />
            ) : tool === "pick_colors" ? (
              <ColorsResult data={response.data as ColorsData} />
            ) : tool === "design_logo" ? (
              <LogoResult data={response.data as LogoData} brand={brand} busy={loading} submitted={reviewed} onReview={(draft) => void run(undefined, draft)} />
            ) : tool === "make_creatives" ? (
              <CreativesResult data={response.data as CreativesData} />
            ) : (
              <AuditResult data={response.data as AuditData} reprompt={response.meta?.reprompt} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
