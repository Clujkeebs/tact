"use client";

import { CopyButton } from "./copy-button";

/**
 * Visual renderers for the live demo. Each takes a tool's `data` exactly as the
 * API returns it. SVG from the API is shown through <img src="data:…">, which
 * renders it as an image with scripts disabled — never injected into the DOM.
 */

export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function Download({ svg, name, label = "SVG" }: { svg: string; name: string; label?: string }) {
  return (
    <a
      href={svgDataUrl(svg)}
      download={name}
      className="rounded-full border border-line/50 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide text-muted transition hover:text-ink"
    >
      {label} ↓
    </a>
  );
}

/* ------------------------------------------------------------------ fonts */

export interface FontsData {
  pairs?: {
    heading: { family: string; stack: string; category: string };
    body: { family: string; stack: string; category: string };
    scale: { name: string; size: string; line_height: string }[];
    rationale: string;
  }[];
}

export function FontsResult({ data }: { data: FontsData }) {
  const pair = data.pairs?.[0];
  if (!pair) return null;
  return (
    <div className="space-y-4">
      <div className="rounded-card border border-line/40 bg-background/50 p-6">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
          {pair.heading.family} / {pair.body.family}
        </p>
        <p className="mt-3 text-4xl leading-[1.05] tracking-tight" style={{ fontFamily: pair.heading.stack, fontWeight: 500 }}>
          Design that ships.
        </p>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-muted" style={{ fontFamily: pair.body.stack }}>
          Body copy set in {pair.body.family}. The pairing is {pair.heading.category} display against a {pair.body.category} body.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-4">
        {pair.scale.slice(0, 4).map((step) => (
          <div key={step.name} className="rounded-control border border-line/30 bg-surface/60 px-3 py-2">
            <p className="font-mono text-[10px] uppercase tracking-wide text-muted">{step.name}</p>
            <p className="mt-1 truncate font-mono text-[11px] text-ink/80">
              {step.size} / {step.line_height}
            </p>
          </div>
        ))}
      </div>
      <p className="text-xs leading-relaxed text-muted">
        <span className="text-ink">Why:</span> {pair.rationale}
      </p>
    </div>
  );
}

/* ----------------------------------------------------------------- colours */

const PALETTE_ROLES = ["background", "surface", "accent", "secondary", "text", "textMuted"] as const;

export interface ColorsData {
  palettes?: { name: string; roles: Record<string, string>; wcag: { worst_ratio: number }; rationale: string }[];
}

export function ColorsResult({ data }: { data: ColorsData }) {
  const palette = data.palettes?.[0];
  if (!palette) return null;
  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-card border border-line/40">
        <div className="flex" aria-hidden="true">
          {PALETTE_ROLES.map((role) => (
            <div key={role} className="h-20 flex-1" style={{ background: palette.roles[role] }} />
          ))}
        </div>
        <div className="p-6" style={{ background: palette.roles.background, color: palette.roles.text }}>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em]" style={{ color: palette.roles.textMuted }}>
            {palette.name}
          </p>
          <p className="mt-2 text-2xl tracking-tight">Accessible by default.</p>
          <p className="mt-2 max-w-sm text-sm leading-relaxed" style={{ color: palette.roles.textMuted }}>
            Every text pair passes WCAG AA. Worst ratio: {palette.wcag.worst_ratio}:1.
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
          <div key={role} className="flex items-center gap-2 rounded-control border border-line/30 px-2.5 py-2">
            <span className="h-4 w-4 shrink-0 rounded-sm border border-line/40" style={{ background: palette.roles[role] }} />
            <span className="truncate font-mono text-[10.5px] text-muted">
              {role} {palette.roles[role]}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- logo */

export interface LogoData {
  concepts?: {
    id: string;
    name: string;
    rationale: string;
    colors: { primary: string; paper: string; ink: string };
    contrast: { mark_on_paper: number };
    font: { family: string; google_fonts_url: string };
    svg: { mark: string; horizontal: string; stacked: string; app_icon: string; favicon: string; mono: string };
  }[];
  recommendation?: { concept_id: string };
}

export function LogoResult({ data, brand }: { data: LogoData; brand: string }) {
  const concepts = data.concepts ?? [];
  const slug = brand.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "logo";
  return (
    <div className="space-y-3">
      {concepts.map((concept) => (
        <article key={concept.id} className="overflow-hidden rounded-card border border-line/40">
          <div className="grid gap-px bg-line/30 sm:grid-cols-[minmax(0,1fr)_120px]">
            <div className="flex min-h-[120px] items-center justify-center p-5" style={{ background: concept.colors.paper }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG, not a static asset */}
              <img src={svgDataUrl(concept.svg.horizontal)} alt={`${concept.name} for ${brand}`} className="max-h-16 max-w-full" />
            </div>
            <div className="flex items-center justify-center gap-3 p-4" style={{ background: concept.colors.paper }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
              <img src={svgDataUrl(concept.svg.app_icon)} alt="App icon" className="h-14 w-14" />
              {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
              <img src={svgDataUrl(concept.svg.favicon)} alt="Favicon" className="h-5 w-5" />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 bg-surface/60 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm text-ink">
                {concept.name}
                {data.recommendation?.concept_id === concept.id ? (
                  <span className="ml-2 rounded-full border border-accent/50 px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wide text-accent">
                    recommended
                  </span>
                ) : null}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">{concept.rationale}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Download svg={concept.svg.horizontal} name={`${slug}-logo.svg`} label="Logo" />
              <Download svg={concept.svg.mark} name={`${slug}-mark.svg`} label="Mark" />
              <Download svg={concept.svg.favicon} name="favicon.svg" label="Favicon" />
              <Download svg={concept.svg.app_icon} name={`${slug}-icon-512.svg`} label="Icon" />
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

/* --------------------------------------------------------------- creatives */

export interface CreativesData {
  copy?: { headline: string; headline_variants: string[] };
  creatives?: { format: string; platform: string; width: number; height: number; file_name: string; svg: string; checks: { rule: string; ok: boolean; detail: string }[] }[];
}

export function CreativesResult({ data }: { data: CreativesData }) {
  const creatives = data.creatives ?? [];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {creatives.map((creative) => {
          const failed = creative.checks.filter((check) => !check.ok);
          return (
            <figure key={creative.format} className="overflow-hidden rounded-card border border-line/40 bg-background/50">
              <div className="flex items-center justify-center bg-elevated/40 p-3" style={{ minHeight: 140 }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
                <img
                  src={svgDataUrl(creative.svg)}
                  alt={`${creative.platform} creative`}
                  className="max-h-60 max-w-full rounded-sm shadow-sm"
                  style={{ aspectRatio: `${creative.width} / ${creative.height}` }}
                />
              </div>
              <figcaption className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="min-w-0">
                  <span className="block truncate text-xs text-ink">{creative.platform}</span>
                  <span className={`font-mono text-[10px] ${failed.length ? "text-warning" : "text-muted"}`}>
                    {creative.width}×{creative.height} · {failed.length ? `${failed.length} check${failed.length > 1 ? "s" : ""} to fix` : "all checks pass"}
                  </span>
                </span>
                <Download svg={creative.svg} name={creative.file_name} />
              </figcaption>
            </figure>
          );
        })}
      </div>
      {data.copy?.headline_variants?.length ? (
        <div className="rounded-control border border-line/30 px-3 py-2.5">
          <p className="eyebrow">Headline variants to test</p>
          <ul className="mt-1.5 space-y-1 text-xs text-muted">
            {data.copy.headline_variants.map((variant) => (
              <li key={variant}>“{variant}”</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------- audit */

export interface AuditData {
  grade?: string;
  scores?: Record<string, number>;
  findings?: { id: string; severity: string; title: string; fix: string }[];
  priorities?: { finding_id: string }[];
  source?: { value: string; ttfb_ms: number | null };
}

export interface RepromptMeta {
  status: string;
  summary: string;
  prompt: string;
}

const CATEGORIES = ["hierarchy", "cta", "trust", "clarity", "mobile", "speed"] as const;

function Ring({ value, grade }: { value: number; grade: string }) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg viewBox="0 0 100 100" className="h-28 w-28" role="img" aria-label={`Score ${value} of 100, grade ${grade}`}>
      <circle cx="50" cy="50" r={radius} fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="8" />
      <circle
        cx="50"
        cy="50"
        r={radius}
        fill="none"
        stroke="var(--color-accent)"
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={`${(value / 100) * circumference} ${circumference}`}
        transform="rotate(-90 50 50)"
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

export function AuditResult({ data, reprompt }: { data: AuditData; reprompt?: RepromptMeta }) {
  const overall = Math.round(data.scores?.overall ?? 0);
  const ranked = new Map((data.priorities ?? []).map((item, index) => [item.finding_id, index]));
  const findings = [...(data.findings ?? [])].sort((a, b) => (ranked.get(a.id) ?? 99) - (ranked.get(b.id) ?? 99)).slice(0, 5);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-6 rounded-card border border-line/40 bg-background/50 p-5">
        <div className="text-ink">
          <Ring value={overall} grade={data.grade ?? "?"} />
        </div>
        <div className="grid flex-1 gap-2 sm:grid-cols-2">
          {CATEGORIES.map((category) => {
            const score = Math.round(data.scores?.[category] ?? 0);
            return (
              <div key={category}>
                <div className="flex justify-between font-mono text-[10px] uppercase tracking-wide text-muted">
                  <span>{category}</span>
                  <span className="text-ink">{score}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line/30">
                  <div className={`h-full rounded-full ${score < 60 ? "bg-warning" : "bg-accent"}`} style={{ width: `${score}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {findings.length > 0 ? (
        <ol className="space-y-2">
          {findings.map((finding, index) => (
            <li key={finding.id} className="rounded-control border border-line/30 px-3 py-2.5 text-sm">
              <p className="text-ink">
                <span className="mr-2 font-mono text-[10px] text-muted">{index + 1}</span>
                {finding.title}
                <span className="ml-2 font-mono text-[10px] uppercase tracking-wide text-warning">{finding.severity}</span>
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted">{finding.fix}</p>
            </li>
          ))}
        </ol>
      ) : null}
      {reprompt ? (
        <div className="overflow-hidden rounded-card border border-accent/40">
          <div className="flex items-center justify-between gap-3 border-b border-line/30 bg-accent/10 px-3 py-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
              meta.reprompt · {reprompt.status.replace("_", " ")}
            </span>
            <CopyButton value={reprompt.prompt} label="Copy next prompt" />
          </div>
          <p className="px-3 py-2.5 text-xs leading-relaxed text-muted">{reprompt.summary}</p>
        </div>
      ) : null}
    </div>
  );
}
