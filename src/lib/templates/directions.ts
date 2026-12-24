import { esc, pictures, type Picture } from "./parts";
import { photoFrame } from "./photo-frames";
import type { DirectionId, Feature, PageDoc } from "./types";

/**
 * Eight art directions. A direction is a whole system, not a colourway: it
 * decides the hero's form, how a list of features is built, how a sequence of
 * steps is shown, what a list row, a question, a price and the closing look
 * like, the type scale and weight, the density, the container, how a photograph
 * is framed, what a button looks like and where the one bold move goes. The
 * subject decides everything else: the words, the photograph, the palette and
 * the typefaces.
 *
 * Each direction draws its own sections. None of them prints an uppercase
 * label over a heading, an icon beside a feature, a chart, a sticker or a
 * scrolling strip, and at most one thing on a page moves on a loop.
 *
 * The ids and the idea of each direction match `src/data/design-directions.ts`,
 * which is what design_page hands to an agent.
 */

/** What the renderer hands a hero: the page's own words, already escaped. */
export interface HeroBody {
  /** The short line above the headline, or "". Only some directions print it. */
  eyebrow: string;
  /** The `<h1>`. */
  h1: string;
  /** The lede, the actions or the form, and the reassurance line. */
  rest: string;
  /** One true fact the page states elsewhere: what its prices are called, one of them by name, and the price. For directions that set one beside the picture. */
  fact: { label: string; name: string; value: string } | null;
  /** The page's own prices as a small table, for the direction that opens with a specification. */
  spec: { caption: string; rows: [name: string, value: string][] } | null;
}

/** A section's anchor and its heading, in the subject's own words. */
export interface SectionHead {
  id: string;
  title: string;
}

export interface Direction {
  label: string;
  blurb: string;
  /** What the hero opens with when the subject is software: its product screen, or its photograph. */
  lead: "photo" | "screen";
  /** Custom properties this direction sets: container, spacing, type scale, corners, the closing panel. */
  tokens: string;
  css: string;
  hero: (doc: PageDoc, body: HeroBody, picture: Picture | null) => string;
  features: (doc: PageDoc, head: SectionHead, items: Feature[]) => string;
  steps: (doc: PageDoc, head: SectionHead, items: Feature[]) => string;
  /** The picture band: the page's second picture beside the brand's line. */
  band: (doc: PageDoc, picture: Picture) => string;
}

const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";

const open = (cls: string, head: SectionHead) =>
  `<section class="section ${cls}" id="${head.id}" aria-labelledby="${head.id}-h"><div class="wrap"><h2 id="${head.id}-h">${esc(head.title)}</h2>`;
const close = `</div></section>`;

const cells = (items: Feature[], tag: "article" | "li" = "article") =>
  items.map((item) => `<${tag}><h3>${esc(item.title)}</h3><p>${esc(item.body)}</p></${tag}>`).join("");

const eyebrow = (body: HeroBody, mono = false) => (body.eyebrow ? `<p class="eyebrow${mono ? " mono" : ""}">${body.eyebrow}</p>` : "");

const figure = (cls: string, picture: Picture) => `<div class="${cls} is-${picture.kind}">${picture.html}</div>`;

/** The brand's line, set large, beside the page's second picture. */
const bandOf = (cls: string, doc: PageDoc, picture: Picture) =>
  `<section class="${cls}" aria-label="${esc(doc.brand.name)} in short"><div class="wrap">${figure("band-pic", picture)}<p class="say" style="--lw:${Math.max(6, ...doc.brand.tagline.split(/[\s-]+/).map((word) => word.length))}">${esc(doc.brand.tagline)}</p></div></section>`;

/** Prices as ruled columns, for the directions that rule their lists and never box them. */
const RULED_TIERS = `.tier{border:0;border-top:1px solid var(--text);border-radius:0;background:none;padding:1.4rem 0 0}.tier.on{box-shadow:none;border-top-width:4px;padding-top:calc(1.4rem - 3px)}`;

/* --------------------------------------------------------------- cinematic */

const cinematic: Direction = {
  label: "Cinematic",
  blurb: "A full-bleed photograph that settles once, the title on a solid panel, wide quiet sections.",
  lead: "photo",
  tokens:
    "--wrap:1200px;--pad:clamp(4.5rem,8.5vw,7.5rem);--h1:clamp(2.5rem,5.4vw,4.6rem);--h2:clamp(1.9rem,3.6vw,3rem);--w-h:500;--lh-h:1.06;--measure:56ch;--r-nav:var(--r-control);--panel-bg:var(--surface);--panel-fg:var(--text)",
  hero: (doc, body, picture) =>
    `<section class="ci-hero" id="top"${picture?.kind === "photo" ? (photoFrame(doc.images?.hero?.src).clear ? "" : " data-below") : " data-bare"}>${picture?.kind === "photo" ? `<div class="ci-photo">${picture.html}</div>` : ""}<div class="wrap"><div class="ci-in">${body.h1}${body.rest}</div>${
      picture?.kind === "screen" ? figure("ci-screen", picture) : ""
    }</div></section>`,
  features: (_doc, head, items) => `${open("ci-feat", head)}<div class="ci-grid">${cells(items)}</div>${close}`,
  steps: (_doc, head, items) => `${open("ci-steps", head)}<ol class="ci-seq">${cells(items, "li")}</ol>${close}`,
  band: (doc, picture) => bandOf("ci-band", doc, picture),
  css: `.ci-hero{position:relative;isolation:isolate;overflow:hidden;background:var(--bg)}
.ci-hero[data-bare]{background:var(--surface);padding:clamp(2.5rem,6vw,5rem) 0}
.ci-photo{height:clamp(17rem,54vh,34rem);overflow:hidden}
.ci-in h1{font-size:clamp(2.3rem,3.9vw,3.6rem)}
@media(min-width:1000px){.ci-hero:not([data-bare],[data-below]){display:grid;align-items:end;min-height:min(88vh,52rem);padding-block:5rem 3.5rem}
.ci-hero:not([data-bare],[data-below]) .ci-photo{position:absolute;inset:0;z-index:-1;height:auto}
.ci-hero:not([data-bare],[data-below]) .ci-in{max-width:min(34rem,44vw)}
.ci-hero[data-below] .ci-in{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);column-gap:4rem;align-items:start}.ci-hero[data-below] .ci-in h1{grid-row:1/span 4;font-size:clamp(2.6rem,4.8vw,4.4rem)}.ci-hero[data-below] .ci-in .lede{margin-top:0}}
@media(prefers-reduced-motion:no-preference){.ci-photo .ph{animation:ci-settle 1.8s cubic-bezier(.2,.7,.2,1) both}}
@keyframes ci-settle{from{transform:scale(1.04)}}
.ci-in{background:var(--bg);padding:clamp(1.75rem,3.2vw,2.75rem)}
.ci-hero:is([data-below],[data-bare]) .ci-in{padding-inline:0}.ci-hero[data-bare] .ci-in{background:none}
@media(max-width:999px){.ci-in{padding-inline:0}}
.ci-in .lede{margin-top:1.1rem}
.ci-screen{margin-top:2rem}
.btn-ghost{border-color:transparent;padding-inline:.25rem;text-decoration:underline;text-underline-offset:.3em;text-decoration-thickness:1px}
.ci-grid{display:grid;gap:clamp(2rem,4vw,3.5rem) clamp(1.5rem,4vw,4rem);grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr))}
.ci-grid article{border-top:1px solid var(--text);padding-top:1.2rem}
.ci-grid h3,.rows :is(h2,h3){font-size:1.4rem;font-weight:var(--w-h);letter-spacing:-.01em;line-height:1.2}
.ci-grid p{color:var(--muted);margin-top:.6rem;max-width:38ch}
.ci-steps{background:var(--surface)}
.ci-seq{list-style:none;margin-bottom:0;padding:0;counter-reset:s;display:grid;gap:2.5rem clamp(1.5rem,4vw,4rem);grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))}
.ci-seq li{counter-increment:s}
.ci-seq li::before{content:counter(s);display:block;font-family:var(--font-heading);font-weight:var(--w-h);font-size:clamp(3rem,6vw,4.5rem);line-height:1;margin-bottom:1rem}
.ci-seq h3{font-size:1.3rem;font-weight:var(--w-h)}.ci-seq p{color:var(--muted);margin-top:.5rem;max-width:32ch}
.ci-band{background:var(--text);color:var(--bg);--focus:var(--bg);padding-block:var(--pad)}
.ci-band .wrap{display:grid;gap:clamp(2rem,5vw,4.5rem);align-items:center}
.ci-band .say{font-family:var(--font-heading);font-weight:var(--w-h);font-size:clamp(1.9rem,4.4vw,3.6rem);line-height:1.1;letter-spacing:-.02em;max-width:18ch}
.ci-band .band-pic.is-photo{aspect-ratio:4/3;overflow:hidden}
@media(min-width:860px){.ci-band .wrap{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr)}}
${RULED_TIERS}`,
};

/* ----------------------------------------------------------------- atelier */

const atelier: Direction = {
  label: "Atelier",
  blurb: "A rounded photograph with one small card that states one fact, soft tinted cards, pill buttons.",
  lead: "photo",
  tokens: "--wrap:1140px;--pad:clamp(3.5rem,7vw,5.75rem);--h1:clamp(2.4rem,4.8vw,3.9rem);--w-h:600;--lh-h:1.08",
  hero: (_doc, body, picture) =>
    `<section class="at-hero" id="top"><div class="wrap"><div class="at-copy">${eyebrow(body)}${body.h1}${body.rest}</div>${
      picture
        ? `<div class="at-pic is-${picture.kind}">${picture.html}${body.fact ? `<p class="at-fact"><span>${body.fact.label}</span><b>${body.fact.name}, ${body.fact.value}</b></p>` : ""}</div>`
        : ""
    }</div></section>`,
  features: (_doc, head, items) => `${open("at-feat", head)}<div class="at-cards">${cells(items)}</div>${close}`,
  steps: (_doc, head, items) => `${open("at-steps", head)}<ol class="at-seq">${cells(items, "li")}</ol>${close}`,
  band: (doc, picture) => bandOf("at-band", doc, picture),
  css: `.at-hero{padding:clamp(2.5rem,6vw,5rem) 0 clamp(3rem,7vw,5.5rem)}
.at-hero>.wrap{display:grid;gap:clamp(2.25rem,5vw,4.5rem);align-items:center}
.at-hero .lede{margin-top:1.2rem}
.at-pic{position:relative}
.at-pic.is-photo .ph{aspect-ratio:4/5;max-height:38rem;border-radius:calc(var(--r-card) + 10px)}
.at-pic .screen{border-radius:calc(var(--r-card) + 4px)}
.at-fact{position:absolute;left:.9rem;bottom:.9rem;display:grid;gap:.1rem;background:var(--bg);border:1px solid var(--border);border-radius:var(--r-card);padding:.8rem 1.1rem;font-size:.95rem;max-width:17rem;line-height:1.3}
.at-fact span{color:var(--muted);font-size:.86rem}
.at-pic.is-screen .at-fact{position:static;margin-top:1rem;display:inline-grid}
@media(min-width:960px){.at-hero>.wrap{grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr)}.at-hero>.wrap>:only-child{grid-column:1/-1}.at-fact{left:-1.5rem;bottom:2rem}
.lh1 .at-hero>.wrap>.at-copy:not(:only-child){order:2}.lh1 .at-fact{left:auto;right:-1.5rem}
.lh2 .at-hero>.wrap{grid-template-columns:minmax(0,1.25fr) minmax(0,.75fr)}}
.btn{border-radius:999px}
.at-cards{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,18.5rem),1fr))}
.at-cards article{background:var(--surface);border:1px solid var(--border);border-radius:var(--r-card);padding:1.6rem 1.5rem 1.75rem}
.at-cards p{color:var(--muted);margin-top:.5rem}
.at-seq{list-style:none;margin-bottom:0;padding:0;counter-reset:s;display:grid;gap:2rem 1.5rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))}
.at-seq li{counter-increment:s;position:relative;padding-top:3.4rem}
.at-seq li::before{content:counter(s);position:absolute;top:0;left:0;display:grid;place-items:center;width:2.4rem;height:2.4rem;border-radius:50%;background:var(--accent);color:var(--accent-text);font-weight:600}
.at-seq li::after{content:"";position:absolute;top:1.2rem;left:3.1rem;right:-.75rem;height:1px;background:var(--border)}
.at-seq li:last-child::after{display:none}
.at-seq p{color:var(--muted);margin-top:.4rem;max-width:34ch}
@media(max-width:700px){.at-seq li::after{display:none}}
.at-band{background:var(--surface);padding-block:var(--pad)}
.at-band .wrap{display:grid;gap:clamp(2rem,5vw,4rem);align-items:center}
.at-band .say{font-family:var(--font-heading);font-weight:var(--w-h);font-size:clamp(1.7rem,3.6vw,2.9rem);line-height:1.15;letter-spacing:-.02em;max-width:20ch}
.at-band .band-pic.is-photo{aspect-ratio:5/4;overflow:hidden;border-radius:calc(var(--r-card) + 10px)}
@media(min-width:860px){.at-band .wrap{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
.rows{border-top:0;display:grid;gap:.75rem}
.rows li,.qa details{background:var(--surface);border:1px solid var(--border);border-radius:var(--r-card)}
.rows li{padding:1.2rem 1.4rem}
.qa{border-top:0;display:grid;gap:.6rem}.qa details{padding:0 1.25rem}
.tier{background:var(--surface)}
.of-shelf li{border-radius:var(--r-card)}`,
};

/* --------------------------------------------------------------- editorial */

const editorial: Direction = {
  label: "Editorial",
  blurb: "A very large headline over a hairline rule, the photograph stacked below, ruled rows and no boxes.",
  lead: "screen",
  tokens:
    "--wrap:1280px;--pad:clamp(3.5rem,6.5vw,5.5rem);--measure:62ch;--h1:clamp(2.9rem,7.4vw,6.4rem);--h2:clamp(1.9rem,3.4vw,2.9rem);--w-h:500;--lh-h:1.02;--track:-.025em;--r-nav:var(--r-control);--panel-bg:transparent;--panel-fg:var(--text)",
  hero: (_doc, body, picture) =>
    `<section class="ed-hero" id="top"><div class="wrap">${eyebrow(body)}${body.h1}<div class="ed-sub"><div class="ed-rest">${body.rest}</div></div>${picture ? figure("ed-pic", picture) : ""}</div></section>`,
  features: (_doc, head, items) => `${open("ed-feat", head)}<ul class="ed-rows">${cells(items, "li")}</ul>${close}`,
  steps: (_doc, head, items) => `${open("ed-steps", head)}<ol class="ed-seq">${items.map((item) => `<li><div><h3>${esc(item.title)}</h3><p>${esc(item.body)}</p></div></li>`).join("")}</ol>${close}`,
  band: (doc, picture) => bandOf("ed-band", doc, picture),
  css: `.ed-hero{padding:clamp(2.5rem,6vw,5rem) 0 0}
.ed-hero h1{max-width:16ch}
.ed-sub{border-top:1px solid var(--text);margin-top:clamp(1.75rem,4vw,3rem);padding-top:1.5rem;display:grid}
.ed-pic{margin-top:clamp(2.5rem,5vw,4rem)}
.ed-pic.is-screen{max-width:58rem}.ed-pic.is-screen .screen{border-color:var(--text);border-radius:0}
.ed-pic.is-photo{aspect-ratio:4/3;overflow:hidden}
@media(min-width:760px){.ed-pic.is-photo{aspect-ratio:21/9}}
@media(min-width:900px){.ed-sub{grid-template-columns:minmax(0,1fr) minmax(0,34rem)}.ed-rest{grid-column:2}.lh1 .ed-rest{grid-column:1}.lh2 .ed-hero h1{max-width:13ch}}
.btn-ghost{border-color:transparent;padding-inline:.25rem;text-decoration:underline;text-underline-offset:.3em;text-decoration-thickness:1px}
.ed-rows{list-style:none;margin-bottom:0;padding:0;border-top:1px solid var(--text)}
.ed-rows li{display:grid;gap:.4rem 2.5rem;padding:1.5rem 0;border-bottom:1px solid var(--border)}
.ed-rows h3,.ed-seq h3,.rows :is(h2,h3){font-size:clamp(1.3rem,2.2vw,1.75rem);font-weight:var(--w-h);letter-spacing:-.015em;line-height:1.15}
.ed-rows p{color:var(--muted);max-width:var(--measure)}
@media(min-width:800px){.ed-rows li{grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);align-items:baseline}}
.ed-seq{list-style:none;margin-bottom:0;padding:0;counter-reset:s;display:grid;gap:0}
.ed-seq li{counter-increment:s;display:grid;grid-template-columns:clamp(3.25rem,9vw,7rem) minmax(0,1fr);align-items:start;padding:1.5rem 0;border-top:1px solid var(--border)}
.ed-seq li:first-child{border-top-color:var(--text)}
.ed-seq li::before{content:counter(s);font-family:var(--font-heading);font-weight:var(--w-h);font-size:clamp(2.6rem,6vw,4.5rem);line-height:.9;letter-spacing:-.03em}
.ed-seq p{color:var(--muted);margin-top:.4rem;max-width:var(--measure)}
.ed-band{padding-block:clamp(1rem,3vw,2rem)}
.ed-band .wrap{display:grid;gap:clamp(2rem,5vw,4rem);align-items:center;border-block:1px solid var(--text);padding-block:clamp(2rem,5vw,3.5rem)}
.ed-band .say{font-family:var(--font-heading);font-weight:var(--w-h);font-size:clamp(2rem,5vw,4.2rem);line-height:1.04;letter-spacing:-.025em;max-width:16ch}
.ed-band .band-pic.is-photo{aspect-ratio:4/5;overflow:hidden;max-width:24rem}
@media(min-width:860px){.ed-band .wrap{grid-template-columns:minmax(0,1.5fr) minmax(0,1fr)}.ed-band .band-pic{order:2;justify-self:end;width:100%}}
.lc2 .final>.wrap{padding-inline:0;border-block:1px solid var(--text);border-radius:0}.lc2 .final .btn-primary{color:var(--bg)}
${RULED_TIERS}`,
};

/* ----------------------------------------------------------------- kinetic */

const kinetic: Direction = {
  label: "Kinetic",
  blurb: "A bento of unequal panels, one of them slowly moving in the hero, pill buttons, big tight type.",
  lead: "screen",
  tokens:
    "--wrap:1200px;--pad:clamp(3rem,6vw,5rem);--h1:clamp(2.5rem,5.8vw,4.9rem);--h2:clamp(1.9rem,3.8vw,3.1rem);--w-h:600;--lh-h:1.04;--track:-.03em;--panel-bg:var(--surface);--panel-fg:var(--text)",
  hero: (_doc, body, picture) =>
    `<section class="ki-hero" id="top"><div class="wrap"><div class="ki-lead">${body.h1}${body.rest}</div>${picture ? figure("ki-pic", picture) : ""}${
      body.fact ? `<p class="ki-fact"><b>${body.fact.value}</b><span>${body.fact.label}: ${body.fact.name}</span></p>` : ""
    }</div></section>`,
  features: (_doc, head, items) => `${open("ki-feat", head)}<div class="ki-bento">${cells(items)}</div>${close}`,
  steps: (_doc, head, items) => `${open("ki-steps", head)}<ol class="ki-seq">${cells(items, "li")}</ol>${close}`,
  band: (doc, picture) => bandOf("ki-band", doc, picture),
  css: `.ki-hero{padding:clamp(1.25rem,3vw,2rem) 0 clamp(2rem,5vw,4rem)}
.ki-hero>.wrap{display:grid;gap:.9rem}
.ki-hero>.wrap>*{border-radius:calc(var(--r-card) + 10px);min-width:0}
.ki-lead{background:var(--surface);border:1px solid var(--border);padding:clamp(1.75rem,5vw,4rem);display:flex;flex-direction:column;justify-content:flex-end;min-height:clamp(20rem,48vw,34rem)}
.ki-lead:only-child{min-height:0}
.ki-lead .lede{margin-top:1.2rem}
.ki-pic{overflow:hidden;border:1px solid var(--border);min-height:16rem}
.ki-pic.is-screen{display:grid;align-items:center;background:var(--surface);padding:clamp(.75rem,2vw,1.25rem)}
.ki-fact{margin:0;background:var(--accent);color:var(--accent-text);padding:1.25rem 1.5rem;display:grid;align-content:end;gap:.2rem}
.ki-fact b{font-family:var(--font-heading);font-size:clamp(1.7rem,3.4vw,2.5rem);font-weight:var(--w-h);letter-spacing:-.02em;line-height:1.05}
@media(min-width:960px){.ki-hero>.wrap{grid-template-columns:minmax(0,1.45fr) minmax(0,1fr);grid-template-rows:1fr auto}.ki-lead{grid-row:1/span 2}.ki-lead:only-child{grid-column:1/-1}.ki-lead+:last-child{grid-row:1/span 2}
.lh1 .ki-hero>.wrap:has(.ki-lead:not(:only-child)){grid-template-columns:minmax(0,1fr) minmax(0,1.45fr)}.lh1 .ki-lead:not(:only-child){grid-column:2}}
@media(prefers-reduced-motion:no-preference){.ki-pic.is-photo .ph{animation:ki-pan 28s ease-in-out infinite alternate}
.ki-pic ol.screen-steps.n3{position:relative;grid-auto-rows:1fr}
.ki-pic ol.screen-steps.n3::after{content:"";position:absolute;inset:0 0 auto;height:calc((100% - 1rem)/3);border:2px solid var(--accent);border-radius:min(var(--r-control),8px);pointer-events:none;animation:ki-walk 9s steps(1,end) infinite}}
@keyframes ki-pan{to{transform:scale(1.07)}}
@keyframes ki-walk{0%{transform:translateY(0)}33.3%{transform:translateY(calc(100% + .5rem))}66.6%{transform:translateY(calc(200% + 1rem))}}
.btn{border-radius:999px}
.ki-bento{display:grid;gap:.9rem}
.ki-bento article{background:var(--surface);border:1px solid var(--border);border-radius:calc(var(--r-card) + 4px);padding:clamp(1.25rem,2.6vw,2rem);min-height:10.5rem;display:flex;flex-direction:column;justify-content:flex-end}
.ki-bento h3,.rows :is(h2,h3){font-size:1.3rem;letter-spacing:-.015em}
.ki-bento p{color:var(--muted);margin-top:.45rem;max-width:44ch}
@media(min-width:820px){.ki-bento{grid-template-columns:repeat(6,minmax(0,1fr))}.ki-bento article{grid-column:span 2}
.ki-bento article:nth-child(6n+1),.ki-bento article:nth-child(6n+4){grid-column:span 4}
.ki-bento article:nth-child(6n+5),.ki-bento article:nth-child(6n+6){grid-column:span 3}
.ki-bento article:nth-child(6n+5):last-child,.ki-bento article:nth-child(6n+1):last-child{grid-column:span 6}
.ki-bento article:nth-child(6n+1) h3,.ki-bento article:nth-child(6n+4) h3{font-size:clamp(1.5rem,2.6vw,2.1rem)}}
.ki-seq{list-style:none;margin-bottom:0;padding:0;counter-reset:s;display:grid;gap:.9rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))}
.ki-seq li{counter-increment:s;border-top:3px solid var(--text);padding:1.1rem 0 0}
.ki-seq li::before{content:counter(s);display:block;font-family:var(--font-heading);font-weight:var(--w-h);font-size:clamp(2.4rem,5vw,3.6rem);line-height:1;letter-spacing:-.03em;margin-bottom:.9rem}
.ki-seq p{color:var(--muted);margin-top:.4rem;max-width:34ch}
.ki-band{padding-block:clamp(1rem,3vw,2rem)}
.ki-band .wrap{display:grid;gap:clamp(1.5rem,4vw,3rem);align-items:center;background:var(--surface);border:1px solid var(--border);border-radius:calc(var(--r-card) + 10px);padding:clamp(1.25rem,3vw,2.5rem)}
.ki-band .say{font-family:var(--font-heading);font-weight:var(--w-h);font-size:clamp(1.8rem,4vw,3.2rem);line-height:1.06;letter-spacing:-.03em;max-width:18ch}
.ki-band .band-pic.is-photo{aspect-ratio:16/10;overflow:hidden;border-radius:var(--r-card)}
@media(min-width:860px){.ki-band .wrap{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr)}}
.rows{border-top:0;display:grid;gap:.9rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr))}
.rows li{display:block;background:var(--surface);border:1px solid var(--border);border-radius:calc(var(--r-card) + 4px);padding:1.4rem 1.5rem}
.rows li p{margin-top:.4rem}
@media(min-width:1000px){.rows:has(>li:nth-child(4):last-child){grid-template-columns:repeat(2,minmax(0,1fr))}}
.qa{border-top:0;display:grid;gap:.6rem}
.qa details{background:var(--surface);border:1px solid var(--border);border-radius:var(--r-card);padding:0 1.25rem}
.tier{background:var(--surface);border-radius:calc(var(--r-card) + 4px)}
.offer>.wrap{background:var(--text);color:var(--bg);--muted:color-mix(in srgb,var(--bg) 78%,var(--text));--border:color-mix(in srgb,var(--bg) 26%,var(--text));--surface:color-mix(in srgb,var(--bg) 9%,var(--text));--focus:var(--bg);border-radius:calc(var(--r-card) + 10px);padding:clamp(1.75rem,5vw,4rem) clamp(1.25rem,4vw,3.5rem)}
.offer{padding-block:clamp(1rem,3vw,2rem)}.offer :is(.of-list,.of-sequence){border-top-color:var(--border)}.offer .of-week :is(h2,h3){border-bottom-color:currentColor}.offer .of-shelf li{border-radius:var(--r-card)}.offer .of-shelf li:nth-child(n){border-top:0}
.lc2 .final>.wrap{border:1px solid var(--border);border-radius:calc(var(--r-card) + 10px)}`,
};

/* ----------------------------------------------------------------- product */

const product: Direction = {
  label: "Product",
  blurb: "A split hero with one framed picture that carries the page's only shadow, a sticky heading beside a flat list.",
  lead: "screen",
  tokens: "--wrap:1160px;--pad:clamp(3.5rem,7vw,5.75rem);--h1:clamp(2.3rem,4.4vw,3.6rem);--w-h:600;--lh-h:1.1",
  hero: (_doc, body, picture) =>
    `<section class="pr-hero" id="top"><div class="wrap"><div class="pr-copy">${eyebrow(body)}${body.h1}${body.rest}</div>${picture ? figure("pr-frame", picture) : ""}</div></section>`,
  features: (_doc, head, items) => `${open("pr-feat", head)}<div class="pr-list">${cells(items)}</div>${close}`,
  steps: (_doc, head, items) => `${open("pr-steps", head)}<ol class="pr-seq">${cells(items, "li")}</ol>${close}`,
  band: (doc, picture) => bandOf("pr-band", doc, picture),
  css: `.pr-hero{padding:clamp(3rem,7vw,6rem) 0 clamp(3rem,7vw,5.5rem)}
.pr-hero>.wrap{display:grid;gap:clamp(2.25rem,5vw,4.5rem);align-items:center}
.pr-hero .lede{margin-top:1.2rem}
.pr-frame{border-radius:calc(var(--r-card) + 4px);overflow:hidden;box-shadow:0 0 0 1px var(--border),0 34px 60px -34px color-mix(in srgb,var(--text) 55%,transparent)}
.pr-frame.is-photo{aspect-ratio:4/3}
.pr-frame .screen{border:0;border-radius:0}
@media(min-width:960px){.pr-hero>.wrap{grid-template-columns:minmax(0,1fr) minmax(0,1.08fr)}.pr-hero>.wrap>:only-child{grid-column:1/-1}
.lh1 .pr-hero>.wrap>.pr-copy:not(:only-child){order:2}
.lh2 .pr-hero>.wrap{grid-template-columns:minmax(0,1.2fr) minmax(0,.9fr)}}
.pr-list{display:grid;gap:0 clamp(1.5rem,3vw,3rem);grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr))}
.pr-list article{border-top:1px solid var(--border);padding:1.3rem 0 1.6rem}
.pr-list p{color:var(--muted);margin-top:.4rem}
@media(min-width:960px){.pr-feat>.wrap{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2.1fr);column-gap:clamp(2rem,5vw,5rem);align-items:start}
.pr-feat>.wrap>h2{position:sticky;top:6rem}.pr-feat>.wrap>h2+*{margin-top:0}}
.pr-steps{background:var(--surface)}
.pr-seq{list-style:none;margin-bottom:0;padding:0;counter-reset:s;display:grid;gap:2rem clamp(1.5rem,3vw,3rem);grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))}
.pr-seq li{counter-increment:s;border-top:1px solid var(--text);padding-top:1rem}
.pr-seq li::before{content:"Step " counter(s);display:block;color:var(--muted);font-size:.92rem;margin-bottom:.5rem}
.pr-seq p{color:var(--muted);margin-top:.4rem;max-width:36ch}
.pr-band{padding-block:var(--pad)}
.pr-band .wrap{display:grid;gap:clamp(2rem,5vw,4.5rem);align-items:center}
.pr-band .say{font-family:var(--font-heading);font-weight:var(--w-h);font-size:clamp(1.7rem,3.4vw,2.7rem);line-height:1.15;letter-spacing:-.02em;max-width:20ch}
.pr-band .band-pic{border-radius:var(--r-card);overflow:hidden;border:1px solid var(--border)}
.pr-band .band-pic.is-photo{aspect-ratio:3/2}
.pr-band .band-pic .screen{border:0;border-radius:0}
@media(min-width:860px){.pr-band .wrap{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr)}}`,
};

/* ------------------------------------------------------------------ poster */

const poster: Direction = {
  label: "Poster",
  blurb: "A hero flooded with the accent colour, heavy capitals, thick rules and one outlined picture with a hard offset shadow.",
  lead: "screen",
  tokens:
    "--wrap:1240px;--pad:clamp(3rem,6vw,5rem);--h1:clamp(2.6rem,7.6vw,6.6rem);--h2:clamp(2rem,5vw,3.8rem);--w-h:800;--lh-h:.96;--track:-.02em;--r-control:0px;--r-card:0px;--r-nav:0px;--panel-bg:var(--surface);--panel-fg:var(--text)",
  hero: (_doc, body, picture) =>
    `<section class="po-hero" id="top"><div class="wrap">${body.h1}<div class="po-row"><div class="po-rest">${body.rest}</div>${picture ? figure("po-obj", picture) : ""}</div></div></section>`,
  features: (_doc, head, items) => `${open("po-feat", head)}<div class="po-blocks">${cells(items)}</div>${close}`,
  steps: (_doc, head, items) => `${open("po-steps", head)}<ol class="po-seq">${cells(items, "li")}</ol>${close}`,
  band: (doc, picture) => bandOf("po-band", doc, picture),
  css: `h1,h2{text-transform:uppercase}
.po-hero{background:var(--accent);color:var(--accent-text);--focus:var(--accent-text);padding:clamp(2rem,5vw,4rem) 0 clamp(3rem,7vw,5.5rem)}
.po-hero .note{color:inherit}.po-hero .btn-primary{background:var(--accent-text);color:var(--accent);border-color:var(--accent-text)}.po-hero .btn-primary:hover{background:var(--accent-text);opacity:.88}
.po-hero .btn-ghost{border-color:currentColor}.po-hero .form input{border:3px solid var(--text)}
.po-hero h1{max-width:15ch}
.page-head h1{font-size:min(var(--h1),9vw)}
.po-row{display:grid;gap:clamp(2rem,5vw,4rem);align-items:start;margin-top:clamp(1.75rem,4vw,3rem);border-top:3px solid currentColor;padding-top:clamp(1.5rem,3vw,2.5rem)}
.po-rest .lede{color:inherit;font-size:1.2em}
.po-obj{border:3px solid var(--text);box-shadow:10px 10px 0 var(--text);margin:0 10px 10px 0}
.po-obj.is-photo{aspect-ratio:4/3;overflow:hidden}
.po-obj .screen{border:0;border-radius:0}
@media(min-width:900px){.po-row{grid-template-columns:minmax(0,1fr) minmax(0,1.15fr)}.po-row>:only-child{grid-column:1/-1}.lh1 .po-rest:not(:only-child){order:2}}
.btn{border-radius:0;border-width:3px;font-weight:800;text-transform:uppercase;letter-spacing:.01em;min-height:3.3rem;padding-inline:1.6rem}
.btn-primary,.btn-ghost{border-color:var(--text)}
.nav{border-bottom:3px solid var(--text)}
.po-blocks{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,21rem),1fr));column-gap:clamp(1.5rem,3vw,3rem);border-top:3px solid var(--text)}
.po-blocks article{padding:1.4rem 0 1.9rem;border-bottom:3px solid var(--text)}
.po-blocks h3,.rows :is(h2,h3){font-size:clamp(1.3rem,2.4vw,1.75rem);font-weight:800;text-transform:uppercase;letter-spacing:-.01em;line-height:1.05}
.po-blocks p{margin-top:.6rem;max-width:44ch}
.po-seq{list-style:none;margin-bottom:0;padding:0;counter-reset:s;display:grid;gap:2.5rem clamp(1.5rem,3vw,3rem);grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))}
.po-seq li{counter-increment:s}
.po-seq li::before{content:counter(s);display:block;font-family:var(--font-heading);font-weight:800;font-size:clamp(5rem,11vw,8.5rem);line-height:.95;letter-spacing:-.04em;margin-bottom:1.1rem}
.po-seq h3{font-size:1.35rem;font-weight:800;text-transform:uppercase;line-height:1.05}
.po-seq p{margin-top:.5rem;max-width:34ch}
.po-band{background:var(--text);color:var(--bg);--focus:var(--bg);padding-block:var(--pad)}
.po-band .wrap{display:grid;gap:clamp(2rem,5vw,4rem);align-items:center}
.po-band .say{font-family:var(--font-heading);font-weight:800;text-transform:uppercase;font-size:min(clamp(2rem,4.8vw,4.1rem),calc(min(32rem,86vw)/(var(--lw)*.76)));line-height:.98;letter-spacing:-.02em;max-width:14ch}
.po-band .band-pic{border:3px solid var(--bg)}
.po-band .band-pic.is-photo{aspect-ratio:4/3;overflow:hidden}
.po-band .band-pic .screen{border:0;border-radius:0}
@media(min-width:860px){.po-band .wrap{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr)}.po-band .band-pic{order:2}}
[class^=of-] :is(h2,h3){font-weight:800}.of-text{color:var(--text)}:is(.of-list,.of-sequence){border-top:3px solid var(--text)}:is(.of-list,.of-sequence) li,.of-week li{border-bottom:3px solid var(--text)}.of-shelf li{border:3px solid var(--text);border-top-width:1.4rem;background:none}.of-shelf li:nth-child(n){border-color:var(--text)}
.rows{border-top:3px solid var(--text)}.rows li{border-bottom:3px solid var(--text)}.rows p{color:var(--text)}
.qa{border-top:3px solid var(--text)}.qa details{border-bottom:3px solid var(--text)}
summary{font-weight:800}
.tier{border:3px solid var(--text)}.tier.on{box-shadow:8px 8px 0 var(--accent)}
.tier :is(h2,h3){text-transform:uppercase;font-weight:800}
.lc2 .final>.wrap{border:3px solid var(--text)}
.final{border-top:3px solid var(--text)}.lc2 .final{border-top:0}
.offer>.wrap>h2{text-transform:uppercase}
.ln2 .nav{top:0;background:var(--bg)}.ln2 .nav .wrap{border:0;padding-inline:0;background:none;backdrop-filter:none}.ln2 .nav{border-bottom:3px solid var(--text)}`,
};

/* ----------------------------------------------------------------- organic */

const TINT = "color-mix(in srgb,var(--accent) 8%,var(--bg))";

const organic: Direction = {
  label: "Organic",
  blurb: "Airy and rounded, one arched photograph, soft tinted cards without borders or shadows.",
  lead: "photo",
  tokens: `--wrap:1080px;--pad:clamp(4rem,8vw,6.5rem);--h1:clamp(2.4rem,5.2vw,4.2rem);--w-h:500;--lh-h:1.1;--track:-.015em;--measure:54ch;--panel-bg:${TINT};--panel-fg:var(--text)`,
  hero: (_doc, body, picture) =>
    `<section class="or-hero" id="top"><div class="wrap"><div class="or-copy">${body.h1}${body.rest}</div>${picture ? figure("or-arch", picture) : ""}</div></section>`,
  features: (_doc, head, items) => `${open("or-feat", head)}<div class="or-cards">${cells(items)}</div>${close}`,
  steps: (_doc, head, items) => `${open("or-steps", head)}<ol class="or-seq">${cells(items, "li")}</ol>${close}`,
  band: (doc, picture) => bandOf("or-band", doc, picture),
  css: `.or-hero{padding:clamp(3.5rem,8vw,6.5rem) 0 clamp(3rem,7vw,5rem);text-align:center}
.or-hero h1{max-width:17ch;margin-inline:auto}
.or-hero .lede{margin:1.3rem auto 0}.or-hero :is(.actions,.form){justify-content:center}.or-hero .note{margin-inline:auto}
.or-arch{margin:clamp(2.5rem,6vw,4rem) auto 0}
.or-arch.is-photo{width:min(100%,33rem);aspect-ratio:4/5;overflow:hidden;border-radius:999px 999px calc(var(--r-card) + 6px) calc(var(--r-card) + 6px)}
.or-arch.is-screen{max-width:46rem}
@media(min-width:960px){:is(.lh1,.lh2) .or-hero>.wrap:has(.or-arch){text-align:left;display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);gap:clamp(2rem,5vw,5rem);align-items:center}
:is(.lh1,.lh2) .or-hero>.wrap:has(.or-arch) :is(h1,.lede,.note){margin-inline:0}:is(.lh1,.lh2) .or-hero>.wrap:has(.or-arch) :is(.actions,.form){justify-content:flex-start}:is(.lh1,.lh2) .or-hero>.wrap:has(.or-arch) .or-arch{margin:0}
.lh2 .or-hero>.wrap:has(.or-arch) .or-copy{order:2}}
.btn{border-radius:999px}
.or-cards{display:grid;gap:1.1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,17.5rem),1fr))}
.or-cards article{background:${TINT};border-radius:calc(var(--r-card) + 8px);padding:1.9rem 1.75rem 2.1rem}
.or-cards h3,.or-seq h3,.rows :is(h2,h3){font-size:1.3rem;font-weight:var(--w-h)}
.or-cards p{margin-top:.55rem;max-width:36ch}
.or-seq{list-style:none;margin-bottom:0;padding:0;counter-reset:s;display:grid;gap:1.75rem;max-width:44rem}
.or-seq li{counter-increment:s;display:grid;grid-template-columns:3rem minmax(0,1fr);column-gap:1.5rem}.or-seq li>*{grid-column:2}
@media(min-width:900px){.or-steps>.wrap{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);column-gap:4rem;align-items:start}.or-steps>.wrap>h2+*{margin-top:0}}
.or-seq li::before{content:counter(s);display:grid;place-items:center;width:3rem;height:3rem;grid-area:1/1/3/2;border-radius:50%;background:${TINT};font-family:var(--font-heading);font-size:1.25rem}
.or-seq p{color:var(--muted);margin-top:.4rem}
.or-band{background:${TINT};padding-block:var(--pad)}
.or-band .wrap{display:grid;gap:clamp(2rem,5vw,4rem);align-items:center}@media(min-width:900px){.or-band .wrap{grid-template-columns:minmax(0,1.25fr) minmax(0,1fr)}}
.or-band .say{font-family:var(--font-heading);font-weight:var(--w-h);font-size:clamp(1.8rem,4vw,3.1rem);line-height:1.15;letter-spacing:-.015em;max-width:20ch}
.or-band .band-pic.is-photo{width:min(100%,44rem);aspect-ratio:16/10;overflow:hidden;border-radius:calc(var(--r-card) + 14px)}
.or-band .band-pic.is-screen{width:min(100%,46rem)}
.rows{border-top:0;display:grid;gap:.7rem}
.rows li,.qa details{background:${TINT};border:0;border-radius:calc(var(--r-card) + 4px)}
.rows li{padding:1.3rem 1.6rem}.rows p,.qa details p{color:var(--text)}
.qa{border-top:0;display:grid;gap:.6rem}.qa details{padding:0 1.4rem}
.tier{border-color:transparent;background:${TINT};border-radius:calc(var(--r-card) + 8px)}.tier .muted{color:var(--text)}
.tier.on{box-shadow:none;border-color:var(--text)}
.of-shelf li{border-top:0!important;border-radius:999px 999px calc(var(--r-card) + 6px) calc(var(--r-card) + 6px);background:${TINT};padding-top:4.5rem;text-align:center}
.final{border-top:0}.lc2 .final>.wrap{border-radius:calc(var(--r-card) + 14px)}`,
};

/* --------------------------------------------------------------- blueprint */

const blueprint: Direction = {
  label: "Blueprint",
  blurb: "A visible grid, compact type, a specification sheet for a feature list and a figure with its caption.",
  lead: "screen",
  tokens: `--wrap:1180px;--pad:clamp(2.75rem,5vw,4.25rem);--h1:clamp(2.1rem,4vw,3.2rem);--h2:clamp(1.5rem,2.6vw,2.1rem);--h3:1.05rem;--w-h:600;--lh-h:1.12;--track:-.015em;--body:1rem;--mono:${MONO};--r-nav:0px;--panel-bg:var(--bg);--panel-fg:var(--text)`,
  hero: (_doc, body, picture) => {
    const spec = body.spec
      ? `<table class="bp-spec"><caption>${body.spec.caption}</caption><tbody>${body.spec.rows.map(([name, value]) => `<tr><th scope="row">${name}</th><td>${value}</td></tr>`).join("")}</tbody></table>`
      : "";
    const side = `${picture ? figure("bp-fig", picture) : ""}${spec}`;
    return `<section class="bp-hero" id="top"><div class="wrap"><div class="bp-copy">${eyebrow(body, true)}${body.h1}${body.rest}</div>${side ? `<div class="bp-side">${side}</div>` : ""}</div></section>`;
  },
  features: (_doc, head, items) => `${open("bp-feat", head)}<ul class="bp-sheet">${cells(items, "li")}</ul>${close}`,
  steps: (_doc, head, items) => `${open("bp-steps", head)}<ol class="bp-sheet bp-seq">${cells(items, "li")}</ol>${close}`,
  band: (doc, picture) => bandOf("bp-band", doc, picture),
  css: `body{background-image:linear-gradient(color-mix(in srgb,var(--border) 30%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--border) 30%,transparent) 1px,transparent 1px);background-size:3rem 3rem;background-position:center top}
.bp-hero{padding:clamp(2.5rem,6vw,4.5rem) 0;border-bottom:1px solid var(--border)}
.bp-hero>.wrap{display:grid;gap:clamp(1.5rem,4vw,3rem);align-items:start}
.bp-hero .lede{margin-top:1rem}
.bp-copy{background:var(--bg);border:1px solid var(--border);padding:clamp(1.25rem,3vw,2.25rem)}
.bp-side{display:grid;gap:1rem;min-width:0}
.bp-fig{border:1px solid var(--text);background:var(--bg)}
.bp-fig.is-photo{aspect-ratio:16/10;overflow:hidden}
.bp-fig .screen{border:0;border-radius:0}
.bp-spec{width:100%;border-collapse:collapse;background:var(--bg);font-family:var(--mono);font-size:.86rem}
.bp-spec caption{text-align:left;color:var(--muted);padding:.5rem .75rem;background:var(--bg);border:1px solid var(--border);border-bottom:0}
.bp-spec :is(th,td){border:1px solid var(--border);padding:.55rem .75rem;text-align:left;font-weight:400;width:auto;color:var(--text)}
.bp-spec td{text-align:right}
@media(min-width:960px){.bp-hero>.wrap{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.bp-hero>.wrap>:only-child{grid-column:1/-1}.lh1 .bp-copy:not(:only-child){order:2}.lh2 .bp-hero>.wrap{grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr)}}
.bp-sheet{list-style:none;margin-bottom:0;padding:0;border:1px solid var(--border);background:var(--bg);counter-reset:s}
.bp-sheet li{display:grid;gap:.25rem 1.5rem;padding:1rem 1.1rem;border-top:1px solid var(--border)}
.bp-sheet li:first-child{border-top:0}
.bp-sheet p{color:var(--muted);max-width:var(--measure)}
@media(min-width:760px){.bp-sheet li{grid-template-columns:minmax(0,17rem) minmax(0,1fr);align-items:baseline}.bp-seq li{grid-template-columns:2.5rem minmax(0,14.5rem) minmax(0,1fr)}}
.bp-seq li{counter-increment:s}
.bp-seq li::before{content:counter(s,decimal-leading-zero);font-family:var(--mono);font-size:.86rem;color:var(--muted)}
.bp-band{padding-block:var(--pad);border-block:1px solid var(--border)}
.bp-band .wrap{display:grid;gap:clamp(1.5rem,4vw,3rem);align-items:center}
.bp-band .say{font-family:var(--font-heading);font-weight:var(--w-h);font-size:clamp(1.5rem,3vw,2.3rem);line-height:1.15;letter-spacing:-.015em;max-width:22ch}
.bp-band .band-pic{border:1px solid var(--text);background:var(--bg)}
.bp-band .band-pic.is-photo{aspect-ratio:16/10;overflow:hidden}
.bp-band .band-pic .screen{border:0;border-radius:0}
@media(min-width:860px){.bp-band .wrap{grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)}}
.rows{border:1px solid var(--border);background:var(--bg)}
.rows li{padding:1rem 1.1rem}.rows li:last-child{border-bottom:0}
.qa{border:1px solid var(--border);background:var(--bg)}
.qa details{padding:0 1.1rem}.qa details:last-child{border-bottom:0}
.lq2 #faq .qa{display:block}
.tier{background:var(--bg)}.price{font-family:var(--mono);font-size:1.7rem;font-weight:500;letter-spacing:0}
.of-shelf{gap:0;border:1px solid var(--border)}.of-shelf li{border:0!important;box-shadow:0 0 0 .5px var(--border);background:var(--bg)}:is(.of-list,.of-sequence,.of-index){background:var(--bg);border:1px solid var(--border)}:is(.of-list,.of-sequence,.of-index) li{padding-inline:1.1rem}:is(.of-list,.of-sequence) li:last-child{border-bottom:0}.of-index li{border-bottom:1px solid var(--border)}.of-index li:last-child{border-bottom:0}.of-index :is(h2,h3){font-size:1.5rem}.of-week>div{background:var(--bg)}
.docs-body{border:1px solid var(--border);padding:clamp(1.25rem,3vw,2.25rem)}
.docs-nav,.sum,.pay form{background:var(--bg)}
.pay form{border:1px solid var(--border);padding:clamp(1.25rem,3vw,2rem)}
.lc2 .final>.wrap{border:1px solid var(--text)}`,
};

export const DIRECTIONS: Record<DirectionId, Direction> = { cinematic, atelier, editorial, kinetic, product, poster, organic, blueprint };

/** The hero and band pictures a direction would show for a page. */
export function picturesFor(doc: PageDoc, id: DirectionId) {
  return pictures(doc, DIRECTIONS[id].lead);
}

/**
 * Sections used to be borrowed between directions, which is how eight
 * directions ended up as eight heroes on one body. A direction now always
 * draws its own sections. These stay so that older callers keep working.
 */
export type SectionPart = "features" | "steps";
export function sectionSource(own: DirectionId, _offset?: number): DirectionId {
  return own;
}
export function sectionCss(_id: DirectionId, _part: SectionPart): string {
  return "";
}
