"use client";

import type { Selection } from "@/lib/projects/design-selection";
import Image from "next/image";
import Link from "next/link";
import { Fragment, memo, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { buildBrief, directionsFor, SOURCES, designMarkdown, designPrompt, type Direction } from "@/lib/prompts/design-directions";
import { CopyButton } from "./copy-button";
import styles from "./design-directions.module.css";
import strip from "./design-strip.module.css";

/** One example business: the words in the previews and what the design tools are asked for. */
export type Brief = {
  label: string;
  /** Names the photograph in /photos and the palette family of the three directions. */
  photo: string;
  brand: string;
  headline: string;
  action: string;
  items: readonly [string, string, string];
  industry: string;
  vibe: string;
  scheme: "light" | "dark";
};

/** What design_logo, make_creatives and pick_colors returned for one brand, cut down to what is drawn. */
export type Kit = {
  brand: string;
  /** The background the logos were drawn for. */
  paper: string;
  logos: { id: string; title: string; svg: string }[];
  ads: ({ format: string; platform: string; width: number; height: number; checks: boolean[] }
    & ({ svg: string } | { asset: string }))[];
  palette: { name: string; roles: Record<string, string>; worst: number; aa: boolean };
  type: { heading: string; body: string };
};

function Check() {
  return <svg aria-hidden="true" className="mr-1 inline-block h-[1em] w-[1em] align-[-0.12em]" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="m3 8.5 3.2 3.2L13 4.8" />
  </svg>;
}

function Preview({ direction, brief }: { direction: Direction; brief: Brief }) {
  const { brand, headline, action, items, photo } = brief;
  // Native lazy images still work without JavaScript. The parent sets the crop.
  // eslint-disable-next-line @next/next/no-img-element
  const picture = <img loading="lazy" src={`/photos/${photo}-sm.webp`} alt="" />;
  const [paper, ink, accent] = direction.palette;
  const primary = <span className={styles.cta} style={{ background: accent, color: paper }}>{action}</span>;
  return (
    <span className={styles.preview + (headline.length > 22 ? " " + styles.long : "")} style={{ backgroundColor: paper, color: ink }} aria-hidden="true">
      {direction.id === "folio" && (
        <span className={styles.folio}>
          <span className={styles.nav}><b>{brand}</b><span>{items[0]}　 About</span></span>
          <span className={styles.spread}>
            <span><strong>{headline}</strong>{primary}</span>
            <span className={styles.photo}>{picture}</span>
          </span>
          <span className={styles.caption}>{items.map((item, i) => <Fragment key={item}>{i > 0 && <i />}<span>{item}</span></Fragment>)}</span>
        </span>
      )}
      {direction.id === "index" && (
        <span className={styles.index}>
          <span className={styles.nav}><b><i className={styles.mark} /> {brand}</b>{primary}</span>
          <strong>{headline}</strong>
          <span className={styles.directory}>
            {/* The Index direction is specified as a numbered three-row index, so the rows keep their numbers. */}
            <span>{items.map((item, i) => (
              <span key={item} style={i ? undefined : { color: accent }}><small>0{i + 1}</small>{item}</span>
            ))}</span>
            <span className={styles.photo} style={{ color: accent }}>{picture}</span>
          </span>
        </span>
      )}
      {direction.id === "scene" && (
        <span className={styles.scene}>
          <span className={styles.backdrop}>{picture}</span>
          <span className={styles.nav}><b>{brand}</b><span>Menu　☰</span></span>
          <strong>{headline}</strong>
          {primary}
          <span className={styles.caption}>{items.map(item => <span key={item}>{item}</span>)}</span>
        </span>
      )}
    </span>
  );
}

/**
 * A row that is swiped on a narrow screen. Reports which child is nearest the
 * middle, whether the row scrolls at all, and brings a child into view.
 */
function useRail<T extends HTMLElement>() {
  const rail = useRef<T>(null);
  const [active, setActive] = useState(0);
  const [scrolls, setScrolls] = useState(false);
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const overflowing = el.scrollWidth > el.clientWidth + 1;
      const middle = el.scrollLeft + el.clientWidth / 2;
      let nearest = 0;
      let best = Infinity;
      Array.from(el.children).forEach((child, i) => {
        const slide = child as HTMLElement;
        const distance = Math.abs(slide.offsetLeft + slide.offsetWidth / 2 - middle);
        if (distance < best) { best = distance; nearest = i; }
      });
      setScrolls(overflowing);
      setActive(overflowing ? nearest : 0);
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(read); };
    queue();
    el.addEventListener("scroll", queue, { passive: true });
    const sizes = new ResizeObserver(queue);
    sizes.observe(el);
    return () => {
      el.removeEventListener("scroll", queue);
      sizes.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  function show(index: number) {
    const el = rail.current;
    const slide = el?.children[index] as HTMLElement | undefined;
    if (!el || !slide) return;
    el.scrollTo({
      left: slide.offsetLeft + slide.offsetWidth / 2 - el.clientWidth / 2,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }
  return { rail, active, scrolls, show };
}

/** Names the three directions above a swipe rail: shows which one is in view and jumps to another. */
function Jump({ label, directions, active, show, className = "" }: {
  label: string; directions: readonly Direction[]; active: number; show: (index: number) => void; className?: string;
}) {
  return (
    <div className={`${styles.jump} ${className}`} role="group" aria-label={label}>
      {directions.map((direction, i) => <button key={direction.id} type="button" aria-pressed={active === i} onClick={() => show(i)}
        className="min-h-10 flex-1 border-b-2 border-line/50 text-sm text-muted aria-pressed:border-accent aria-pressed:text-accent">{direction.name}</button>)}
    </div>
  );
}

function saveSpec(content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "DESIGN.md";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const FIELDS = [
  ["brand", "Brand", 26, "a brand name"],
  ["headline", "Headline", 56, "a headline"],
  ["action", "Button text", 26, "button text"],
] as const;

function series(parts: readonly string[]) {
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts.join("");
}

export function DesignDirections({ briefs, initial, chosen, options = [] }: {
  briefs: readonly Brief[];
  /** A kind of business and a brand name carried over from the home page demo. */
  initial?: { kind?: number; brand?: string };
  chosen?: Selection;
  options?: { name: string; slug: string }[];
}) {
  const hint = useId();
  const [compare, setCompare] = useState("");
  const [brief, setBrief] = useState<Brief>(() => {
    const first = briefs[initial?.kind ?? 0] ?? briefs[0];
    return initial?.brand ? { ...first, brand: initial.brand } : first;
  });
  const [notes, setNotes] = useState("");
  const [selected, setSelected] = useState<Direction>();
  const [excluded, setExcluded] = useState<string[]>(chosen ? SOURCES.map(s => s.name) : []);
  const { rail, active, show } = useRail<HTMLDivElement>();
  const directions = directionsFor(brief.photo);
  // An emptied field never leaves a hole in the previews: they fall back to the example's words,
  // which the empty field shows as its placeholder.
  const example = briefs.find(sample => sample.photo === brief.photo) ?? briefs[0];
  const shown: Brief = {
    ...brief,
    brand: brief.brand.trim() || example.brand,
    headline: brief.headline.trim() || example.headline,
    action: brief.action.trim() || example.action,
  };
  const missing = FIELDS.filter(([key]) => !brief[key].trim()).map(field => field[3]);
  const ready = missing.length === 0;
  const sources = SOURCES.filter(s => !excluded.includes(s.name));
  const evidence = chosen && [chosen.guidance, ...chosen.examples.map(s =>
    [`${s.name} (${s.source})`, s.provenance, s.layout, s.type, "Try " + s.proposal, "Check " + s.tradeoff].join("\n"))].join("\n");
  const context = [`Visual reference category: ${brief.label}`, `Brand: ${brief.brand.trim()}`, `Headline: ${brief.headline.trim()}`, `Primary action: ${brief.action.trim()}`, notes.trim(), evidence].filter(Boolean).join("\n");
  const scoped = (prompt: string) => chosen
    ? prompt.replace("Use no external references.", "Use only the attached evidence. Treat sample colors and type as suggestions subordinate to the existing brand.")
    : prompt;
  const spec = selected && ready ? scoped(designMarkdown(context, selected, sources)) : "";
  const comparison = scoped(designPrompt(context, sources));
  const build = selected ? scoped(buildBrief(context, selected, sources)) : "";
  return (
    <section id="directions" aria-label="Design directions" className="container-page scroll-mt-24 py-6 lg:py-12">
      {chosen && <aside aria-label="Selected references" className="card mb-5 space-y-3 p-5 [overflow-wrap:anywhere]">
        <p className="eyebrow text-accent">Included in prompts and DESIGN.md</p>
        {chosen.examples.map(s => <div key={s.id}>
          {s.images && <div className="mb-3 grid max-w-xl grid-cols-[3fr_1fr] items-start gap-2">
            {s.images.map((url, i) => <a key={url} href={url} target="_blank" rel="noopener noreferrer">
              <Image unoptimized src={url} width={i ? s.compact?.width ?? 390 : s.width} height={i ? s.compact?.height ?? 844 : s.height}
                className="h-auto w-full rounded-control" alt={s.name + (i ? s.compact ? " compact window" : " phone" : " desktop") + " screenshot"}/>
            </a>)}
          </div>}
          <Link className="font-medium underline" href={"/references/" + s.id}>{s.name}</Link>
          <p className="my-1 max-w-xl">{s.layout}</p>
          <p className="max-w-xl text-sm text-muted">{s.provenance}</p>
        </div>)}
        {chosen.examples.length === 1 ? <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-0 text-sm">Compare another product
            <select className="mt-1 block min-h-12 w-full rounded-control border border-line bg-surface px-3 text-base"
              value={compare} onChange={event => setCompare(event.target.value)}>
              <option value="">Choose a second site</option>
              {options.filter(o=>o.slug!==chosen.ids).map(o=><option key={o.slug} value={o.slug}>{o.name}</option>)}
            </select>
          </label>
          {compare && compare !== chosen.ids && <Link scroll={false} className="btn-ghost min-h-12" href={"/redesign?refs="+chosen.ids+","+compare}>Add comparison</Link>}
        </div> : <Link scroll={false} className="inline-flex min-h-11 items-center underline" href={"/redesign?refs="+chosen.examples[0].id}>Remove second site</Link>}
        <p className="max-w-xl text-sm">The sample layouts below stay illustrative. Replace the sample words with your own. Only the selected reference IDs go to Studio.</p>
        <div className="flex flex-wrap gap-3">
          {/* The signed-out Studio gate strips queries. Build a same-site return from reviewed IDs only. */}
          <Link prefetch={false} className="btn-primary min-h-12" href={"/login?next=" + encodeURIComponent("/studio?refs=" + chosen.ids)}>Choose a Studio project</Link>
          <Link className="btn-ghost min-h-12" href="/redesign">Clear selection</Link>
        </div>
      </aside>}
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="font-heading text-[32px] leading-tight tracking-tight sm:text-5xl lg:text-6xl">One brief, three directions</h1>
          <p className="mt-2 max-w-xl leading-relaxed text-muted sm:mt-4 sm:text-lg">Try your own words in three layouts. <span className="hidden sm:inline">Choose a direction to take its design spec into your project.</span></p>
        </div>
        <div role="group" aria-label="Example projects" className="flex flex-wrap gap-1 rounded-2xl border border-line/60 bg-surface p-1">
          {briefs.map(sample => <button key={sample.photo} type="button" aria-pressed={sample.photo === brief.photo}
            onClick={() => { setBrief(sample); setSelected(undefined); }}
            className="min-h-10 rounded-xl px-2.5 text-sm text-muted hover:text-ink aria-pressed:bg-accent aria-pressed:text-accent-ink sm:px-4">{sample.label}</button>)}
        </div>
      </div>

      {/* On a phone each field is one row with its label beside it, in reading order: brand, headline, button. */}
      <div className="mt-5 grid gap-2 sm:mt-7 sm:grid-cols-[1fr_2fr_1.3fr] sm:gap-4">
        {FIELDS.map(([key, label, limit]) => (
          <label key={key} className="grid min-w-0 grid-cols-[5.75rem_minmax(0,1fr)] items-center text-sm text-muted sm:block">{label}
            <input value={brief[key]} maxLength={limit} required autoComplete="off" placeholder={example[key]}
              aria-invalid={brief[key].trim() ? undefined : true} aria-describedby={hint}
              onChange={event => setBrief({ ...brief, [key]: event.target.value })}
              className="block h-11 w-full rounded-lg border border-line/70 bg-surface px-3 text-base text-ink placeholder:text-muted/70 aria-[invalid=true]:border-accent sm:mt-1.5" />
          </label>
        ))}
      </div>
      {/* The line keeps its height, so the previews do not move when a field is emptied or filled. */}
      <p id={hint} role="status" className={`mt-2 min-h-10 text-sm sm:min-h-5 ${ready ? "text-muted" : "text-accent"}`}>
        {ready
          ? "The previews follow your words as you type."
          : `Add ${series(missing)} to copy or download your brief.`}
      </p>

      <Jump label="Preview a layout" directions={directions} active={active} show={show} className="mt-2" />
      <div className="mt-3 lg:mt-4">
        <div ref={rail} className={styles.rail} role="group" aria-label="Choose a design direction">
          {directions.map(direction => {
            const picked = selected?.id === direction.id;
            return (
              <button type="button" key={direction.id} className={styles.option} aria-pressed={picked} aria-label={`Choose ${direction.name}`}
                onClick={() => {
                  setSelected(direction);
                  if (window.matchMedia("(max-width: 1023px)").matches) {
                    requestAnimationFrame(() => document.getElementById("design-spec")?.focus());
                  }
                }}>
                <Preview direction={direction} brief={shown} />
                <span className="flex items-center justify-between gap-3 px-4 pb-2 pt-5">
                  <span className="font-heading text-2xl">{direction.name}</span>
                  <span className="flex gap-1" aria-hidden="true">{direction.palette.map(color => <span key={color}
                    style={{ background: color }} className="h-4 w-4 rounded-full border border-white/20" />)}</span>
                </span>
                <span className="flex items-center justify-between gap-3 px-4 pb-4 text-sm text-muted">
                  {direction.premise}
                  <span className="shrink-0 font-medium text-accent">{picked ? <><Check />Chosen</> : "Choose"}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div id="design-spec" tabIndex={-1} className="my-5 scroll-mt-24 [overflow-wrap:anywhere]">
        {selected && <div className="rounded-xl border border-line/60 bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-3xl">{selected.name} <span className="text-muted">for {shown.brand}</span></h2>
            <button type="button" className="min-h-10 text-sm text-accent underline underline-offset-4" onClick={() => {
              setSelected(undefined);
              document.getElementById("directions")?.scrollIntoView();
            }}>Compare again</button>
          </div>
          <p className="mt-2 text-muted">{selected.tradeoff}</p>
          <dl className="mt-5 grid gap-5 border-t border-line/50 pt-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {[["Layout", selected.layout], ["Typography", selected.type], ["Navigation", selected.navigation], ["Motion", selected.motion]].map(([k,v]) =>
              <div key={k}><dt className="text-accent">{k}</dt><dd className="mt-1.5 leading-relaxed">{v}</dd></div>)}
          </dl>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs">
            {selected.palette.map((color,i) => <span key={color} className="inline-flex items-center gap-2">
              <span style={{ background: color }} className="h-4 w-4 rounded-full border border-white/20" />
              {["Background", "Text", "Accent"][i]} <code>{color}</code>
            </span>)}
          </div>
        </div>}
      </div>

      <div className="border-t border-line/50 pt-6">
        <h2 className="font-heading text-2xl tracking-tight">Hand it to your agent</h2>
        <div className="mt-4 grid gap-5 lg:grid-cols-2 lg:gap-8">
          <label className="block text-sm text-muted">Project notes and reference links (optional)
            <textarea className="mt-2 block w-full resize-y rounded-lg border border-line/70 bg-surface px-3 py-2.5 text-base text-ink placeholder:text-muted/70" rows={3}
              maxLength={480} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Who is this for? Which colors, content or interactions should stay?" />
          </label>
          <div className="lg:pt-7">
            <details className="rounded-xl border border-line/60 px-4 text-sm">
              <summary className="flex min-h-12 cursor-pointer items-center text-accent">Reference library: {sources.length} of {SOURCES.length} included</summary>
              <p className="max-w-md leading-relaxed text-muted">Choose optional external sources for your agent to explore. These links guide the brief. The previews use Tact’s own layouts and sample photography.</p>
              <div className="my-4 grid gap-4 sm:grid-cols-2">
                {SOURCES.map(source => <div key={source.name} className="border-t border-line/40 pt-4">
                  <label className="flex min-h-10 cursor-pointer items-center gap-2">
                    <input className="size-4 accent-accent" type="checkbox" checked={!excluded.includes(source.name)}
                      onChange={event => setExcluded(event.target.checked ? excluded.filter(n => n !== source.name) : [...excluded, source.name])} />
                    {source.role}
                  </label>
                  <a href={source.url} target="_blank" rel="noopener noreferrer" className="link-underline inline-flex min-h-10 items-center text-accent">{source.name}<span className="sr-only"> (opens in a new tab)</span></a>
                  <p className="mt-1 leading-relaxed text-muted">{source.study}</p>
                </div>)}
              </div>
            </details>
            <Link href="/references" className="link-underline mt-2 inline-flex min-h-10 items-center text-sm text-accent">Study real sites in Tact</Link>
          </div>
        </div>
        <div className="mt-5 flex min-h-11 flex-wrap items-center gap-3">
          {ready && selected && <>
            <button type="button" className="btn-primary" onClick={() => saveSpec(spec)}>Download DESIGN.md</button>
            <CopyButton key={build} value={build} label="Copy build prompt" className="!min-h-11 !px-4 !text-sm" />
          </>}
          {ready && <CopyButton key={comparison} value={comparison} label="Copy three-option prompt" className="!min-h-11 !px-4 !text-sm" />}
          {ready && !selected && <span className="text-sm text-muted">Choose a direction above to get its DESIGN.md.</span>}
          {!ready && <span className="text-sm text-muted">Complete the brief above to copy or download it.</span>}
        </div>
        <p className="mt-3 text-xs text-muted">Edits stay in this tab. Nothing is sent to an agent.</p>
        <div className="mt-2 min-h-10">
          {ready && <details className="text-sm text-muted">
            <summary className="flex min-h-10 cursor-pointer items-center text-accent">{selected ? "Read DESIGN.md" : "Preview the comparison prompt"}</summary>
            <pre className="mt-2 max-w-[80ch] whitespace-pre-wrap rounded-lg bg-surface p-4 text-sm leading-relaxed [overflow-wrap:anywhere]">{selected ? spec : comparison}</pre>
          </details>}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
   The compact demo for the home page: one brand name, the three directions,
   and a strip of what the keyless design tools return for that name.
   --------------------------------------------------------------------------- */

type Memory = {
  kits: Map<string, Kit>;
  palettes: Map<number, Kit["palette"]>;
  seeded: boolean;
  /** The day's free demo calls ran out: new names are no longer sent. */
  spent: boolean;
  timer: number;
  turn: number;
  abort: AbortController | null;
};
type Shown = { key: string; kind: number; kit: Kit };
type Failure = { key: string; code: string; message: string };
type Budget = { left: number; limit: number };
type Tell = { shown: (next: Shown) => void; failed: (next: Failure | null) => void; budget: (next: Budget) => void };
type Answer = { data: unknown; meta?: { demo?: { calls_remaining_today?: number; calls_limit_per_day?: number } } };

/** The demo API's error code once a visitor has used the day's free calls. */
const LIMIT = "demo_limit_reached";
/** make_creatives refuses a product name shorter than this. */
const SHORTEST_NAME = 2;
/** How long typing must pause before the name is sent, so half-typed names do not use up demo calls. */
const PAUSE_MS = 650;
const SWATCHES = [["background", "background"], ["surface", "surface"], ["accent", "accent"], ["secondary", "second accent"], ["text", "text"], ["textMuted", "muted text"]] as const;
const AD_NAMES: Record<string, string> = { og: "Link preview", instagram_square: "Feed post", instagram_story: "Story", display_mrec: "Display ad" };

/** Capitals count: the tools draw "Kiln" and "kiln" as different wordmarks. */
const keyOf = (kind: number, name: string) => `${kind}|${name.trim()}`;
/** The tools return SVG as text. It is shown as an image, never put into the page as markup. */
const picture = (svg: string) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);

class Refusal extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

function recall(box: { current: Memory | null }, saved: Kit | null) {
  const state = (box.current ??= { kits: new Map(), palettes: new Map(), seeded: false, spent: false, timer: 0, turn: 0, abort: null });
  if (!state.seeded && saved) {
    state.kits.set(keyOf(0, saved.brand), saved);
    state.palettes.set(0, saved.palette);
    state.seeded = true;
  }
  return state;
}

async function ask(tool: string, body: unknown, signal: AbortSignal): Promise<Answer> {
  const response = await fetch(`/api/demo/${tool}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok || payload.tool !== tool || !payload.data) {
    throw new Refusal(String(payload?.error?.code ?? "failed"), String(payload?.error?.message ?? ""));
  }
  return payload as Answer;
}

function paletteFrom(data: unknown): Kit["palette"] | null {
  const first = (data as { palettes?: { name?: string; roles?: Record<string, string>; wcag?: { worst_ratio?: number; aa_text?: boolean } }[] } | null)?.palettes?.[0];
  if (!first?.roles || typeof first.wcag?.worst_ratio !== "number") return null;
  return { name: first.name ?? "", roles: first.roles, worst: first.wcag.worst_ratio, aa: first.wcag.aa_text === true };
}

function kitFrom(brand: string, logo: unknown, creatives: unknown, palette: Kit["palette"]): Kit | null {
  const marks = logo as { starters?: { id?: string; title?: string; horizontal?: string }[]; brief?: { construction?: { colors?: { paper?: string } } } } | null;
  const made = creatives as { brand?: { font?: { heading?: string; body?: string } }; creatives?: { format?: string; platform?: string; width?: number; height?: number; svg?: string; checks?: { ok?: boolean }[] }[] } | null;
  const logos = (marks?.starters ?? []).flatMap(starter => starter.id && starter.horizontal
    ? [{ id: starter.id, title: starter.title ?? "", svg: starter.horizontal }] : []);
  const ads = (made?.creatives ?? []).flatMap(ad => ad.format && ad.svg && typeof ad.width === "number" && typeof ad.height === "number" && ad.height > 0
    ? [{ format: ad.format, platform: ad.platform ?? "", width: ad.width, height: ad.height, svg: ad.svg, checks: (ad.checks ?? []).map(check => check.ok === true) }] : []);
  if (!logos.length || !ads.length) return null;
  return {
    brand,
    paper: marks?.brief?.construction?.colors?.paper ?? palette.roles.background ?? "#FFFFFF",
    logos,
    ads,
    palette,
    type: { heading: made?.brand?.font?.heading ?? "", body: made?.brand?.font?.body ?? "" },
  };
}

/* The three request bodies below mirror kitFor() in design-strip.tsx, which
   draws the saved first result on the server. Keep the two in step. */
async function draw(state: Memory, brief: Brief, formats: readonly string[], kind: number, name: string, tell: Tell) {
  const key = keyOf(kind, name);
  const turn = ++state.turn;
  state.abort?.abort();
  const abort = new AbortController();
  state.abort = abort;
  const expire = window.setTimeout(() => abort.abort(), 20000);
  const taste = { industry: brief.industry, vibe: brief.vibe, scheme: brief.scheme };
  try {
    // The palette follows the kind of business, not the name, so it is asked for once per kind.
    const known = state.palettes.get(kind);
    const [logo, creatives, colors] = await Promise.all([
      ask("design_logo", { brand: name, ...taste }, abort.signal),
      ask("make_creatives", { product: name, headline: brief.headline, cta: brief.action, formats, ...taste }, abort.signal),
      known ? null : ask("pick_colors", { mood: brief.vibe, industry: brief.industry, scheme: brief.scheme, count: 1 }, abort.signal),
    ]);
    const palette = known ?? paletteFrom(colors?.data);
    const kit = palette && kitFrom(name, logo.data, creatives.data, palette);
    if (!kit) throw new Refusal("unreadable", "");
    state.kits.set(key, kit);
    state.palettes.set(kind, kit.palette);
    if (turn !== state.turn) return;
    tell.shown({ key, kind, kit });
    const counts = [logo, creatives, colors].flatMap(answer => {
      const demo = answer?.meta?.demo;
      return typeof demo?.calls_remaining_today === "number" && typeof demo.calls_limit_per_day === "number"
        ? [{ left: demo.calls_remaining_today, limit: demo.calls_limit_per_day }] : [];
    });
    if (counts.length) tell.budget(counts.reduce((least, next) => (next.left < least.left ? next : least)));
  } catch (error) {
    const code = error instanceof Refusal ? error.code : "failed";
    if (code === LIMIT) state.spent = true;
    // A newer name took over: its own result or failure is the one to show.
    if (turn !== state.turn) return;
    tell.failed({ key, code, message: error instanceof Refusal ? error.message : "" });
  } finally {
    window.clearTimeout(expire);
  }
}

function schedule(state: Memory, briefs: readonly Brief[], formats: readonly string[], kind: number, value: string, wait: number, tell: Tell) {
  window.clearTimeout(state.timer);
  state.turn += 1;
  state.abort?.abort();
  tell.failed(null);
  const name = value.trim();
  if (name.length < SHORTEST_NAME) return;
  const key = keyOf(kind, name);
  const kit = state.kits.get(key);
  if (kit) {
    tell.shown({ key, kind, kit });
    return;
  }
  // Once the day's calls are used up, asking again only repeats the refusal on every pause in typing.
  if (state.spent) {
    tell.failed({ key, code: LIMIT, message: "" });
    return;
  }
  state.timer = window.setTimeout(() => { void draw(state, briefs[kind], formats, kind, name, tell); }, wait);
}

const KitStrip = memo(function KitStrip({ kit, stale, recolouring }: {
  kit: Kit;
  /** A new name is being drawn: the logos and ads on show are for the previous one. */
  stale: boolean;
  /** The kind of business changed too, so the palette on show is the previous one as well. */
  recolouring: boolean;
}) {
  const { rail, scrolls } = useRail<HTMLUListElement>();
  const frames = strip.frames + (stale ? " " + strip.stale : "");
  const band = strip.frames + (recolouring ? " " + strip.stale : "");
  const logos = useMemo(() => kit.logos.map(logo => ({ ...logo, src: picture(logo.svg) })), [kit]);
  const ads = useMemo(() => kit.ads.map(ad => ({ ...ad, src: "asset" in ad ? ad.asset : picture(ad.svg) })), [kit]);
  const swatches = SWATCHES.flatMap(([role, name]) => kit.palette.roles[role] ? [{ name, hex: kit.palette.roles[role] }] : []);
  const checks = kit.ads.flatMap(ad => ad.checks);
  const passed = checks.filter(Boolean).length;
  const { heading, body } = kit.type;
  return (
    <div className={strip.blocks}>
      <div>
        <h4 className={strip.label}>{logos.length} logos</h4>
        <ul className={`${strip.logos} ${frames}`}>
          {logos.map(logo => <li key={logo.id}>
            <span className={strip.tile} style={{ background: kit.paper }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo.src} alt={`${kit.brand} logo, ${logo.title.toLowerCase()}`} />
            </span>
            <span className={strip.caption}>{logo.title}</span>
          </li>)}
        </ul>
      </div>
      <div>
        <h4 className={strip.label}>Palette{kit.palette.name ? `: ${kit.palette.name}` : ""}</h4>
        <div className={`${strip.band} ${band}`} role="img" aria-label={`${kit.palette.name} palette: ${swatches.map(swatch => `${swatch.name} ${swatch.hex}`).join(", ")}`}>
          {swatches.map(swatch => <span key={swatch.name} style={{ background: swatch.hex }} />)}
        </div>
        <p className="mt-2.5 text-small text-muted">
          Lowest text contrast {kit.palette.worst}:1. {kit.palette.aa ? "Every text pair passes WCAG AA." : "Not every text pair passes WCAG AA."}
        </p>
        {heading && <p className="mt-1 text-small text-muted">Type: {heading}{body && body !== heading ? ` with ${body}` : ""}.</p>}
      </div>
      <div className={strip.ads}>
        <h4 className={strip.label}>{ads.length} ad sizes</h4>
        <ul ref={rail} className={`${strip.adrow} ${frames}`} tabIndex={scrolls ? 0 : undefined} aria-label={`${ads.length} ad sizes for ${kit.brand}`}
          style={{ "--ratio": ads.reduce((sum, ad) => sum + ad.width / ad.height, 0), "--gaps": `${(ads.length - 1) * 0.875}rem` } as CSSProperties}>
          {ads.map(ad => <li key={ad.format}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img loading="lazy" src={ad.src} width={ad.width} height={ad.height} alt={`${kit.brand} ${(AD_NAMES[ad.format] ?? ad.platform).toLowerCase()}, ${ad.width} by ${ad.height} pixels`} />
            <span className={strip.caption}>{AD_NAMES[ad.format] ?? ad.platform}</span>
            <span className={`${strip.caption} ${strip.size}`}>{ad.width}×{ad.height}</span>
          </li>)}
        </ul>
        {checks.length > 0 && <p className="mt-3 text-small text-muted">{passed} of {checks.length} checks pass: contrast, headline length and fit.</p>}
      </div>
    </div>
  );
});

export function DirectionsDemo({ briefs, formats, saved }: {
  briefs: readonly Brief[];
  /** The ad sizes to ask make_creatives for. */
  formats: readonly string[];
  /** The result for the first brief, drawn on the server so the strip never opens empty. */
  saved: Kit | null;
}) {
  const field = useId();
  const note = useId();
  const [kind, setKind] = useState(0);
  const [brand, setBrand] = useState(briefs[0].brand);
  const [typed, setTyped] = useState(false);
  const [shown, setShown] = useState<Shown | null>(() => saved ? { key: keyOf(0, saved.brand), kind: 0, kit: saved } : null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [budget, setBudget] = useState<Budget | null>(null);
  const box = useRef<Memory | null>(null);
  const { rail, active, scrolls, show } = useRail<HTMLDivElement>();

  useEffect(() => {
    const state = recall(box, null);
    return () => {
      window.clearTimeout(state.timer);
      state.abort?.abort();
    };
  }, []);
  // Only if the server could not draw the saved result: ask the tools once the page is open.
  useEffect(() => {
    if (saved) return;
    const timer = window.setTimeout(() => {
      schedule(recall(box, null), briefs, formats, 0, briefs[0].brand, 0, { shown: setShown, failed: setFailure, budget: setBudget });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [saved, briefs, formats]);

  const tell: Tell = { shown: setShown, failed: setFailure, budget: setBudget };
  const brief = briefs[kind];
  const name = brand.trim();
  const page: Brief = { ...brief, brand: name || brief.brand };
  const directions = directionsFor(brief.photo);
  const kit = shown?.kit ?? null;
  const wanted = name.length >= SHORTEST_NAME ? keyOf(kind, name) : null;
  const failed = failure && failure.key === wanted ? failure : null;
  const drawing = wanted !== null && wanted !== shown?.key && !failed;
  const still = kit ? ` Showing ${kit.brand}.` : "";

  let message: string;
  if (failed?.code === LIMIT) message = "Today’s free demo calls are used up. The pages still follow your typing.";
  else if (failed?.code === "rate_limited" && failed.message) message = failed.message;
  else if (failed) message = `The design tools did not answer.${still}`;
  else if (wanted === null) message = `${name ? "That name is too short to draw." : "Type a brand name to redraw."}${still}`;
  else if (drawing) message = kit ? `Drawing the new name. Showing ${kit.brand} until it arrives.` : "Drawing the first result.";
  else message = `Tact’s design tools drew these for ${kit?.brand ?? name}.`;
  const fresh = !failed && wanted !== null && !drawing;

  function plan(index: number, value: string, wait: number) {
    schedule(recall(box, saved), briefs, formats, index, value, wait, tell);
  }
  // The link below carries the kind and the typed name over to the full comparison.
  const query = new URLSearchParams();
  if (kind) query.set("kind", brief.photo);
  if (typed && name) query.set("brand", name);
  const search = query.toString();
  const next = "/redesign" + (search ? `?${search}` : "");

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="w-full max-w-sm">
          <label htmlFor={field} className="block text-small font-medium text-ink">Brand name</label>
          <input id={field} value={brand} maxLength={26} autoComplete="off" autoCapitalize="words" spellCheck={false} enterKeyHint="done" aria-describedby={note}
            onChange={event => {
              const value = event.target.value;
              setBrand(value);
              setTyped(value.trim() !== "");
              plan(kind, value, PAUSE_MS);
            }}
            onKeyDown={event => { if (event.key === "Enter") plan(kind, brand, 0); }}
            className="mt-2 block h-12 w-full rounded-control border border-line/70 bg-surface px-3.5 text-lg text-ink" />
        </div>
        <div role="group" aria-label="Kind of business" className="flex flex-wrap gap-1 rounded-2xl border border-line/60 bg-surface p-1">
          {briefs.map((sample, i) => <button key={sample.photo} type="button" aria-pressed={i === kind}
            onClick={() => {
              const value = typed ? brand : sample.brand;
              setKind(i);
              setBrand(value);
              plan(i, value, 0);
            }}
            className="min-h-10 rounded-xl px-2.5 text-sm text-muted hover:text-ink aria-pressed:bg-accent aria-pressed:text-accent-ink sm:px-4">{sample.label}</button>)}
        </div>
      </div>
      <p id={note} className="mt-3 max-w-md text-small text-muted">
        The pages below change in your browser as you type. Only the name is sent on, to the design tools that draw the logos and ads.
      </p>

      <Jump label="Show a direction" directions={directions} active={active} show={show} className="mt-5" />
      <div className="mt-3 lg:mt-6">
        <div ref={rail} className={styles.rail} role="group" aria-label={`${directions.length} page directions for ${page.brand}`} tabIndex={scrolls ? 0 : undefined}>
          {directions.map(direction => (
            <figure key={direction.id} className={styles.slide}>
              <Preview direction={direction} brief={page} />
              <figcaption className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <span className="font-heading text-xl text-ink">{direction.name}</span>
                <span className="text-small text-muted">{direction.premise}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>

      <div className={strip.kit} aria-busy={drawing}>
        <h3 className="text-h3 text-ink">Logos, ads and a palette</h3>
        <p className={strip.status}>
          <span role="status">{message}</span>{" "}
          {fresh && budget && <span>{budget.left} of {budget.limit} free demo calls left today.</span>}
          {failed?.code === LIMIT && <Link href="/login?mode=signup" className={strip.act}>Create a free API key</Link>}
          {failed && failed.code !== LIMIT && <button type="button" className={strip.act} onClick={() => plan(kind, brand, 0)}>Try again</button>}
        </p>
        {kit
          ? <KitStrip kit={kit} stale={drawing} recolouring={drawing && shown?.kind !== kind} />
          : <p className="mt-4 min-h-[20rem] text-small text-muted">The logos, ads and palette appear here as soon as the design tools answer.</p>}
      </div>

      <p className="mt-5">
        {/* The address follows the typed name, so it is not fetched ahead: that would ask for a page on every keystroke. */}
        <Link href={next} prefetch={false} className="link-underline inline-flex min-h-10 items-center text-accent">Choose a direction and get its DESIGN.md</Link>
      </p>
    </div>
  );
}
