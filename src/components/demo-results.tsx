"use client";

import { useState } from "react";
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
  brief?: {
    name_notes: string[];
    directions: { id: string; title: string; idea: string }[];
    avoid: string[];
    construction: { view_box: string; stroke_px: number; corner_radius_px: number; colors: { mark: string; ink: string; paper: string } };
  };
  review?: { passes: boolean; score: number; checks: { id: string; rule: string; ok: boolean; detail: string }[] } | null;
  concepts?: {
    id: string;
    name: string;
    kind?: string;
    rationale: string;
    colors: { primary: string; paper: string; ink: string };
    contrast: { mark_on_paper: number };
    font: { family: string; google_fonts_url: string };
    svg: { mark: string; horizontal: string; stacked: string; app_icon: string; favicon: string; mono: string };
  }[];
  recommendation?: { concept_id: string };
}

/**
 * Two marks a visitor can send in place of an agent: one drawn to the brief,
 * one with the faults agents usually make, so the gates have something to catch.
 */
function sampleMarks(mark: string) {
  return {
    clean: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M8 56V32a24 24 0 0 1 24-24h24v16H32a8 8 0 0 0-8 8v24z" fill="${mark}"/><rect x="40" y="40" width="16" height="16" fill="${mark}"/></svg>`,
    flawed: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 64"><defs><linearGradient id="g"><stop offset="0" stop-color="#ff7a59"/><stop offset="1" stop-color="#7a5cff"/></linearGradient></defs><circle cx="24" cy="24" r="14" fill="none" stroke="url(#g)" stroke-width="1"/><text x="46" y="30" font-family="Arial" font-size="18" fill="#bbbbbb">logo</text></svg>`,
  };
}

function LogoCoach({ data, busy, onReview }: { data: LogoData; busy?: boolean; onReview?: (mark: string) => void }) {
  const brief = data.brief;
  const [draft, setDraft] = useState("");
  if (!brief) return null;
  const samples = sampleMarks(brief.construction.colors.mark);
  const review = data.review;
  const failed = review ? review.checks.filter((check) => !check.ok).length : 0;
  return (
    <div className="overflow-hidden rounded-card border border-line/40">
      <div className="grid gap-px bg-line/30 md:grid-cols-2">
        <div className="bg-surface/60 p-4">
          <h3 className="text-sm text-ink">What Tact tells your agent to draw</h3>
          <ol className="mt-3 space-y-3">
            {brief.directions.map((direction) => (
              <li key={direction.id}>
                <p className="text-xs text-ink">{direction.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">{direction.idea}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className="bg-surface/60 p-4">
          <h3 className="text-sm text-ink">About the name</h3>
          <ul className="mt-3 space-y-1.5">
            {brief.name_notes.slice(0, 3).map((note) => (
              <li key={note} className="text-xs leading-relaxed text-muted">
                {note}
              </li>
            ))}
          </ul>
          <h3 className="mt-4 text-sm text-ink">What it rules out</h3>
          <ul className="mt-2 space-y-1.5">
            {brief.avoid.slice(0, 3).map((item) => (
              <li key={item} className="text-xs leading-relaxed text-muted">
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
      {onReview ? (
        <div className="border-t border-line/30 bg-background/40 p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="max-w-[52ch]">
              <h3 className="text-sm text-ink">Then it checks what the agent drew</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Paste a mark as SVG, or send one of these two in your agent&rsquo;s place. Tact measures it against nine gates and
                builds the logo files around it.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" disabled={busy} onClick={() => onReview(samples.clean)} className="rounded-full border border-line/50 px-3 py-1.5 text-xs text-ink transition hover:border-accent disabled:opacity-50">
                Send a clean mark
              </button>
              <button type="button" disabled={busy} onClick={() => onReview(samples.flawed)} className="rounded-full border border-line/50 px-3 py-1.5 text-xs text-ink transition hover:border-accent disabled:opacity-50">
                Send a flawed mark
              </button>
            </div>
          </div>
          <form
            className="mt-3 flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              if (draft.trim()) onReview(draft);
            }}
          >
            <label className="sr-only" htmlFor="logo-mark-svg">
              Your mark as SVG
            </label>
            <textarea
              id="logo-mark-svg"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              rows={2}
              spellCheck={false}
              placeholder={'<svg viewBox="0 0 64 64">…</svg>'}
              className="min-h-[44px] flex-1 rounded-control border border-line/50 bg-background/60 px-3 py-2 font-mono text-[11px] text-ink outline-none focus:border-accent"
            />
            <button type="submit" disabled={busy || draft.trim().length < 20} className="rounded-control border border-accent px-4 py-2 text-sm text-accent transition hover:bg-accent hover:text-accent-ink disabled:opacity-40">
              Check my mark
            </button>
          </form>
          {review ? (
            <div className="mt-4" aria-live="polite">
              <p className="text-sm text-ink">
                {review.passes ? `Passes all ${review.checks.length} gates.` : `${failed} of ${review.checks.length} gates need a fix before a person sees this.`}
              </p>
              <ul className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
                {review.checks.map((check) => (
                  <li key={check.id} className="flex gap-2 text-xs leading-relaxed">
                    <span className={`mt-px shrink-0 font-mono text-[10px] uppercase tracking-wide ${check.ok ? "text-success" : "text-danger"}`}>{check.ok ? "Pass" : "Fix"}</span>
                    <span className={check.ok ? "text-muted" : "text-ink"}>{check.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function LogoResult({ data, brand, busy, onReview }: { data: LogoData; brand: string; busy?: boolean; onReview?: (mark: string) => void }) {
  const concepts = data.concepts ?? [];
  const [chosen, setChosen] = useState(0);
  const concept = concepts[Math.min(chosen, concepts.length - 1)];
  if (!concept) return null;
  const slug = brand.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "logo";
  const { paper, ink, primary } = concept.colors;
  return (
    <div className="space-y-3">
      <LogoCoach data={data} busy={busy} onReview={onReview} />
      <p className="pt-1 text-xs text-muted">
        {concept.kind === "custom" ? "The files Tact built around the mark it was sent:" : "Tact\u2019s own starting points, for the agent to react to:"}
      </p>
      {/* The chosen concept as a brand sheet: lockup, icon, one-colour and reversed. */}
      <div className="overflow-hidden rounded-card border border-line/40">
        <div className="grid gap-px bg-line/30 sm:grid-cols-3">
          <div className="flex min-h-[190px] items-center justify-center p-8 sm:col-span-2" style={{ background: paper }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG, not a static asset */}
            <img src={svgDataUrl(concept.svg.horizontal)} alt={`${concept.name} for ${brand}`} className="max-h-24 max-w-full" />
          </div>
          <div className="flex min-h-[190px] items-center justify-center p-6" style={{ background: primary }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
            <img src={svgDataUrl(concept.svg.app_icon)} alt="App icon" className="h-28 w-28 rounded-[22%] shadow-[0_10px_30px_rgba(0,0,0,0.25)] ring-1 ring-white/20" />
          </div>
          <div className="flex min-h-[110px] items-center justify-center p-5" style={{ background: ink }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
            <img src={svgDataUrl(concept.svg.mono.split(ink).join(paper))} alt="Mark reversed on the dark colour" className="h-14 w-14" />
          </div>
          <div className="flex min-h-[110px] items-center justify-center p-5" style={{ background: paper }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
            <img src={svgDataUrl(concept.svg.mono)} alt="Mark in one colour" className="h-14 w-14" />
          </div>
          <div className="flex min-h-[110px] items-center justify-center bg-surface p-5">
            {/* A browser tab, to judge the favicon at its real size. */}
            <div className="flex w-full max-w-[190px] items-center gap-2 rounded-t-lg border border-b-0 border-line/50 bg-background px-3 py-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
              <img src={svgDataUrl(concept.svg.favicon)} alt="Favicon at 16 pixels" className="h-4 w-4" />
              <span className="truncate text-xs text-ink">{brand}</span>
              <span className="ml-auto text-xs text-muted" aria-hidden="true">
                ×
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 bg-surface/60 px-4 py-3">
          <div className="min-w-0 max-w-[60ch]">
            <p className="text-sm text-ink">
              {concept.name}
              {data.recommendation?.concept_id === concept.id ? (
                <span className="ml-2 rounded-full border border-accent/50 px-2 py-0.5 text-[11px] text-accent">{concept.kind === "custom" ? "Your mark" : "Start here"}</span>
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
      </div>
      {concepts.length > 1 ? (
        <div role="group" aria-label="Logo concepts" className="grid gap-2 sm:grid-cols-3">
          {concepts.map((option, index) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={index === chosen}
              onClick={() => setChosen(index)}
              className={`flex h-20 items-center justify-center rounded-control border p-3 transition ${
                index === chosen ? "border-accent ring-1 ring-accent" : "border-line/40 hover:border-line"
              }`}
              style={{ background: option.colors.paper }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
              <img src={svgDataUrl(option.svg.horizontal)} alt={option.name} className="max-h-10 max-w-full" />
            </button>
          ))}
        </div>
      ) : null}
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
