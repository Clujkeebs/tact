"use client";

import { useEffect, useRef, useState } from "react";
import { CopyButton } from "./copy-button";

type DemoTool = "pick_fonts" | "pick_colors";

interface FontFamily {
  family: string;
  stack: string;
  google_fonts_url: string;
  category: string;
}

interface FontPair {
  id: string;
  heading: FontFamily;
  body: FontFamily;
  scale: { name: string; size: string; line_height: string; weight: number }[];
  rationale: string;
}

interface Palette {
  id: string;
  name: string;
  roles: Record<string, string>;
  contrast: { pair: string; ratio: number; level: string }[];
  wcag: { aa_text: boolean; worst_ratio: number };
  rationale: string;
}

interface DemoResponse {
  ok?: boolean;
  data?: { pairs?: FontPair[]; palettes?: Palette[] };
  error?: { message?: string };
  meta?: { cached?: boolean; latency_ms?: number };
}

const VIBES = [
  "technical, bold, editorial",
  "warm, friendly, calm",
  "luxury, editorial, premium",
  "playful, bright, modern",
  "institutional, trustworthy, clean",
];

const PALETTE_ROLES = ["background", "surface", "accent", "secondary", "text", "textMuted"] as const;

export function LiveDemo() {
  const [tool, setTool] = useState<DemoTool>("pick_fonts");
  const [vibe, setVibe] = useState(VIBES[0]);
  const [industry, setIndustry] = useState("developer tools");
  const [view, setView] = useState<"preview" | "json">("preview");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<DemoResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fontLink = useRef<HTMLLinkElement | null>(null);

  const pair = response?.data?.pairs?.[0];
  const palette = response?.data?.palettes?.[0];

  useEffect(() => {
    if (!pair?.heading.google_fonts_url) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `${pair.heading.google_fonts_url}&family=${encodeURIComponent(
      pair.body.family.replace(/ /g, "+"),
    )}:wght@400;600`;
    link.dataset.tasteDemo = "fonts";
    document.head.appendChild(link);
    if (fontLink.current) fontLink.current.remove();
    fontLink.current = link;
    return () => {
      link.remove();
    };
  }, [pair?.heading.google_fonts_url, pair?.body.family]);

  async function run() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/demo/${tool}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          tool === "pick_fonts"
            ? { vibe, industry, use_case: "landing", count: 1 }
            : { brand: "Demo", mood: vibe, industry, scheme: "dark", count: 1 },
        ),
      });
      const payload = (await res.json()) as DemoResponse;
      if (!res.ok) {
        setError(payload.error?.message ?? "The demo is unavailable right now.");
        setResponse(null);
      } else {
        setResponse(payload);
        setView("preview");
      }
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
      <div className="card p-5">
        <p className="eyebrow">Live call</p>
        <h3 className="mt-2 font-heading text-xl font-semibold tracking-tight">Try the real thing</h3>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          No key needed. This runs the same code path paying customers hit, rate-limited per IP.
        </p>

        <div className="mt-5 space-y-3">
          <div className="grid grid-cols-2 gap-2 rounded-full border border-line/40 p-1">
            <button
              type="button"
              onClick={() => setTool("pick_fonts")}
              className={`rounded-full px-3 py-1.5 font-mono text-[11px] uppercase tracking-wide transition ${
                tool === "pick_fonts" ? "bg-accent text-accent-ink" : "text-muted hover:text-ink"
              }`}
            >
              pick_fonts
            </button>
            <button
              type="button"
              onClick={() => setTool("pick_colors")}
              className={`rounded-full px-3 py-1.5 font-mono text-[11px] uppercase tracking-wide transition ${
                tool === "pick_colors" ? "bg-accent text-accent-ink" : "text-muted hover:text-ink"
              }`}
            >
              pick_colors
            </button>
          </div>

          <label className="block">
            <span className="eyebrow">Brand vibe</span>
            <select
              value={vibe}
              onChange={(event) => setVibe(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-line/50 bg-background/60 px-3 py-2.5 text-sm text-ink outline-none focus:border-accent"
            >
              {VIBES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="eyebrow">Industry</span>
            <input
              value={industry}
              onChange={(event) => setIndustry(event.target.value)}
              maxLength={60}
              className="mt-1.5 w-full rounded-lg border border-line/50 bg-background/60 px-3 py-2.5 text-sm text-ink outline-none focus:border-accent"
            />
          </label>

          <button type="button" onClick={run} disabled={loading} className="btn-primary w-full disabled:opacity-60">
            {loading ? "Running…" : `Run ${tool}`}
          </button>
          <p className="text-center font-mono text-[10px] uppercase tracking-wide text-muted">
            POST /api/demo/{tool}
          </p>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-line/40 px-4 py-2.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setView("preview")}
              className={`rounded-md px-2.5 py-1 text-xs transition ${
                view === "preview" ? "bg-elevated text-ink" : "text-muted hover:text-ink"
              }`}
            >
              Preview
            </button>
            <button
              type="button"
              onClick={() => setView("json")}
              className={`rounded-md px-2.5 py-1 text-xs transition ${
                view === "json" ? "bg-elevated text-ink" : "text-muted hover:text-ink"
              }`}
            >
              JSON
            </button>
          </div>
          <div className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-wide text-muted">
            {response?.meta?.cached ? <span>cache hit</span> : null}
            {typeof response?.meta?.latency_ms === "number" ? <span>{response.meta.latency_ms}ms</span> : null}
            {response ? <CopyButton value={JSON.stringify(response.data, null, 2)} label="Copy JSON" /> : null}
          </div>
        </div>

        <div className="min-h-[360px] p-4">
          {error ? (
            <div className="flex h-full min-h-[320px] items-center justify-center px-6 text-center">
              <p className="max-w-sm text-sm leading-relaxed text-danger">{error}</p>
            </div>
          ) : !response ? (
            <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-3 text-center">
              <span className="grid h-10 w-10 grid-cols-2 gap-1">
                <span className="rounded bg-accent/70" />
                <span className="rounded bg-accent/25" />
                <span className="rounded bg-accent/25" />
                <span className="rounded bg-accent/70" />
              </span>
              <p className="text-sm text-muted">Run a call to see the exact response your agent gets.</p>
            </div>
          ) : view === "json" ? (
            <pre tabIndex={0} className="max-h-[440px] overflow-auto rounded-lg bg-background/80 p-4 font-mono text-[11.5px] leading-relaxed text-ink/85">
              {JSON.stringify(response.data, null, 2)}
            </pre>
          ) : pair ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-line/40 bg-background/50 p-6">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                  {pair.heading.family} / {pair.body.family}
                </p>
                <p
                  className="mt-3 text-4xl leading-[1.05] tracking-tight"
                  style={{ fontFamily: pair.heading.stack, fontWeight: 500 }}
                >
                  Design that ships.
                </p>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-muted" style={{ fontFamily: pair.body.stack }}>
                  Body copy set in {pair.body.family} at 17px with a 1.65 line height. The pairing is{" "}
                  {pair.heading.category} display against a {pair.body.category} body.
                </p>
                <div className="mt-5 flex gap-2">
                  <span className="rounded-full bg-accent px-4 py-2 text-xs font-medium text-accent-ink">
                    Start free
                  </span>
                  <span className="rounded-full border border-line/60 px-4 py-2 text-xs text-ink">Read the docs</span>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-4">
                {pair.scale.slice(0, 4).map((step) => (
                  <div key={step.name} className="rounded-lg border border-line/30 bg-surface/60 px-3 py-2">
                    <p className="font-mono text-[10px] uppercase tracking-wide text-muted">{step.name}</p>
                    <p className="mt-1 font-mono text-[11px] text-ink/80">
                      {step.size.replace("clamp", "").slice(0, 16) || step.size} / {step.line_height}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-xs leading-relaxed text-muted">
                <span className="text-ink">Why:</span> {pair.rationale}
              </p>
            </div>
          ) : palette ? (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-xl border border-line/40">
                <div className="flex">
                  {PALETTE_ROLES.map((role) => (
                    <div
                      key={role}
                      className="h-24 flex-1"
                      style={{ background: palette.roles[role] }}
                      title={`${role}: ${palette.roles[role]}`}
                    />
                  ))}
                </div>
                <div
                  className="p-6"
                  style={{ background: palette.roles.background, color: palette.roles.text }}
                >
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em]" style={{ color: palette.roles.textMuted }}>
                    {palette.name}
                  </p>
                  <p className="mt-2 text-2xl tracking-tight">Accessible by default.</p>
                  <p className="mt-2 max-w-sm text-sm leading-relaxed" style={{ color: palette.roles.textMuted }}>
                    Every returned text pair passes WCAG AA. Worst ratio: {palette.wcag.worst_ratio}:1.
                  </p>
                  <span
                    className="mt-4 inline-block rounded-full px-4 py-2 text-xs font-medium"
                    style={{ background: palette.roles.accent, color: palette.roles.accentText }}
                  >
                    Primary action
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {PALETTE_ROLES.map((role) => (
                  <div key={role} className="flex items-center gap-2 rounded-lg border border-line/30 px-2.5 py-2">
                    <span
                      className="h-4 w-4 shrink-0 rounded-sm border border-line/40"
                      style={{ background: palette.roles[role] }}
                    />
                    <span className="truncate font-mono text-[10.5px] text-muted">
                      {role} {palette.roles[role]}
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-xs leading-relaxed text-muted">
                <span className="text-ink">Why:</span> {palette.rationale}
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
