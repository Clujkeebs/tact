import { DIRECTIONS, sectionCss, sectionSource, type Direction, type SectionPart } from "./directions";
import { layoutClasses, pageLayout, wordmarkStyle } from "./identity";
import { artPlate, esc, glyph, MARQUEE_CSS, MINI_CSS, PHOTO_CSS, imageFor, photo, PLATE_CSS, WINDOW_CSS, windowMock, marquee, mini, withAssetBase } from "./parts";
import type { DirectionId, PageDoc, SectionId } from "./types";

/**
 * Render a PageDoc to one self-contained HTML document: tokens as CSS custom
 * properties, one small stylesheet, semantic sections, no JavaScript. Every
 * string from the document is escaped, so a remix of someone else's page or an
 * agent's edit can never inject markup.
 *
 * Pure and isomorphic: Studio runs it in the browser for instant previews and
 * the server runs it for the library, exports and the quality gate.
 */

const RADIUS = { sharp: ["2px", "4px"], soft: ["10px", "16px"], round: ["999px", "24px"] } as const;

/** A document's art direction. Documents saved before directions existed get one from their corner style. */
export function directionOf(doc: PageDoc): DirectionId {
  const id = doc.style.direction;
  if (id && id in DIRECTIONS) return id;
  return doc.style.radius === "sharp" ? "editorial" : doc.style.radius === "round" ? "kinetic" : "product";
}

const dir = (doc: PageDoc): Direction => DIRECTIONS[directionOf(doc)];

/**
 * The header button. A long brand name beside a long call to action does not
 * fit a phone, so those pages carry a one-word label for narrow screens; the
 * full wording stays as the accessible name.
 */
function navCta(doc: PageDoc): string {
  const label = doc.content.cta;
  if (doc.brand.name.length + label.length <= 28) return `<a class="btn btn-primary" href="#start">${esc(label)}</a>`;
  const first = label.split(/\s+/)[0] ?? label;
  const short = /^(get|run|see|try|read|view|find|make|take)$/i.test(first) ? "Start" : first;
  return `<a class="btn btn-primary" href="#start" aria-label="${esc(label)}"><span class="cta-l">${esc(label)}</span><span class="cta-s" aria-hidden="true">${esc(short)}</span></a>`;
}

/** The direction that draws one of the page's sections: its own, unless the layout borrows another's. */
function partSource(doc: PageDoc, part: SectionPart): DirectionId {
  const own = directionOf(doc);
  return doc.brand.seed ? sectionSource(own, pageLayout(doc.brand.seed)[part]) : own;
}

function borrowed(doc: PageDoc): string {
  const own = directionOf(doc);
  return (["features", "steps"] as const)
    .map((part) => [part, partSource(doc, part)] as const)
    .filter(([, from]) => from !== own)
    .map(([part, from]) => sectionCss(from, part))
    .join("\n");
}

function css(doc: PageDoc): string {
  const r = doc.style.roles;
  const [control, card] = RADIUS[doc.style.radius];
  // The footer that sets the name large fits it to the width: .72em a letter is the widest of the heading faces.
  const nameFit = (Math.max(1, Array.from(doc.brand.name).length) * 0.72).toFixed(2);
  return `:root{--bg:${r.background};--surface:${r.surface};--border:${r.border};--text:${r.text};--muted:${r.textMuted};--accent:${r.accent};--accent-text:${r.accentText};--secondary:${r.secondary};--font-heading:${doc.style.fonts.headingStack};--font-body:${doc.style.fonts.bodyStack};--r-control:${control};--r-card:${card};color-scheme:${doc.style.scheme}}
*{box-sizing:border-box;margin:0}
html{-webkit-text-size-adjust:100%;overflow-x:clip}
body{background:var(--bg);color:var(--text);font-family:var(--font-body);font-size:1.0625rem;line-height:1.65;-webkit-font-smoothing:antialiased}
a{color:inherit}
img,svg{max-width:100%;display:block}
h1,h2,h3{font-family:var(--font-heading);line-height:1.1;letter-spacing:-0.015em;font-weight:600}
h1{font-size:clamp(2.3rem,5.5vw,4.25rem);text-wrap:balance}
h2{font-size:clamp(1.7rem,3.4vw,2.6rem);text-wrap:balance}
h3{font-size:1.3rem}
h1+.lede{margin-top:1.4rem}
p{text-wrap:pretty}
.wrap{width:min(1120px,100% - 3rem);margin-inline:auto}
.narrow{max-width:780px}
.section{padding:clamp(3.5rem,8vw,6.5rem) 0}
.section+.section{border-top:1px solid var(--border)}
.eyebrow{font-size:.78rem;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);font-weight:600}
.lede{color:var(--muted);font-size:1.15rem;max-width:40rem}
.muted{color:var(--muted)}
.center{text-align:center}.center .lede{margin-inline:auto}
.stack>*+*{margin-top:1rem}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;min-height:2.9rem;padding:.75rem 1.4rem;border-radius:var(--r-control);font-weight:600;font-size:1rem;text-decoration:none;border:1px solid transparent;cursor:pointer;font-family:inherit}
.btn-primary{background:var(--accent);color:var(--accent-text)}
.btn-ghost{border-color:var(--border);color:var(--text);background:transparent}
.btn:hover{filter:brightness(1.06)}
.actions{display:flex;flex-wrap:wrap;gap:.75rem;margin-top:2rem}
.center .actions{justify-content:center}
.note{margin-top:.9rem;font-size:.85rem;color:var(--muted)}
.card{background:var(--surface);border:1px solid var(--border);border-radius:var(--r-card);padding:1.6rem}
.grid{display:grid;gap:1.25rem}
@media(min-width:720px){.g2{grid-template-columns:repeat(2,1fr)}.g3{grid-template-columns:repeat(3,1fr)}.g4{grid-template-columns:repeat(4,1fr)}.split{grid-template-columns:1.05fr .95fr;align-items:center}}
.nav{position:sticky;top:0;z-index:10;background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--border)}
.nav .wrap{display:flex;align-items:center;justify-content:space-between;gap:1rem;min-height:4.25rem}
.brand{display:inline-block;--bs:1.3rem;font-family:var(--font-heading);font-size:var(--bs);font-weight:700;letter-spacing:-.02em;text-decoration:none;font-synthesis:none}
.bw1{--bs:1rem;font-weight:600;text-transform:uppercase;letter-spacing:.16em;margin-right:-.16em}
.bw2{--bs:1.45rem;text-transform:lowercase;letter-spacing:-.025em}
.bw3{font-family:var(--font-body);font-weight:600;letter-spacing:-.025em}
.bw4{--bs:1.45rem;font-weight:500;letter-spacing:-.015em}
.bw5{--bs:1rem;font-family:var(--font-body);font-weight:600;text-transform:uppercase;letter-spacing:.08em;margin-right:-.08em}
.nav .btn{min-height:2.4rem;padding:.5rem 1.05rem;font-size:.92rem;white-space:nowrap;flex:none}
.nav .brand{white-space:nowrap;min-width:0}
.footer .brand,.side .brand{color:var(--text)}
.side .brand{line-height:1.25}
.cta-s{display:none}
@media(max-width:480px){.nav .wrap{gap:.5rem}.nav .brand{font-size:calc(var(--bs) * .86);overflow:hidden;padding-right:.9rem;margin-right:-.5rem;-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - .9rem),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - .9rem),transparent)}.nav .btn{padding:.4rem .7rem;font-size:.78rem;min-height:2.2rem}.cta-l{display:none}.cta-s{display:inline}}
.links{display:none;gap:1.75rem;font-size:.95rem;color:var(--muted)}
.links a{text-decoration:none}
@media(min-width:820px){.links{display:flex}}
.hero{padding:clamp(4rem,10vw,7.5rem) 0 clamp(3.5rem,8vw,6rem)}
.hero h1{margin-top:1rem;max-width:18ch}
.center.hero h1{margin-inline:auto}
.hero .lede{margin-top:1.4rem}
.pills{display:flex;flex-wrap:wrap;gap:.6rem;justify-content:center}
.pill{border:1px solid var(--border);border-radius:999px;padding:.45rem .95rem;font-size:.9rem;color:var(--muted)}
.icon .glyph{width:1.3rem;height:1.3rem}
.icon{width:2.4rem;height:2.4rem;border-radius:var(--r-control);background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--accent);display:grid;place-items:center;font-weight:700;margin-bottom:1rem}
.step-n{font-family:var(--font-heading);font-size:2.2rem;color:var(--accent);line-height:1}
.tier{display:flex;flex-direction:column}
.tier.on{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.price{font-family:var(--font-heading);font-size:2.6rem;margin:.6rem 0 .2rem}
.price small{font-size:1rem;color:var(--muted);font-family:var(--font-body)}
.ticks{list-style:none;padding:0;margin:1.2rem 0 1.6rem;display:grid;gap:.55rem;font-size:.97rem}
.ticks li::before{content:"✓";color:var(--accent);font-weight:700;margin-right:.55rem}
.tier .btn{margin-top:auto}
table{width:100%;border-collapse:collapse;font-size:.97rem}
th,td{text-align:left;padding:.85rem .5rem;border-bottom:1px solid var(--border)}
th{font-weight:600}
td:not(:first-child),th:not(:first-child){text-align:center}
details{border-bottom:1px solid var(--border);padding:1.1rem 0}
summary{cursor:pointer;font-weight:600;list-style:none;display:flex;justify-content:space-between;gap:1rem}
summary::after{content:"+";color:var(--accent)}
details[open] summary::after{content:"–"}
details p{margin-top:.6rem;color:var(--muted)}
.quote blockquote{font-family:var(--font-heading);font-size:clamp(1.4rem,2.6vw,2rem);line-height:1.3;max-width:42rem;margin-inline:auto}
.quote figcaption{margin-top:1rem;color:var(--muted);font-size:.92rem}
.form{display:flex;flex-wrap:wrap;gap:.6rem;margin-top:2rem}
.center .form{justify-content:center}
.form input{flex:1 1 15rem;max-width:22rem;min-height:2.9rem;padding:.7rem 1rem;border-radius:var(--r-control);border:1px solid var(--border);background:var(--surface);color:var(--text);font:inherit}
.form input:focus,.btn:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.final{background:var(--surface)}
.media{aspect-ratio:4/3;border-radius:var(--r-card);border:1px solid var(--border);background:var(--surface)}
.thumbs{display:grid;grid-template-columns:repeat(4,1fr);gap:.6rem;margin-top:.6rem}
.trio{display:grid;gap:1.25rem}@media(min-width:720px){.trio{grid-template-columns:repeat(3,1fr)}}.trio .mini{margin-top:1rem;height:7rem}
.thumbs span{aspect-ratio:1;border-radius:var(--r-control);border:1px solid var(--border);background:var(--surface)}
.meta-row{display:flex;justify-content:space-between;gap:1rem;font-size:.9rem;color:var(--muted)}
.timeline{border-left:2px solid var(--border);padding-left:1.5rem;display:grid;gap:2.2rem}
.timeline time{font-size:.85rem;color:var(--accent);font-weight:600}
.docs{display:grid;gap:2.5rem;grid-template-columns:minmax(0,1fr)}.docs>*{min-width:0}
@media(min-width:860px){.docs{grid-template-columns:14rem minmax(0,1fr)}}
.docs nav a{display:block;padding:.35rem 0;color:var(--muted);text-decoration:none}
.docs pre{background:var(--surface);border:1px solid var(--border);border-radius:var(--r-control);padding:1rem;overflow:auto;font-size:.9rem}
.app{display:grid;min-height:100vh}
@media(min-width:860px){.app{grid-template-columns:15rem 1fr}}
.side{border-right:1px solid var(--border);padding:1.5rem;background:var(--surface)}
.side a{display:block;padding:.5rem .6rem;border-radius:var(--r-control);color:var(--muted);text-decoration:none}
.side a.on{background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--text)}
.main{padding:2rem clamp(1rem,3vw,2.5rem)}
.footer{padding:3.5rem 0;border-top:1px solid var(--border);font-size:.95rem;color:var(--muted)}
.footer .wrap{display:grid;gap:2rem}
@media(min-width:720px){.footer .wrap{grid-template-columns:2fr 1fr 1fr}}
.footer a{display:block;padding:.2rem 0;text-decoration:none}
.footer a:hover,.links a:hover{color:var(--text)}
.legal{margin-top:2rem;font-size:.85rem}
.placeholder{border:1px dashed var(--border);border-radius:var(--r-control);padding:.2rem .5rem;font-size:.8rem;color:var(--muted)}
.glyph{display:block}
.media{overflow:hidden}
.rv{animation:tact-rise linear both;animation-timeline:view();animation-range:entry 0% entry 40%}
@keyframes tact-rise{from{opacity:.3;transform:translateY(3rem)}}
@supports not (animation-timeline:view()){.rv{animation:none}}
${MINI_CSS}
${WINDOW_CSS}
${PLATE_CSS}
${PHOTO_CSS}
${MARQUEE_CSS}
${dir(doc).css}
${borrowed(doc)}
@media(min-width:820px){
.ln1 .nav .wrap{display:grid;grid-template-columns:1fr auto 1fr}.ln1 .nav .brand{order:2}.ln1 .nav .links{order:1}.ln1 .nav .btn{order:3;justify-self:end}
.ln3 .nav .links{margin-left:auto}.ln3 .nav .btn{background:transparent;color:inherit;border-color:currentColor}
}
.ln2 .nav{top:.75rem;border-bottom:0;background:none;backdrop-filter:none}
.ln2 .nav .wrap{min-height:3.6rem;padding-inline:1.5rem .6rem;border:1px solid var(--border);border-radius:999px;background:color-mix(in srgb,var(--bg) 86%,transparent);backdrop-filter:blur(12px)}
.ln2 .nav .btn{border-radius:999px}
@media(max-width:480px){.ln2 .nav .wrap{padding-inline:1.1rem .5rem}}
@media(min-width:960px){
.lh1 :is(.pr-hero,.or-hero,.bp-hero,.at-hero)>.wrap>:first-child{order:2}
.lh2 :is(.pr-hero,.bp-hero)>.wrap{grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr)}
.lh1 .ci-in{text-align:left}.lh1 .ci-in h1,.lh1 .ci-in .lede{margin-inline:0}.lh1 .ci-in .actions,.lh1 .ci-in .form{justify-content:flex-start}
.lh2 .ci-in{text-align:right}.lh2 .ci-in h1,.lh2 .ci-in .lede{margin-inline:auto 0}.lh2 .ci-in .actions,.lh2 .ci-in .form{justify-content:flex-end}
.lq1 #faq>.wrap{max-width:none;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.7fr);column-gap:4rem;align-content:start}
.lq1 #faq>.wrap>div{grid-column:2;grid-row:1/span 3;margin-top:0!important}
.lq2 #faq>.wrap{max-width:none}
.lq2 #faq>.wrap>div{display:grid;grid-template-columns:repeat(2,1fr);gap:1rem;align-items:start}
.lc1 .final{text-align:left}.lc1 .final>.wrap{display:grid;grid-template-columns:1.2fr 1fr;column-gap:4rem;align-items:center}
.lc1 .final>.wrap>:is(h2,.lede){grid-column:1}.lc1 .final>.wrap>:is(.form,.note){grid-column:2}.lc1 .final .form{grid-row:1;justify-content:flex-start;margin-top:0}.lc1 .final .note{grid-row:2}.lc1 .final .lede{margin-inline:0}
}
.lq2 #faq details{border:1px solid var(--border);border-radius:var(--r-card);padding:1.15rem 1.4rem;background:var(--surface)}
.lc2 .final{background:transparent;border:0}.lc2 .final::before{display:none}
.lc2 .final>.wrap{background:var(--accent);color:var(--accent-text);border-radius:var(--r-card);padding:clamp(2.5rem,6vw,5rem) clamp(1.25rem,4vw,4rem)}
.lc2 .final :is(.lede,.note){color:inherit;opacity:.85}
.lc2 .final .btn-primary{background:var(--accent-text);color:var(--accent)}
.lc2 .final input{background:color-mix(in srgb,var(--accent-text) 12%,transparent);border-color:color-mix(in srgb,var(--accent-text) 45%,transparent);color:inherit}
.lc2 .final input::placeholder{color:inherit;opacity:.7}
.lc3 .final{background:transparent;color:var(--text)}.lc3 .final::before{display:none}.lc3 .final :is(.lede,.note){color:var(--muted)}.lc3 .final .form input{background:var(--bg);border-color:var(--border);color:var(--text)}.lc3 .final .form input::placeholder{color:var(--muted)}.lc3 .final .btn-primary{background:var(--accent);color:var(--accent-text)}.lc3 .final h2{font-size:clamp(2.4rem,7vw,5.5rem);letter-spacing:-.04em;max-width:16ch;margin-inline:auto}
.lo1 .footer>.wrap{grid-template-columns:1fr;justify-items:center;text-align:center;gap:1.25rem}.lo1 .footer nav{display:flex;flex-wrap:wrap;gap:.25rem 1.5rem;justify-content:center}.lo1 .footer p{margin-inline:auto}
.lo2 .footer{overflow:hidden;padding-bottom:0}
.lo2 .footer::after{content:attr(data-name);display:block;margin-top:3rem;font-family:var(--font-heading);font-weight:700;font-size:min(13rem,15vw,calc((100vw - 3rem)/${nameFit}));line-height:.8;letter-spacing:-.05em;white-space:nowrap;text-align:center;color:color-mix(in srgb,var(--text) 10%,transparent);transform:translateY(12%)}
.lo3 .footer{background:var(--text);color:color-mix(in srgb,var(--bg) 72%,var(--text));border-top:0}.lo3 .footer .brand{color:var(--bg)}.lo3 .footer a:hover{color:var(--bg)}
.lp1 .ph img{object-position:30% 50%}.lp2 .ph img{object-position:70% 40%}
.mq-band{padding-block:clamp(2.5rem,6vw,5rem);border-block:1px solid var(--border)}
.mq-band .marquee{font-family:var(--font-heading);font-size:clamp(2.2rem,6.5vw,5.5rem);line-height:1;letter-spacing:-0.03em}
.mq-band .marquee-track{animation-duration:46s}
.mq-band li:nth-child(even){color:transparent;-webkit-text-stroke:1px color-mix(in srgb,var(--text) 55%,transparent)}
.mq-band li span{margin:0 .5em;font-size:.45em}
.ph-band{position:relative;margin:clamp(2.5rem,6vw,4.5rem) 0 0;aspect-ratio:21/8;min-height:14rem;width:100%;overflow:hidden;border-radius:var(--r-card);isolation:isolate;display:grid;align-items:end}
.ph-band .ph{position:absolute;inset:0;z-index:-2}
.ph-band::before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,transparent 35%,rgba(0,0,0,.7))}
.ph-band figcaption{color:#fff;font-family:var(--font-heading);font-size:clamp(1.3rem,2.8vw,2.1rem);line-height:1.15;letter-spacing:-0.02em;padding:clamp(1rem,2.5vw,2rem);max-width:26ch}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto}}`;
}

/**
 * The brand is the name set in type: one of six wordmark settings, chosen from
 * the brand's seed, or from its name when it has none. A page carries no logo.
 */
const brandClass = (doc: PageDoc) => `brand bw${wordmarkStyle(doc.brand.seed ?? doc.brand.name)}`;

function heading(level: 2 | 3, text: string): string {
  return `<h${level}>${esc(text)}</h${level}>`;
}

function actions(doc: PageDoc, secondary = true): string {
  const c = doc.content;
  return `<div class="actions"><a class="btn btn-primary" href="#start">${esc(c.cta)}</a>${
    secondary ? `<a class="btn btn-ghost" href="#how">${esc(c.ctaSecondary)}</a>` : ""
  }</div><p class="note">${esc(c.reassurance)}</p>`;
}

function heroBody(doc: PageDoc, mode: "actions" | "form") {
  const c = doc.content;
  return {
    h: `<p class="eyebrow">${esc(c.eyebrow)}</p><h1>${esc(c.headline)}</h1>`,
    rest: `<p class="lede">${esc(c.subhead)}</p>${mode === "form" ? `${emailForm(doc)}<p class="note">${esc(c.reassurance)}</p>` : actions(doc)}`,
  };
}

function emailForm(doc: PageDoc, label = doc.content.cta): string {
  return `<form class="form" action="#" method="post"><input type="email" name="email" placeholder="you@company.com" aria-label="Email address" autocomplete="email" required><button class="btn btn-primary" type="submit">${esc(label)}</button></form>`;
}

const SECTIONS: Record<SectionId, (doc: PageDoc) => string> = {
  nav: (doc) =>
    `<header class="nav"><div class="wrap"><a class="${brandClass(doc)}" href="#top">${esc(doc.brand.name)}</a><nav class="links" aria-label="Main">${NAV_SLOT}</nav>${navCta(doc)}</div></header>`,
  hero: (doc) => dir(doc).hero(doc, heroBody(doc, "actions")),
  hero_split: (doc) => dir(doc).hero(doc, heroBody(doc, "actions")),
  hero_form: (doc) => dir(doc).hero(doc, heroBody(doc, "form")),
  pills: (doc) => dir(doc).band(doc),
  features: (doc) => DIRECTIONS[partSource(doc, "features")].features(doc),
  steps: (doc) => DIRECTIONS[partSource(doc, "steps")].steps(doc),
  visual: (doc) => {
    // The Kinetic and Product heroes already stage the product window, so their preview section shows live graphics instead.
    const staged = directionOf(doc) === "kinetic" || directionOf(doc) === "product";
    const inner = staged
      ? `<div class="trio">${doc.content.features
          .slice(0, 3)
          .map((item, i) => `<div class="card"><p class="muted" style="font-size:.9rem">${esc(item.title)}</p>${mini((["line", "bars", "pulse"] as const)[i], i)}</div>`)
          .join("")}</div>`
      : windowMock(doc);
    // Photo-led pages are for shops, studios and kitchens: an app window would be a prop.
    // They get a slow band of the brand's own promises in display type instead.
    if (directionOf(doc) === "cinematic" || directionOf(doc) === "atelier")
      return `<section class="section mq-band" aria-label="${esc(doc.brand.name)} in short">${marquee(doc.content.features.map((item) => item.title))}</section>`;
    return `<section class="section rv" aria-label="Product preview"><div class="wrap">${inner}</div></section>`;
  },
  pricing: (doc) =>
    // As the first section after the nav (a pricing page), it carries the H1.
    `<section class="${doc.sections[1] === "pricing" ? "hero" : "section"}" id="pricing"><div class="wrap"><div class="center"><p class="eyebrow">${esc(doc.sections[1] === "pricing" ? doc.content.eyebrow : "Pricing")}</p>${
      doc.sections[1] === "pricing" ? `<h1 style="margin-inline:auto;max-width:20ch">${esc(doc.content.headline)}</h1>` : heading(2, "Simple plans, no surprises")
    }<p class="lede" style="margin-top:1rem">${esc(doc.sections[1] === "pricing" ? doc.content.subhead : doc.content.reassurance)}</p>${
      doc.sections[1] === "pricing" ? `<p class="note">${esc(doc.content.reassurance)}</p>` : ""
    }</div><div class="grid g3" style="margin-top:2.5rem">${doc.content.tiers
      .map(
        (t) =>
          `<article class="card tier${t.highlight ? " on" : ""}">${t.highlight ? `<p class="eyebrow">Most popular</p>` : ""}${heading(3, t.name)}<p class="price">${esc(t.price)}<small>${esc(t.period)}</small></p><p class="muted">${esc(t.blurb)}</p><ul class="ticks">${t.features.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><a class="btn ${t.highlight ? "btn-primary" : "btn-ghost"}" href="#start">Choose ${esc(t.name)}</a></article>`,
      )
      .join("")}</div>${
      // A pricing page in a photo-led direction keeps one photograph, so it still belongs to the brand.
      doc.sections[1] === "pricing" && (directionOf(doc) === "cinematic" || directionOf(doc) === "atelier") && imageFor(doc, "hero")
        ? `<figure class="ph-band">${photo(doc, "hero", "")}<figcaption>${esc(doc.brand.tagline)}</figcaption></figure>`
        : ""
    }</div></section>`,
  compare: (doc) => {
    const tiers = doc.content.tiers;
    const rows = [...new Set(tiers.flatMap((t) => t.features))].slice(0, 8);
    return `<section class="section" aria-labelledby="compare"><div class="wrap"><h2 id="compare">Compare plans</h2><div style="overflow:auto;margin-top:2rem"><table><thead><tr><th scope="col">Feature</th>${tiers
      .map((t) => `<th scope="col">${esc(t.name)}</th>`)
      .join("")}</tr></thead><tbody>${rows
      .map((row) => `<tr><th scope="row">${esc(row)}</th>${tiers.map((t) => `<td>${t.features.includes(row) ? "✓" : "—"}</td>`).join("")}</tr>`)
      .join("")}</tbody></table></div></div></section>`;
  },
  quote: (doc) =>
    doc.content.quote?.text.trim()
      ? `<section class="section rv quote center" aria-label="Customer quote"><div class="wrap"><figure><blockquote>“${esc(doc.content.quote.text.trim())}”</blockquote><figcaption>${esc(doc.content.quote.name)}</figcaption></figure></div></section>`
      : "",
  faq: (doc) =>
    `<section class="section rv" id="faq"><div class="wrap narrow"><p class="eyebrow">FAQ</p>${heading(2, "Questions, answered")}<div style="margin-top:2rem">${doc.content.faqs
      .map((x) => `<details><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`)
      .join("")}</div></div></section>`,
  cta: (doc) =>
    `<section class="section rv final center" id="start"><div class="wrap">${heading(2, doc.content.closing)}<p class="lede" style="margin-top:1rem">${esc(doc.content.subhead)}</p>${emailForm(doc)}<p class="note">${esc(doc.content.reassurance)}</p></div></section>`,
  cases: (doc) =>
    `<section class="section rv" id="work"><div class="wrap"><p class="eyebrow">Selected work</p>${heading(2, "Recent projects")}<div class="grid g3" style="margin-top:2.5rem">${doc.content.items
      .map((item, i) => `<article><div class="media">${artPlate(doc, 10 + i, 4, 3, `${item.title} project image`)}</div>${heading(3, item.title).replace("<h3>", '<h3 style="margin-top:1rem">')}<p class="muted">${esc(item.body)}</p></article>`)
      .join("")}</div></div></section>`,
  values: (doc) =>
    `<section class="section rv" id="values"><div class="wrap"><p class="eyebrow">What we believe</p>${heading(2, `How ${doc.brand.name} works`)}<div class="grid g2" style="margin-top:2.5rem">${doc.content.features
      .slice(0, 4)
      .map((item) => `<div class="card">${heading(3, item.title)}<p class="muted" style="margin-top:.5rem">${esc(item.body)}</p></div>`)
      .join("")}</div></div></section>`,
  product: (doc) =>
    `<section class="hero" id="top"><div class="wrap grid split"><div><div class="media">${photo(doc, "detail", artPlate(doc, 20, 4, 3, `${doc.content.product.name} photo`), { eager: true })}</div><div class="thumbs" aria-hidden="true"><span></span><span></span><span></span><span></span></div></div><div><p class="eyebrow">${esc(doc.brand.name)}</p><h1>${esc(doc.content.product.name)}</h1><p class="price">${esc(doc.content.product.price)}</p><p class="lede">${esc(doc.content.product.detail)}</p><div class="actions"><a class="btn btn-primary" href="#start">Add to cart · ${esc(doc.content.product.price)}</a></div><p class="note">${esc(doc.content.reassurance)}</p><ul class="ticks">${doc.content.features
      .slice(0, 3)
      .map((x) => `<li>${esc(x.title)}</li>`)
      .join("")}</ul></div></div></section>`,
  articles: (doc) =>
    `<section class="section rv" id="articles"><div class="wrap"><p class="eyebrow">Latest</p>${heading(2, `Notes from ${doc.brand.name}`)}<div class="grid g3" style="margin-top:2.5rem">${doc.content.features
      .map((item) => `<article class="card"><p class="eyebrow">Guide · 5 min read</p>${heading(3, item.title).replace("<h3>", '<h3 style="margin-top:.6rem">')}<p class="muted" style="margin-top:.5rem">${esc(item.body)}</p><a class="btn btn-ghost" style="margin-top:1rem" href="#start">Read the guide</a></article>`)
      .join("")}</div></div></section>`,
  docs: (doc) =>
    `<section class="section" id="top"><div class="wrap docs"><nav aria-label="Documentation">${doc.content.steps
      .concat(doc.content.features.slice(0, 4))
      .map((x) => `<a href="#start">${esc(x.title)}</a>`)
      .join("")}</nav><article class="stack"><p class="eyebrow">Getting started</p><h1>${esc(doc.content.headline)}</h1><p class="lede">${esc(doc.content.subhead)}</p>${doc.content.steps
      .map((x, i) => `${heading(2, `${i + 1}. ${x.title}`)}<p>${esc(x.body)}</p>`)
      .join("")}<pre><code>curl -X POST https://api.example.com/v1/start \\\n  -H "Authorization: Bearer $API_KEY"</code></pre>${heading(2, "Common questions")}${doc.content.faqs
      .slice(0, 3)
      .map((x) => `${heading(3, x.q)}<p class="muted">${esc(x.a)}</p>`)
      .join("")}<div class="actions"><a class="btn btn-primary" href="#start">${esc(doc.content.cta)}</a></div></article></div></section>`,
  timeline: (doc) =>
    `<section class="section rv" id="updates"><div class="wrap narrow">${heading(2, "Recent updates")}<div class="timeline" style="margin-top:2rem">${doc.content.features
      .map((x, i) => `<article><time>Release ${doc.content.features.length - i}</time>${heading(3, x.title).replace("<h3>", '<h3 style="margin-top:.3rem">')}<p class="muted">${esc(x.body)}</p></article>`)
      .join("")}</div></div></section>`,
  roles: () =>
    `<section class="section rv" id="roles"><div class="wrap">${heading(2, "Open roles")}<div class="grid" style="margin-top:2rem">${["Senior engineer", "Product designer", "Customer lead", "Operations manager"]
      .map((role, i) => `<article class="card meta-row"><div>${heading(3, role)}<p class="muted">Remote · Full time</p></div><a class="btn ${i === 0 ? "btn-primary" : "btn-ghost"}" href="#start">Apply now</a></article>`)
      .join("")}</div></div></section>`,
  directory: (doc) =>
    `<section class="section rv" id="integrations"><div class="wrap"><div class="pills" style="justify-content:flex-start">${["All", "Popular", "Data", "Messaging", "Payments"]
      .map((x) => `<span class="pill">${x}</span>`)
      .join("")}</div><div class="grid g3" style="margin-top:2rem">${doc.content.items
      .map((x) => `<article class="card"><div class="icon" aria-hidden="true">${glyph(x.title, 0)}</div>${heading(3, x.title)}<p class="muted" style="margin-top:.4rem">${esc(x.body)}</p></article>`)
      .join("")}</div></div></section>`,
  dashboard: (doc) =>
    `<div class="app" id="top"><aside class="side"><a class="${brandClass(doc)}" href="#top" style="margin-bottom:1.5rem">${esc(doc.brand.name)}</a><nav aria-label="App">${["Overview", "Activity", "Reports", "Team", "Settings"]
      .map((x, i) => `<a href="#top"${i === 0 ? ' class="on" aria-current="page"' : ""}>${x}</a>`)
      .join("")}</nav></aside><main class="main"><div class="meta-row"><h1 style="font-size:2rem">Overview</h1><a class="btn btn-primary" href="#start">${esc(doc.content.cta)}</a></div><p class="muted" style="margin-top:.5rem">${esc(doc.content.subhead)}</p><div class="grid g4" style="margin-top:2rem">${doc.content.features
      .slice(0, 4)
      .map((x, i) => `<div class="card"><p class="muted" style="font-size:.9rem">${esc(x.title)}</p>${mini((["line", "bars", "ring", "dots"] as const)[i], i)}</div>`)
      .join("")}</div><div class="card" style="margin-top:1.25rem">${heading(2, "Recent activity").replace("<h2>", '<h2 style="font-size:1.3rem">')}<table style="margin-top:1rem"><thead><tr><th scope="col">Item</th><th scope="col">Status</th><th scope="col">Updated</th></tr></thead><tbody>${doc.content.items
      .slice(0, 5)
      .map((x, i) => `<tr><td>${esc(x.title)}</td><td>${i % 2 ? "In review" : "Done"}</td><td>${i + 1}h ago</td></tr>`)
      .join("")}</tbody></table></div><section class="card" style="margin-top:1.25rem" aria-labelledby="setup">${heading(2, "Finish setting up").replace("<h2>", '<h2 id="setup" style="font-size:1.3rem">')}<ol class="grid g3" style="margin-top:1rem;padding-left:1.2rem">${doc.content.steps
      .map((x) => `<li><strong>${esc(x.title)}</strong><p class="muted">${esc(x.body)}</p></li>`)
      .join("")}</ol></section><p class="note">${esc(doc.content.reassurance)}</p><footer class="legal muted" style="margin-top:2rem"><a href="#start">Contact support</a> · <a href="#top">Privacy policy</a> · <a href="#top">Terms of service</a></footer></main></div>`,
  checkout: (doc) =>
    `<section class="section" id="start"><div class="wrap grid split"><form class="card stack" action="#" method="post"><h1 style="font-size:2rem">Checkout</h1><p class="muted">${esc(doc.content.reassurance)}</p><label>Email<br><input class="field" type="email" name="email" autocomplete="email" required style="width:100%;margin-top:.4rem;min-height:2.9rem;padding:.6rem .9rem;border-radius:var(--r-control);border:1px solid var(--border);background:var(--bg);color:var(--text);font:inherit"></label><label>Card details<br><input type="text" name="card" inputmode="numeric" autocomplete="cc-number" required style="width:100%;margin-top:.4rem;min-height:2.9rem;padding:.6rem .9rem;border-radius:var(--r-control);border:1px solid var(--border);background:var(--bg);color:var(--text);font:inherit"></label><button class="btn btn-primary" type="submit">Pay ${esc(doc.content.product.price)}</button></form><aside class="card">${heading(2, "Order summary").replace("<h2>", '<h2 style="font-size:1.3rem">')}<div class="meta-row" style="margin-top:1rem"><span>${esc(doc.content.product.name)}</span><strong>${esc(doc.content.product.price)}</strong></div><p class="muted" style="margin-top:.75rem">${esc(doc.content.product.detail)}</p><ul class="ticks">${doc.content.features
      .slice(0, 3)
      .map((x) => `<li>${esc(x.title)}</li>`)
      .join("")}</ul></aside></div></section>`,
  next_steps: (doc) =>
    `<section class="hero center" id="top"><div class="wrap"><p class="eyebrow">You're in</p><h1>Welcome to ${esc(doc.brand.name)}</h1><p class="lede">${esc(doc.content.subhead)}</p><div class="grid g3" style="margin-top:2.5rem;text-align:left">${doc.content.steps
      .map((x, i) => `<div class="card"><p class="step-n">0${i + 1}</p>${heading(2, x.title).replace("<h2>", '<h2 style="font-size:1.2rem;margin-top:.6rem">')}<p class="muted" style="margin-top:.4rem">${esc(x.body)}</p></div>`)
      .join("")}</div><div class="actions"><a class="btn btn-primary" href="#start">Get started now</a></div></div></section>`,
  footer: (doc) =>
    `<footer class="footer" data-name="${esc(doc.brand.name)}"><div class="wrap"><div><a class="${brandClass(doc)}" href="#top">${esc(doc.brand.name)}</a><p style="margin-top:.8rem;max-width:30ch">${esc(doc.brand.tagline)}</p></div><nav aria-label="Company">${NAV_SLOT}</nav><nav aria-label="Legal"><a href="#start">Contact us</a><a href="#top">Privacy policy</a><a href="#top">Terms of service</a></nav></div><div class="wrap legal">© ${esc(doc.brand.name)}. Template by Tact.</div></footer>`,
};

/**
 * Menu and footer links go only to sections the page has: a portfolio page has
 * no pricing or FAQ, so a fixed "Features, Pricing, FAQ" menu led nowhere.
 */
const NAV_SLOT = "\u0000nav\u0000";
const NAV_TARGETS: [id: string, label: string][] = [
  ["features", "Features"],
  ["setup", "Setup"],
  ["work", "Work"],
  ["how", "How it works"],
  ["values", "About"],
  ["integrations", "Integrations"],
  ["articles", "Articles"],
  ["roles", "Open roles"],
  ["updates", "Updates"],
  ["pricing", "Pricing"],
  ["compare", "Compare"],
  ["faq", "FAQ"],
];

function navLinks(body: string): string {
  const has = (id: string) => body.includes(` id="${id}"`);
  const picked = NAV_TARGETS.filter(([id]) => has(id));
  // Pricing and FAQ are what visitors look for, so they keep their place when present.
  const keep = picked.filter(([id]) => id === "pricing" || id === "faq");
  const rest = picked.filter(([id]) => id !== "pricing" && id !== "faq").slice(0, 3 - keep.length);
  const order = new Map(NAV_TARGETS.map(([id], i) => [id, i]));
  return [...rest, ...keep]
    .sort((a, b) => order.get(a[0])! - order.get(b[0])!)
    .map(([id, label]) => `<a href="#${id}">${label}</a>`)
    .join("");
}

/** Where root-relative pictures (the library's own photography) are served from. */
const ASSET_BASE = process.env.NEXT_PUBLIC_APP_URL || "https://www.tactmcp.com";

export function renderSections(input: PageDoc, assetBase = ASSET_BASE): string {
  const doc = withAssetBase(input, assetBase);
  const body = doc.sections.map((id) => SECTIONS[id](doc)).join("\n");
  const links = navLinks(body);
  // A page with no named sections (docs) gets no menu rather than an empty one.
  const linked = links ? body.split(NAV_SLOT).join(links) : body.replace(/<nav [^>]*>\u0000nav\u0000<\/nav>/g, "");
  // "Get started" links go to #start, the closing sign-up section. A page without one (a waitlist) signs up in its first form.
  const anchored = linked.includes(' id="start"') ? linked : linked.replace('<form class="form"', '<form id="start" class="form"');
  // Any other in-page link to a section this page type lacks (a blog's "See how it works") goes to its first content section instead.
  const ids = new Set([...anchored.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  const fallback = NAV_TARGETS.find(([id]) => ids.has(id))?.[0] ?? (ids.has("start") ? "start" : "top");
  return anchored.replace(/href="#([a-z-]+)"/g, (link, id: string) => (id === "top" || ids.has(id) ? link : `href="#${fallback}"`));
}

/** A full, self-contained HTML document for the page. */
export function renderPage(doc: PageDoc, options: { canonical?: string; assetBase?: string } = {}): string {
  const title = `${doc.brand.name} | ${doc.brand.tagline}`;
  const description = doc.content.subhead;
  const canonical = options.canonical ? `<link rel="canonical" href="${esc(options.canonical)}">
<meta property="og:url" content="${esc(options.canonical)}">
<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org", "@type": "WebPage", name: title, description, url: options.canonical,
  }).replace(/</g, "\\u003c")}</script>` : "";
  // A page with a photograph shares with it, and fetches it before the stylesheet is parsed.
  const lead = imageFor(withAssetBase(doc, options.assetBase ?? ASSET_BASE), "hero");
  const social = lead
    ? `<meta property="og:image" content="${esc(lead.src!)}">\n<meta property="og:image:alt" content="${esc(lead.alt)}">\n<meta name="twitter:card" content="summary_large_image">\n${directionOf(doc) === "cinematic" ? `<link rel="preload" as="image" href="${esc(lead.src!)}" fetchpriority="high">\n` : ""}`
    : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
${social}${canonical}
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${esc(doc.style.fonts.googleFontsUrl)}">
<style>${css(doc)}</style>
</head>
<body${doc.brand.seed ? ` class="${layoutClasses(pageLayout(doc.brand.seed))}"` : ""}>
${renderSections(doc, options.assetBase)}
</body>
</html>`;
}
