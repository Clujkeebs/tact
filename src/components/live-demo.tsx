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
} from "./demo-results";

import type { DemoTool } from "@/lib/demo-tools";

const TABS: { tool: DemoTool; label: string; blurb: string }[] = [
  { tool: "design_logo", label: "Logo", blurb: "A logo brief for your agent, a check of the mark it draws, and the files built around it." },
  { tool: "make_creatives", label: "Creatives", blurb: "Social and ad images at each placement's exact size." },
  { tool: "pick_fonts", label: "Fonts", blurb: "A Google Fonts pairing and type scale." },
  { tool: "pick_colors", label: "Colour", blurb: "A WCAG-checked palette with roles." },
  { tool: "audit_page", label: "Audit", blurb: "Score a live page and get the next prompt." },
];

const VIBES = [
  "technical, bold, editorial",
  "warm, friendly, calm",
  "luxury, editorial, premium",
  "playful, bright, modern",
  "institutional, trustworthy, clean",
];

interface DemoResponse {
  ok?: boolean;
  data?: unknown;
  error?: { message?: string };
  meta?: { cached?: boolean; latency_ms?: number; reprompt?: RepromptMeta; demo?: { calls_remaining_today?: number } };
}

const FIELD =
  "mt-1.5 w-full rounded-control border border-line/50 bg-background/60 px-3 py-2.5 text-sm text-ink outline-none focus:border-accent";

/**
 * The keyless live demo. With `only`, it is a single embedded tool (the free
 * generator pages); without it, the homepage's tabbed tour of every tool.
 */
export function LiveDemo({ only }: { only?: DemoTool } = {}) {
  const [tool, setTool] = useState<DemoTool>(only ?? "design_logo");
  const [vibe, setVibe] = useState(VIBES[0]);
  const [industry, setIndustry] = useState("developer tools");
  const [brand, setBrand] = useState("Northwind");
  const [headline, setHeadline] = useState("Ship invoices in one click");
  const [cta, setCta] = useState("Start free");
  const [url, setUrl] = useState("https://example.com");
  const [view, setView] = useState<"preview" | "json">("preview");
  // The mark a visitor (standing in for their agent) sends back for review.
  const [markSvg, setMarkSvg] = useState("");
  const [loading, setLoading] = useState(false);
  const [responses, setResponses] = useState<Partial<Record<DemoTool, DemoResponse>>>({});
  const [error, setError] = useState<string | null>(null);
  const response = responses[tool] ?? null;

  function body(mark: string = markSvg): Record<string, unknown> {
    switch (tool) {
      case "pick_fonts":
        return { vibe, industry, use_case: "landing", count: 1 };
      case "pick_colors":
        return { brand, mood: vibe, industry, scheme: "dark", count: 1 };
      case "design_logo":
        return { brand, industry, vibe, scheme: "light", count: 3, ...(mark.trim() ? { mark_svg: mark.trim() } : {}) };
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
    if (tool === "design_logo") return ((data as LogoData).concepts ?? []).slice(0, 1).map((concept) => concept.font.google_fonts_url);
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

  // The homepage tour opens on a real result instead of an empty frame. The
  // default call is cached server-side, so repeat visits cost nothing.
  useEffect(() => {
    if (only) return;
    void run();
    // Mount-only by design: later changes come from the visitor pressing Run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(event?: React.FormEvent, mark?: string) {
    event?.preventDefault();
    if (mark !== undefined) setMarkSvg(mark);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/demo/${tool}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body(mark)),
      });
      const payload = (await res.json()) as DemoResponse;
      if (!res.ok) {
        setError(payload.error?.message ?? "The demo is unavailable right now.");
      } else {
        setResponses((current) => ({ ...current, [tool]: payload }));
        setView("preview");
      }
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  }

  const curl = `curl https://YOUR-TACT-ORIGIN/api/v1/${tool} \\
  -H "Authorization: Bearer $TACT_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(body()).replace(/'/g, "'\\''")}'`;
  const active = TABS.find((tab) => tab.tool === tool)!;

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Demo tool" className={`flex flex-wrap gap-2 ${only ? "hidden" : ""}`}>
        {TABS.map((tab) => (
          <button
            key={tab.tool}
            type="button"
            role="tab"
            aria-selected={tool === tab.tool}
            onClick={() => {
              setTool(tab.tool);
              setError(null);
            }}
            className={`rounded-full border px-4 py-2 text-sm transition ${
              tool === tab.tool ? "border-accent bg-accent text-accent-ink" : "border-line/50 text-muted hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <form onSubmit={run} className="card space-y-3 p-5">
          <p className="eyebrow">Live call · {tool}</p>
          <p className="text-sm leading-relaxed text-muted">{active.blurb} Same handler and schema as the paid API; no key needed.</p>

          {tool === "audit_page" ? (
            <label className="block">
              <span className="eyebrow">Page URL</span>
              <input type="url" required value={url} onChange={(e) => setUrl(e.target.value)} className={FIELD} spellCheck={false} />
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
            {loading ? "Running…" : `Run ${active.label.toLowerCase()}`}
          </button>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wide text-muted">POST /api/demo/{tool}</span>
            <CopyButton value={curl} label="Copy curl" />
          </div>
        </form>

        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line/40 px-4 py-2.5">
            <div role="group" aria-label="Response view" className="flex items-center gap-1">
              {(["preview", "json"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={view === option}
                  onClick={() => setView(option)}
                  className={`rounded-control px-2.5 py-1 text-xs capitalize transition ${
                    view === option ? "bg-elevated text-ink" : "text-muted hover:text-ink"
                  }`}
                >
                  {option === "json" ? "JSON" : "Preview"}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 whitespace-nowrap font-mono text-[10px] uppercase tracking-wide text-muted">
              {response?.meta?.cached ? <span>cache hit</span> : null}
              {typeof response?.meta?.latency_ms === "number" ? <span>{response.meta.latency_ms}ms</span> : null}
              {typeof response?.meta?.demo?.calls_remaining_today === "number" ? (
                <span className="hidden sm:inline">{response.meta.demo.calls_remaining_today} left today</span>
              ) : null}
              {response ? <CopyButton value={JSON.stringify(response.data, null, 2)} label="Copy JSON" /> : null}
            </div>
          </div>

          <div className="min-h-[380px] p-4">
            <p role="status" aria-live="polite" className="sr-only">
              {loading ? "Running the demo call…" : response ? "Demo result updated." : ""}
            </p>
            {error ? (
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
                <p className="text-sm text-muted">Run a call to see the exact response your agent gets.</p>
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
              <LogoResult data={response.data as LogoData} brand={brand} busy={loading} onReview={(mark) => void run(undefined, mark)} />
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
