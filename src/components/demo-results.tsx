"use client";

import { useState } from "react";
import type { FontSpecimen, SpecimenLine } from "@/lib/demo-tools";

/**
 * Visual renderers for the demo. Each takes a tool's `data` exactly as the API
 * returns it, whether it came from a call or from the saved first results. SVG
 * from the API is shown through <img src="data:…">, which renders it as an
 * image with scripts disabled. It is never injected into the DOM. The page
 * audit has its own component, audit-regrade.tsx.
 */

export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function Download({ svg, name, label = "SVG" }: { svg: string; name: string; label?: string }) {
  return (
    <a
      href={svgDataUrl(svg)}
      download={name}
      aria-label={`Download ${label}`}
      className="inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full border border-line/50 px-3.5 text-xs text-muted transition hover:border-ink/40 hover:text-ink"
    >
      {label === "SVG" ? "Download SVG" : label}
    </a>
  );
}

/* ------------------------------------------------------------------ fonts */

export interface FontsData {
  pairs?: {
    heading: { family: string; stack: string; category: string; weights?: number[] };
    body: { family: string; stack: string; category: string };
    scale: { name: string; size: string; line_height: string; weight?: number }[];
    rationale: string;
  }[];
}

/** A fluid size in words: its smallest and largest step. A fixed size is shown as it is. The JSON view has the full clamp. */
function sizeRange(size: string): string {
  const fluid = /^clamp\(\s*([^,]+),.*,\s*([^,]+?)\s*\)$/.exec(size);
  return fluid ? `${fluid[1]} to ${fluid[2]}` : size;
}

/** One line of the saved specimen, drawn from the face's own outlines. */
function Specimen({ line, className }: { line: SpecimenLine; className: string }) {
  return (
    <svg
      viewBox={`0 -800 ${line.width} 1050`}
      preserveAspectRatio="xMinYMid meet"
      role="img"
      aria-label={`${line.text} Set in ${line.family} ${line.weight}.`}
      fill="currentColor"
      className={className}
    >
      {line.glyphs.map((glyph, index) => (
        <path key={index} d={glyph.d} transform={glyph.x ? `translate(${glyph.x} 0)` : undefined} />
      ))}
    </svg>
  );
}

/**
 * `loaded` says the pair's web fonts are on the page, which is only true after
 * a visitor ran the tool. A saved result shows `specimen` instead: the real
 * letterforms as outlines, with nothing fetched. With neither, the pair is
 * named and not drawn, so a fallback font never passes for the real face.
 */
export function FontsResult({
  data,
  loaded = true,
  specimen,
  action = "Run fonts",
}: {
  data: FontsData;
  loaded?: boolean;
  specimen?: FontSpecimen | null;
  /** The name of the button that runs the tool, for the line that says how to load the fonts. */
  action?: string;
}) {
  const pair = data.pairs?.[0];
  if (!pair) return null;
  // The headline is set at the weight the scale gives its largest step, when the face has it.
  const display = pair.scale[0]?.weight;
  const weight = display && pair.heading.weights?.includes(display) ? display : 500;
  return (
    <div className="space-y-4">
      <div className="rounded-card border border-line/40 bg-background/50 p-6">
        <p className="meta">
          {pair.heading.family} / {pair.body.family}
        </p>
        {loaded ? (
          <>
            <p className="mt-3 text-4xl leading-[1.05] tracking-tight" style={{ fontFamily: pair.heading.stack, fontWeight: weight }}>
              Design that ships.
            </p>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-muted" style={{ fontFamily: pair.body.stack }}>
              Body copy set in {pair.body.family}. The pairing is {pair.heading.category} display against a {pair.body.category} body.
            </p>
          </>
        ) : specimen ? (
          <>
            <Specimen line={specimen.heading} className="mt-3 h-11 w-full max-w-md text-ink sm:h-12" />
            <Specimen line={specimen.body} className="mt-2 h-5 w-full max-w-md text-muted" />
            <p className="mt-4 max-w-[52ch] text-xs leading-relaxed text-muted">
              These are outlines of {specimen.heading.family} {specimen.heading.weight} and {specimen.body.family}{" "}
              {specimen.body.weight}. Nothing loads from Google Fonts until you press {action}.
            </p>
          </>
        ) : (
          <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
            The pairing is {pair.heading.category} display against a {pair.body.category} body. Press {action} to load both
            faces from Google Fonts and see a sample set in them.
          </p>
        )}
      </div>
      <div className="grid gap-2 sm:grid-cols-4">
        {pair.scale.slice(0, 4).map((step) => (
          <div key={step.name} className="rounded-control border border-line/30 bg-surface/60 px-3 py-2">
            <p className="meta first-letter:uppercase">{step.name}</p>
            <p className="mt-1 text-[13px] text-ink">{sizeRange(step.size)}</p>
            <p className="text-xs text-muted">Line height {step.line_height}</p>
          </div>
        ))}
      </div>
      <p className="max-w-[58ch] text-xs leading-relaxed text-muted">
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
          <p className="text-xs" style={{ color: palette.roles.textMuted }}>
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
            <span className="h-8 w-8 shrink-0 rounded-sm border border-line/40" style={{ background: palette.roles[role] }} />
            <span className="min-w-0 text-xs leading-snug text-muted">
              <span className="block first-letter:uppercase">{role === "textMuted" ? "muted text" : role}</span>
              <span className="block select-all font-mono text-ink">{palette.roles[role]}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- logo */

export interface LogoStarter {
  id: string;
  title: string;
  why: string;
  mark_svg: string;
  horizontal: string;
  favicon: string;
}

export interface LogoData {
  starters?: LogoStarter[];
  brief?: {
    name_notes: string[];
    directions: { id: string; title: string; idea: string }[];
    avoid: string[];
    construction: { view_box: string; stroke_px: number; corner_radius_px: number; colors: { mark: string; ink: string; paper: string } };
    gates?: { id: string; rule: string }[];
  };
  review?: { passes: boolean; score: number; checks: { id: string; rule: string; ok: boolean; detail: string }[] } | null;
  kit?: {
    colors: { primary: string; paper: string; ink: string };
    font: { family: string; google_fonts_url: string };
    svg: { mark: string; horizontal: string; stacked: string; app_icon: string; favicon: string; mono: string };
  } | null;
}

/** The drawing that was sent for review, and whether it was the built-in example. */
export interface SubmittedMark {
  svg: string;
  sample: boolean;
}

/**
 * A deliberately rough draft a visitor can send in their agent's place: the
 * wrong canvas, a gradient, a hairline stroke and live text, so the gates have
 * something to catch. It fails the review, so no files are ever shown for it,
 * and it is only ever presented as a draft that needs fixing. Exported so a
 * test can hold it to that: it must never pass.
 */
export const EXAMPLE_FIRST_DRAFT =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 64"><defs><linearGradient id="g"><stop offset="0" stop-color="#ff7a59"/><stop offset="1" stop-color="#7a5cff"/></linearGradient></defs><circle cx="24" cy="24" r="14" fill="none" stroke="url(#g)" stroke-width="1"/><text x="46" y="30" font-family="Arial" font-size="18" fill="#bbbbbb">logo</text></svg>';

type Brief = NonNullable<LogoData["brief"]>;
type Review = NonNullable<LogoData["review"]>;
type Kit = NonNullable<LogoData["kit"]>;

/**
 * Why a starter looks as it does, in the form's words. The tool's note is
 * written for an agent and asks for a field by name; here the visitor either
 * filled that field in and Tact has no drawing for it, or left it empty.
 */
function starterWhy(why: string, industry?: string): string {
  return why.replace(
    /Tact could not tell what .*? does, so this says nothing about it: send `industry` for a drawing of the subject\./,
    industry
      ? `Tact has no drawing for "${industry}" yet, so this one is only the letter.`
      : "Fill in Industry and Tact looks for a drawing of the subject.",
  );
}

/** Step 1: three starters for the brand. Pick one to get every file built around it. */
function LogoStarters({
  starters,
  brand,
  industry,
  chosen,
  busy,
  onPick,
}: {
  starters: LogoStarter[];
  brand: string;
  industry?: string;
  chosen?: string;
  busy?: boolean;
  onPick?: (starter: LogoStarter) => void;
}) {
  return (
    <section className="rounded-card border border-line/40 bg-surface/60 p-4">
      <h3 className="text-sm text-ink">1. Three logos for {brand}</h3>
      <p className="mt-0.5 max-w-[58ch] text-xs leading-relaxed text-muted">
        Built from the name and the palette, each passing every gate. Pick one and Tact builds the lockups, app icon and
        favicon around it.
      </p>
      <ul className="mt-4 grid gap-3 md:grid-cols-3">
        {starters.map((starter) => {
          const picked = chosen === starter.mark_svg;
          return (
            <li
              key={starter.id}
              className={`flex flex-col rounded-card border bg-white p-3 ${picked ? "border-accent ring-1 ring-accent" : "border-line/40"}`}
            >
              <div className="flex h-28 items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
                <img src={svgDataUrl(starter.horizontal)} alt={`${starter.title}: the mark with the name ${brand}`} className="max-h-20 max-w-full" />
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs text-neutral-900">
                {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
                <img src={svgDataUrl(starter.favicon)} alt="" className="h-4 w-4" />
                <span>{starter.title}</span>
              </div>
              <p className="mt-1 flex-1 text-[11px] leading-relaxed text-neutral-600">{starterWhy(starter.why, industry)}</p>
              {onPick ? (
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={picked}
                  onClick={() => onPick(starter)}
                  className="mt-3 min-h-10 rounded-control border border-neutral-300 px-3 text-xs text-neutral-900 transition hover:border-neutral-900 disabled:opacity-50"
                >
                  {picked ? "Picked" : "Use this one"}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The brief, for an agent that draws its own mark instead of a starter. Words only. */
function LogoBrief({ brief }: { brief: Brief }) {
  return (
    <details className="group overflow-hidden rounded-card border border-line/40">
      <summary className="cursor-pointer list-none bg-surface/60 px-4 py-3">
        <span className="text-sm text-ink">Or have your agent draw its own</span>
        <span className="mt-0.5 block max-w-[58ch] text-xs leading-relaxed text-muted">
          The brief it draws from: directions for this name, what to avoid, and the grid. Open to read it.
        </span>
      </summary>
      <div className="grid gap-px border-t border-line/30 bg-line/30 md:grid-cols-2">
        <div className="bg-surface/60 p-4">
          <h4 className="text-xs text-ink">Directions to draw from</h4>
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
          <h4 className="text-xs text-ink">About the name</h4>
          <ul className="mt-3 space-y-1.5">
            {brief.name_notes.slice(0, 3).map((note) => (
              <li key={note} className="text-xs leading-relaxed text-muted">
                {note}
              </li>
            ))}
          </ul>
          <h4 className="mt-4 text-xs text-ink">What it rules out</h4>
          <ul className="mt-2 space-y-1.5">
            {brief.avoid.slice(0, 3).map((item) => (
              <li key={item} className="text-xs leading-relaxed text-muted">
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </details>
  );
}

/** A gate the review could not measure from the markup. The tool reports it as passed and says so in the detail. */
const unmeasured = (check: { ok: boolean; detail: string }) => check.ok && /^not measured\b/i.test(check.detail);

/** The review of the draft that was sent: the draft itself, then every gate with what to fix. */
function LogoReview({ review, submitted, picked, paper, gates }: { review: Review; submitted?: SubmittedMark | null; picked?: boolean; paper: string; gates?: number }) {
  const failed = review.checks.filter((check) => !check.ok).length;
  const unknown = review.checks.filter(unmeasured).length;
  const passed = review.checks.length - failed - unknown;
  const whose = submitted?.sample ? "This example draft" : picked ? "The mark you picked" : "This draft";
  // With nothing to draw, the review stops early: the remaining gates have nothing to measure.
  const tally =
    gates && review.checks.length < gates
      ? "The other gates need a shape to measure."
      : `${passed} of ${review.checks.length} gates pass${unknown ? `, ${unknown} not measured` : ""}.`;
  return (
    <div className="mt-4 grid gap-4 sm:grid-cols-[132px_minmax(0,1fr)]" aria-live="polite">
      {submitted ? (
        <figure>
          <div className="flex h-[112px] items-center justify-center rounded-control border border-line/40 p-3" style={{ background: paper }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- the draft that was sent, shown as an image so nothing in it can run */}
            <img
              src={svgDataUrl(submitted.svg)}
              alt={submitted.sample ? "The example first draft, as it was sent" : picked ? "The mark you picked" : "The draft that was sent"}
              className="max-h-full max-w-full"
            />
          </div>
          <figcaption className="mt-1.5 text-[11px] leading-relaxed text-muted">
            {submitted.sample
              ? "An example first draft, standing in for your agent’s. It is not a logo from Tact."
              : picked
                ? "The mark you picked."
                : "The draft as it was sent."}
          </figcaption>
        </figure>
      ) : null}
      <div className={submitted ? "" : "sm:col-span-2"}>
        <p className="text-sm text-ink">
          {review.passes
            ? unknown
              ? `${whose} passes ${passed} of ${review.checks.length} gates, ${unknown} not measured.`
              : `${whose} passes all ${review.checks.length} gates.`
            : `${whose} needs ${failed} ${failed === 1 ? "fix" : "fixes"} before a person sees it. ${tally}`}
        </p>
        <ul className="mt-2 space-y-2">
          {review.checks.map((check) => (
            <li key={check.id} className="flex gap-2 text-xs leading-relaxed">
              <span className={`w-8 shrink-0 font-medium ${unmeasured(check) ? "text-warning" : check.ok ? "text-success" : "text-danger"}`}>
                {unmeasured(check) ? "?" : check.ok ? "Pass" : "Fix"}
              </span>
              <span className={`max-w-[58ch] ${check.ok ? "text-muted" : "text-ink"}`}>{check.detail}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Trade two colours in a file, so the one-colour mark (and any cut-outs in it) can be shown reversed. */
function swapColors(svg: string, a: string, b: string): string {
  const hold = "\u0000";
  return svg.split(a).join(hold).split(b).join(a).split(hold).join(b);
}

/** Step 3: the files, shown only for a mark that passed. Every drawing in them is the mark that was sent. */
function LogoKit({ kit, brand }: { kit: Kit; brand: string }) {
  const slug = brand.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "logo";
  const { paper, ink, primary } = kit.colors;
  return (
    <section className="overflow-hidden rounded-card border border-line/40">
      <div className="bg-surface/60 px-4 py-3">
        <h3 className="text-sm text-ink">2. The files, built around that mark</h3>
        <p className="mt-0.5 max-w-[58ch] text-xs leading-relaxed text-muted">
          The mark you picked or sent. Tact set the name beside it in {kit.font.family} and sized it for each use.
        </p>
      </div>
      <div className="grid gap-px border-t border-line/30 bg-line/30 sm:grid-cols-3">
        <div className="flex min-h-[190px] items-center justify-center p-8 sm:col-span-2" style={{ background: paper }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG, not a static asset */}
          <img src={svgDataUrl(kit.svg.horizontal)} alt={`The mark that was sent, with the name ${brand} beside it`} className="max-h-24 max-w-full" />
        </div>
        <div className="flex min-h-[190px] items-center justify-center p-6" style={{ background: primary }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
          <img src={svgDataUrl(kit.svg.app_icon)} alt="App icon" className="h-28 w-28 rounded-[22%] shadow-[0_10px_30px_rgba(0,0,0,0.25)] ring-1 ring-white/20" />
        </div>
        <div className="flex min-h-[110px] items-center justify-center p-5" style={{ background: ink }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
          <img src={svgDataUrl(swapColors(kit.svg.mono, ink, paper))} alt="Mark reversed on the dark colour" className="h-14 w-14" />
        </div>
        <div className="flex min-h-[110px] items-center justify-center p-5" style={{ background: paper }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
          <img src={svgDataUrl(kit.svg.mono)} alt="Mark in one colour" className="h-14 w-14" />
        </div>
        <div className="flex min-h-[110px] items-center justify-center bg-surface p-5">
          {/* A browser tab, to judge the favicon at its real size. */}
          <div className="flex w-full max-w-[190px] items-center gap-2 rounded-t-lg border border-b-0 border-line/50 bg-background px-3 py-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
            <img src={svgDataUrl(kit.svg.favicon)} alt="Favicon at 16 pixels" className="h-4 w-4" />
            <span className="truncate text-xs text-ink">{brand}</span>
            <span className="ml-auto text-xs text-muted" aria-hidden="true">
              ×
            </span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-line/30 bg-surface/60 px-4 py-3">
        <span className="meta mr-1">Download</span>
        <Download svg={kit.svg.horizontal} name={`${slug}-logo.svg`} label="Logo" />
        <Download svg={kit.svg.mark} name={`${slug}-mark.svg`} label="Mark" />
        <Download svg={kit.svg.favicon} name="favicon.svg" label="Favicon" />
        <Download svg={kit.svg.app_icon} name={`${slug}-icon-512.svg`} label="Icon" />
      </div>
    </section>
  );
}

/**
 * The logo coach, in the order a visitor meets it: three starter logos, the
 * files built around the one picked, and, for an agent that draws its own,
 * the brief and a review of the drawing it sends back.
 */
export function LogoResult({
  data,
  brand,
  industry,
  busy,
  submitted,
  onReview,
}: {
  data: LogoData;
  brand: string;
  /** What the visitor typed in Industry, for the note on a starter Tact has no drawing for. */
  industry?: string;
  busy?: boolean;
  submitted?: SubmittedMark | null;
  onReview?: (mark: SubmittedMark) => void;
}) {
  const [draft, setDraft] = useState("");
  // A review response carries no starters, so the ones from the first call stay on screen.
  const [starters, setStarters] = useState<LogoStarter[]>(data.starters ?? []);
  if (data.starters?.length && data.starters !== starters) setStarters(data.starters);
  const brief = data.brief;
  if (!brief) return null;
  const review = data.review ?? null;
  const kit = review?.passes ? (data.kit ?? null) : null;
  const gates = brief.gates?.length ?? review?.checks.length;
  return (
    <div className="space-y-3">
      {starters.length > 0 ? (
        <LogoStarters
          starters={starters}
          brand={brand}
          industry={industry}
          busy={busy}
          chosen={submitted && !submitted.sample ? submitted.svg : undefined}
          onPick={onReview ? (starter) => onReview({ svg: starter.mark_svg, sample: false }) : undefined}
        />
      ) : null}
      {kit ? <LogoKit kit={kit} brand={brand} /> : null}
      <LogoBrief brief={brief} />
      <section className="rounded-card border border-line/40 bg-background/40 p-4">
        <h3 className="text-sm text-ink">Check a mark your agent drew</h3>
        <p className="mt-0.5 max-w-[58ch] text-xs leading-relaxed text-muted">
          Paste the mark your agent drew, as SVG. Tact checks it against {gates ? `${gates} gates` : "its gates"} and lists what to fix. No drawing yet? Send an
          example first draft to see a review.
        </p>
        {onReview ? (
          <form
            method="post"
            className="mt-3 space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (draft.trim()) onReview({ svg: draft.trim(), sample: false });
            }}
          >
            <label className="sr-only" htmlFor="logo-mark-svg">
              Your agent&rsquo;s mark as SVG
            </label>
            <textarea
              id="logo-mark-svg"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              rows={3}
              spellCheck={false}
              placeholder={'<svg viewBox="0 0 64 64">…</svg>'}
              className="block min-h-[64px] w-full rounded-control border border-line/50 bg-background/60 px-3 py-2 font-mono text-[11px] text-ink outline-none focus:border-accent"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={busy || draft.trim().length < 20}
                aria-describedby="logo-mark-hint"
                className="min-h-10 rounded-control border border-accent px-4 py-2 text-sm text-accent transition hover:bg-accent hover:text-accent-ink disabled:opacity-40"
              >
                Check this mark
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onReview({ svg: EXAMPLE_FIRST_DRAFT, sample: true })}
                className="min-h-10 rounded-control border border-line/50 px-4 py-2 text-sm text-ink transition hover:border-accent disabled:opacity-50"
              >
                Send an example first draft
              </button>
            </div>
            <p id="logo-mark-hint" className="text-xs text-muted">
              {draft.trim().length < 20 ? "Paste an <svg> first to check it." : ""}
            </p>
          </form>
        ) : null}
        {review ? <LogoReview review={review} submitted={submitted} picked={starters.some((starter) => starter.mark_svg === submitted?.svg)} paper={brief.construction.colors.paper} gates={gates} /> : null}
        {review && !review.passes ? (
          <p className="mt-3 max-w-[58ch] text-xs leading-relaxed text-muted">
            The files appear here once a mark passes every gate. Until then, keep the brand name in plain type.
          </p>
        ) : null}
      </section>
    </div>
  );
}

/* --------------------------------------------------------------- creatives */

/**
 * What a size did to the visitor's headline, or null when it is set as sent.
 * The tool never cuts a headline. Where the whole of it cannot be read it may
 * use another complete sentence the visitor wrote, so the card says so and
 * never calls that size all clear.
 */
export function headlineChange(sent: string | undefined, drawn: string | undefined): string | null {
  if (!sent || !drawn || sent === drawn) return null;
  const words = (text: string) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  return words(sent).includes(words(drawn))
    ? `This size uses one sentence of your headline: "${drawn}"`
    : `Your headline is too long for this size, so the image uses another of your sentences: "${drawn}"`;
}

export interface CreativesData {
  copy?: { headline: string; headline_variants: string[] };
  needs_headline?: string[];
  creatives?: { format: string; platform: string; headline?: string; width: number; height: number; file_name: string; svg: string; checks: { rule: string; ok: boolean; detail: string }[] }[];
}

export function CreativesResult({ data }: { data: CreativesData }) {
  const creatives = data.creatives ?? [];
  const unread = data.needs_headline ?? [];
  return (
    <div className="space-y-4">
      {unread.length > 0 ? (
        <p className="text-sm leading-relaxed text-warning">
          Your headline is too long to read at {unread.map((format) => format.replaceAll("_", " ")).join(", ")}, so {unread.length === 1 ? "that size was" : "those sizes were"} not drawn. Send a shorter one.
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {creatives.map((creative) => {
          const failed = creative.checks.filter((check) => !check.ok);
          const changed = headlineChange(data.copy?.headline, creative.headline);
          const open = failed.length + (changed ? 1 : 0);
          return (
            <figure key={creative.format} className="overflow-hidden rounded-card border border-line/40 bg-background/50">
              <div className="flex items-center justify-center bg-elevated/40 p-3" style={{ minHeight: 140 }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
                <img
                  src={svgDataUrl(creative.svg)}
                  alt={`${creative.platform} image${creative.headline ? `: ${creative.headline}` : ""}`}
                  className="max-h-60 max-w-full rounded-sm shadow-sm"
                  style={{ aspectRatio: `${creative.width} / ${creative.height}` }}
                />
              </div>
              <figcaption className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="min-w-0">
                  <span className="block text-xs leading-snug text-ink">{creative.platform}</span>
                  <span className={`font-mono text-[11px] ${open ? "text-warning" : "text-muted"}`}>
                    {creative.width}×{creative.height}, {open ? `${open} to look at` : "all checks pass"}
                  </span>
                  {changed ? <span className="block text-[11px] leading-relaxed text-warning">{changed}</span> : null}
                  {failed.map((check) => (
                    <span key={check.rule} className="block text-[11px] leading-relaxed text-warning">
                      {check.rule}: {check.detail}
                    </span>
                  ))}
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
