"use client";

import type { Selection } from "@/lib/projects/design-selection";
import Link from "next/link";
import { useState } from "react";
import { buildBrief, directionsFor, SOURCES, designMarkdown, designPrompt, type Direction } from "@/lib/prompts/design-directions";
import { CopyButton } from "./copy-button";
import styles from "./design-directions.module.css";

const BRIEFS = [
  { label: "Furniture", photo: "furniture", brand: "Alder", headline: "Objects for living.", action: "Shop the collection", items: ["Seating", "Tables", "Lighting"] },
  { label: "Coffee", photo: "coffee", brand: "Offset", headline: "Roasted to order.", action: "Find your roast", items: ["Single origin", "Blends", "Subscriptions"] },
  { label: "Software", photo: "devtools", brand: "Trace", headline: "Find the slow query.", action: "Open the demo", items: ["Query profiler", "Live traces", "Alerts"] },
  { label: "Travel", photo: "travel", brand: "Tideway", headline: "Take the long way.", action: "Explore trips", items: ["Coast", "Mountains", "Cities"] },
];
type Brief = typeof BRIEFS[number];

function Arrow() {
  return <svg aria-hidden="true" className="inline-block h-[1em] w-[1em] align-[-0.12em]" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
    <path d="M3 13 13 3M4 3h9v9" />
  </svg>;
}

function Preview({ direction, brief }: { direction: Direction; brief: Brief }) {
  const { brand, headline, action, items, photo } = brief;
  const picture = { backgroundImage: `url(/photos/${photo}-sm.webp)` };
  const [paper, ink, accent] = direction.palette;
  const primary = <span className={styles.cta} style={{ background: accent, color: paper }}>{action} <Arrow /></span>;
  return (
    <span className={styles.preview + (headline.length > 22 ? " " + styles.long : "")} style={{ backgroundColor: paper, color: ink }} aria-hidden="true">
      {direction.id === "folio" && (
        <span className={styles.folio}>
          <span className={styles.nav}><b>{brand}</b><span>{items[0]}　 About</span></span>
          <span className={styles.spread}>
            <span><small>Vol. 01</small><strong>{headline}</strong>{primary}</span>
            <span className={styles.photo} style={picture} />
          </span>
          <span className={styles.caption}>Fig. 01 <i /> {items[0]}</span>
        </span>
      )}
      {direction.id === "index" && (
        <span className={styles.index}>
          <span className={styles.nav}><b><i className={styles.mark} /> {brand}</b>{primary}</span>
          <strong>{headline}</strong>
          <span className={styles.directory}>
            <span>{items.map((item, i) => (
              <span key={item} style={i ? undefined : { color: accent }}><small>0{i + 1}</small>{item}<span><Arrow /></span></span>
            ))}</span>
            <span className={styles.photo} style={{ ...picture, color: accent }} />
          </span>
        </span>
      )}
      {direction.id === "scene" && (
        <span className={styles.scene}>
          <span className={styles.backdrop} style={picture} />
          <span className={styles.nav}><b>{brand}</b><span>Menu　☰</span></span>
          <strong>{headline}</strong>
          {primary}
          <span className={styles.caption}>01　 /　 03</span>
        </span>
      )}
    </span>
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

export function DesignDirections({chosen, options = []}: {chosen?: Selection; options?: {name: string; slug: string}[]}) {
  const [compare, setCompare] = useState("");
  const [brief, setBrief] = useState(BRIEFS[0]);
  const [visible, setVisible] = useState(0);
  const directions = directionsFor(brief.photo);
  const [notes, setNotes] = useState("");
  const [selected, setSelected] = useState<Direction>();
  const [excluded, setExcluded] = useState<string[]>(chosen ? SOURCES.map(s => s.name) : []);
  const sources = SOURCES.filter(s => !excluded.includes(s.name));
  const ready = [brief.brand, brief.headline, brief.action].every(value => value.trim());
  const evidence = chosen && [chosen.guidance, ...chosen.examples.map(s =>
    [s.name + " · " + s.source, s.provenance, s.layout, s.type, "Try " + s.proposal, "Check " + s.tradeoff].join("\n"))].join("\n");
  const context = [`Visual reference category — ${brief.label}`, `Brand — ${brief.brand.trim()}`, `Headline — ${brief.headline.trim()}`, `Primary action — ${brief.action.trim()}`, notes.trim(), evidence].filter(Boolean).join("\n");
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
          <Link className="font-medium underline" href={"/references/" + s.id}>{s.name}</Link>
          <p className="my-1">{s.layout}</p>
          <p className="text-sm text-muted">{s.provenance}</p>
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
        <p className="text-sm">The sample layouts below stay illustrative. Replace the sample words with your own. Only the selected reference IDs go to Studio.</p>
        <div className="flex flex-wrap gap-3">
          {/* The signed-out Studio gate strips queries. Build a same-site return from reviewed IDs only. */}
          <Link prefetch={false} className="btn-primary min-h-12" href={"/login?next=" + encodeURIComponent("/studio?refs=" + chosen.ids)}>Choose a Studio project</Link>
          <Link className="btn-ghost min-h-12" href="/redesign">Clear selection</Link>
        </div>
      </aside>}
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="eyebrow hidden sm:flex">Design directions</p>
          <h1 className="sm:mt-4 font-heading text-[32px] leading-tight tracking-tight sm:text-5xl lg:text-6xl">One brief. <em className="text-accent">Three directions.</em></h1>
          <p className="mt-2 max-w-xl leading-relaxed text-muted sm:text-lg">Try your own words in three layouts. <span className="hidden sm:inline">Choose a direction to take its design spec into your project.</span></p>
        </div>
        <div role="group" aria-label="Example projects" className="flex flex-wrap gap-1 rounded-2xl border border-line/60 bg-surface p-1">
          {BRIEFS.map(sample => <button key={sample.photo} type="button" aria-pressed={sample.photo === brief.photo}
            onClick={() => { setBrief(sample); setSelected(undefined); }}
            className="min-h-10 rounded-xl px-2.5 text-sm text-muted hover:text-ink aria-pressed:bg-accent aria-pressed:text-accent-ink sm:px-4">{sample.label}</button>)}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-[1fr_1.35fr] gap-2 sm:mt-7 sm:grid-cols-[1fr_2fr_1.3fr] sm:gap-4">
        {([["brand", "Brand", 26], ["headline", "Headline", 56], ["action", "Button text", 26]] as const).map(([key, label, limit]) => (
          <label key={key} className={`min-w-0 text-sm text-muted ${key === "headline" ? "col-span-full row-start-1 sm:col-span-1 sm:row-auto" : ""}`}>{label}
            <input value={brief[key]} maxLength={limit} required
              onChange={event => setBrief({ ...brief, [key]: event.target.value })}
              className="mt-1.5 block h-11 w-full rounded-lg border border-line/70 bg-surface px-3 text-base text-ink" />
          </label>
        ))}
      </div>
      {!ready && <p role="status" className="mt-2 text-sm text-accent">Fill in all three fields to copy or download your brief.</p>}

      <div className="mt-4 flex gap-2 lg:hidden" role="group" aria-label="Preview a layout">
        {directions.map((d, i) => <button key={d.id} type="button" aria-pressed={visible === i} onClick={() => { setVisible(i); setSelected(undefined); }}
          className="min-h-10 flex-1 border-b-2 border-line/50 text-sm text-muted aria-pressed:border-accent aria-pressed:text-accent">{d.name}</button>)}
      </div>
      <div className="mt-3 grid gap-4 lg:mt-6 lg:grid-cols-3" role="group" aria-label="Choose a design direction">
        {directions.map((direction, i) => {
          const active = selected?.id === direction.id;
          return (
            <button type="button" key={direction.id} className={`${styles.option} ${i === visible ? "" : "hidden lg:block"}`} aria-pressed={active} aria-label={`Choose ${direction.name}`}
              onClick={() => {
                setVisible(i); setSelected(direction);
                if (window.matchMedia("(max-width: 1023px)").matches) {
                  requestAnimationFrame(() => document.getElementById("design-spec")?.focus());
                }
              }}>
              <Preview direction={direction} brief={brief} />
              <span className="flex items-center justify-between gap-3 px-4 pb-3 pt-5">
                <span className="flex items-baseline gap-2.5">
                  <span className="font-mono text-xs text-accent">0{i + 1}</span>
                  <span className="font-heading text-2xl">{direction.name}</span>
                </span>
                <span className="flex gap-1" aria-hidden="true">{direction.palette.map(color => <span key={color}
                  style={{ background: color }} className="h-4 w-4 rounded-full border border-white/20" />)}</span>
              </span>
              <span className="flex items-center justify-between gap-2 px-4 pb-4 text-sm text-muted">
                {direction.premise}
                <span className="text-accent">{active ? "Selected" : <>Choose <Arrow /></>}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div id="design-spec" tabIndex={-1} className="my-5 scroll-mt-24 [overflow-wrap:anywhere]">
        {selected && <div className="rounded-xl border border-line/60 bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-3xl">{selected.name} <span className="text-muted">/ {brief.brand}</span></h2>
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
      <Link href="/references" className="btn-ghost my-4">Study real sites in Tact</Link>
      <details className="rounded-xl border border-line/60 px-4 text-sm">
        <summary className="cursor-pointer py-4 text-accent">Reference library · {sources.length} of 6 included <span className="ml-2 hidden text-muted lg:inline">Refero · React Bits · Scrolltide · Landingfolio · Navbar Gallery · CTA Gallery</span></summary>
        <p className="max-w-3xl leading-relaxed text-muted">Choose optional external sources for your agent to explore. These links guide the brief. The previews use Tact’s own layouts and sample photography.</p>
        <div className="my-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SOURCES.map(source => <div key={source.name} className="border-t border-line/40 pt-4">
            <label className="flex min-h-9 cursor-pointer items-center gap-2">
              <input className="size-4 accent-accent" type="checkbox" checked={!excluded.includes(source.name)}
                onChange={event => setExcluded(event.target.checked ? excluded.filter(n => n !== source.name) : [...excluded, source.name])} />
              {source.role}
            </label>
            <a href={source.url} target="_blank" rel="noopener noreferrer" className="link-underline text-accent">{source.name} <Arrow /></a>
            <p className="mt-2 leading-relaxed text-muted">{source.study}</p>
          </div>)}
        </div>
      </details>
      <label className="mt-5 block text-sm text-muted">Project notes and reference links (optional)
        <textarea className="mt-2 block w-full resize-y rounded-lg border border-line/70 bg-surface px-3 py-2.5 text-base text-ink" rows={2}
          maxLength={480} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Who is this for? Which colors, content or interactions should stay?" />
      </label>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {ready && selected && <>
          <button type="button" className="btn-primary" onClick={() => saveSpec(spec)}>Download DESIGN.md ↓</button>
          <CopyButton key={build} value={build} label="Copy build prompt" className="btn-ghost" />
        </>}
        {ready && <CopyButton key={comparison} value={comparison} label="Copy three-option prompt" className={selected ? "btn-ghost" : "btn-primary"} />}
        <span className="text-xs text-muted">Edits stay in this tab. Nothing is sent to an agent.</span>
      </div>
      {ready && <details className="mt-4 text-sm text-muted">
        <summary className="cursor-pointer py-2 text-accent">{selected ? "Read DESIGN.md" : "Preview the comparison prompt"}</summary>
        <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-surface p-4 text-sm leading-relaxed [overflow-wrap:anywhere]">{selected ? spec : comparison}</pre>
      </details>}
    </section>
  );
}
