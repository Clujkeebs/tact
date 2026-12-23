import { ENTRY_CSS, entries } from "./entries";
import { buyForm, checkoutSection, dashboardMain, JOB_CSS } from "./jobs";
import { LEAD_CSS, leadHero, leadsWithOffer } from "./lead";
import { DIRECTIONS, picturesFor, type Direction, type HeroBody, type SectionHead } from "./directions";
import { layoutClasses, pageLayout, wordmarkStyle } from "./identity";
import { offerForm, OFFER_CSS, offerList } from "./offers";
import { echoes, esc, imageFor, isSoftware, labelOf, LABELS, PHOTO_CSS, SCREEN_CSS, sentenceList, withAssetBase } from "./parts";
import { voiceOfSeed, type OfferForm } from "./pack-labels";
import type { DirectionId, LabelId, PageDoc, SectionId, Tier } from "./types";

/**
 * Render a PageDoc to one self-contained HTML document: tokens as CSS custom
 * properties, one small stylesheet, semantic sections, no JavaScript. Every
 * string from the document is escaped, so a remix of someone else's page or an
 * agent's edit can never inject markup.
 *
 * Pure and isomorphic: Studio runs it in the browser for instant previews and
 * the server runs it for the library, exports and the quality gate.
 *
 * Every word on the page comes from the document. A section the document has
 * nothing for is left out; nothing is filled in with stock labels, sample
 * roles, sample code, charts, statuses or dates.
 */

const RADIUS = { sharp: ["2px", "4px"], soft: ["10px", "16px"], round: ["999px", "24px"] } as const;

/** A document's art direction. Documents saved before directions existed get one from their corner style. */
export function directionOf(doc: PageDoc): DirectionId {
  const id = doc.style.direction;
  if (id && id in DIRECTIONS) return id;
  return doc.style.radius === "sharp" ? "editorial" : doc.style.radius === "round" ? "kinetic" : "product";
}

const dir = (doc: PageDoc): Direction => DIRECTIONS[directionOf(doc)];

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const label = labelOf;

/**
 * The heading over a section a direction draws. One that would only say the
 * page's headline again gives way to the plain default.
 */
function head(doc: PageDoc, id: string, labelId: LabelId): SectionHead {
  const own = label(doc, labelId);
  const plain = LABELS[labelId];
  return { id, title: echoes(own, doc.content.headline) && !echoes(plain, doc.content.headline) ? plain : own };
}

/** A price and what it is for: "$29/month", "$75 per person", "$420". */
const priceOf = (tier: Tier) => `${tier.price}${tier.period ? (tier.period.startsWith("/") ? tier.period : ` ${tier.period}`) : ""}`;

/**
 * The header button. A long brand name beside a long call to action does not
 * fit a phone, so those pages carry a one-word label for narrow screens; the
 * full wording stays as the accessible name.
 */
function navCta(doc: PageDoc): string {
  const text = doc.content.cta;
  const target = doc.kind === "ecommerce_pdp" ? "buy" : "start";
  if (doc.brand.name.length + text.length <= 28) return `<a class="btn btn-primary" href="#${target}">${esc(text)}</a>`;
  const first = text.split(/\s+/)[0] ?? text;
  const short = /^(get|run|see|try|read|view|find|make|take)$/i.test(first) ? "Start" : first;
  return `<a class="btn btn-primary" href="#${target}" aria-label="${esc(text)}"><span class="cta-l">${esc(text)}</span><span class="cta-s" aria-hidden="true">${esc(short)}</span></a>`;
}

/**
 * Optical corrections for the chosen faces. Condensed faces are already tight,
 * so the directions' negative tracking would run their letters together; and
 * some text faces are drawn so small on the body that they need a larger size
 * to read as large as the rest.
 */
function typeFit(doc: PageDoc): string {
  const { heading, body } = doc.style.fonts;
  const condensed = /Condensed|Compressed|Narrow|^(Anton|Oswald|Bebas Neue|League Gothic|Fjalla One|Teko|Antonio|Big Shoulders)/i.test(heading);
  const size = /^Instrument Serif/i.test(body) ? "1.3rem" : /^(EB Garamond|Cormorant|Alegreya|Crimson|Cardo|Sorts Mill)/i.test(body) ? "1.18rem" : "";
  return `${condensed ? ";--track:0" : ""}${size ? `;--body:${size}` : ""}`;
}

function css(doc: PageDoc): string {
  const r = doc.style.roles;
  const [control, card] = RADIUS[doc.style.radius];
  const d = dir(doc);
  // The footer that sets the name large fits it to the width: .72em a letter is the widest of the heading faces.
  const nameFit = (Math.max(1, Array.from(doc.brand.name).length) * 0.72).toFixed(2);
  return `:root{--bg:${r.background};--surface:${r.surface};--border:${r.border};--text:${r.text};--muted:${r.textMuted};--accent:${r.accent};--accent-text:${r.accentText};--secondary:${r.secondary};--font-heading:${doc.style.fonts.headingStack};--font-body:${doc.style.fonts.bodyStack};--r-control:${control};--r-card:${card};--focus:var(--text);--wrap:1120px;--pad:clamp(4rem,8vw,7rem);--measure:60ch;--h1:clamp(2.4rem,5vw,4rem);--h2:clamp(1.7rem,3vw,2.5rem);--h3:1.15rem;--w-h:600;--lh-h:1.08;--track:-.02em;--body:1.0625rem;${d.tokens}${typeFit(doc)};color-scheme:${doc.style.scheme}}
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;background-color:var(--bg);color:var(--text);font-family:var(--font-body);font-size:var(--body);line-height:1.6;-webkit-font-smoothing:antialiased;font-synthesis-weight:none;font-variant-numeric:lining-nums}
img{max-width:100%}
h1,h2,h3{margin:0;font-family:var(--font-heading);font-weight:var(--w-h);line-height:var(--lh-h);letter-spacing:var(--track);text-wrap:balance}
h1{font-size:var(--h1)}h1.long{font-size:calc(var(--h1)*.8)}
h2{font-size:var(--h2)}
h3{font-size:var(--h3);line-height:1.3;letter-spacing:0;font-weight:600}
p{margin:0;text-wrap:pretty}
a{color:inherit}
[id]{scroll-margin-top:5.5rem}
:where(a,button,input,summary):focus-visible{outline:2px solid var(--focus);outline-offset:3px}
.wrap{width:min(var(--wrap),100% - 2.5rem);margin-inline:auto}
.narrow{max-width:46rem}
.section{padding-block:var(--pad)}
.section>.wrap>h2{max-width:24ch}
.section>.wrap>h2+*{margin-top:clamp(1.75rem,4vw,2.75rem)}
.lede{font-size:1.15em;line-height:1.5;color:var(--muted);max-width:var(--measure)}
.muted{color:var(--muted)}
.note{margin-top:.9rem;font-size:.92rem;color:var(--muted);max-width:60ch}
.eyebrow{margin-bottom:1rem;font-size:.98rem;color:var(--muted)}
.eyebrow.mono{font-family:var(--mono,ui-monospace,monospace);font-size:.84rem}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:.75rem 1rem;margin-top:1.75rem}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:2.9rem;padding:.7rem 1.35rem;border:1.5px solid transparent;border-radius:var(--r-control);font:inherit;font-weight:600;font-size:1rem;line-height:1.2;text-decoration:none;cursor:pointer;transition:background-color .15s,border-color .15s,color .15s}
.btn-primary{background:var(--accent);color:var(--accent-text)}
.btn-primary:hover{background:color-mix(in srgb,var(--accent) 86%,var(--text))}
.btn-ghost{border-color:color-mix(in srgb,var(--text) 40%,transparent)}
.btn-ghost:hover{border-color:var(--text)}
.nav{position:sticky;top:0;z-index:20;background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--border)}
.nav .wrap{display:flex;align-items:center;justify-content:space-between;gap:1rem;min-height:4.25rem}
.brand{display:inline-block;--bs:1.3rem;font-family:var(--font-heading);font-size:var(--bs);font-weight:700;letter-spacing:-.02em;text-decoration:none;text-transform:none;font-synthesis:none}
.bw1{--bs:1rem;font-weight:600;text-transform:uppercase;letter-spacing:.16em;margin-right:-.16em}
.bw2{--bs:1.45rem;text-transform:lowercase;letter-spacing:-.025em}
.bw3{font-family:var(--font-body);font-weight:600;letter-spacing:-.025em}
.bw4{--bs:1.45rem;font-weight:500;letter-spacing:-.015em}
.bw5{--bs:1rem;font-family:var(--font-body);font-weight:600;text-transform:uppercase;letter-spacing:.08em;margin-right:-.08em}
.nav .brand{white-space:nowrap;min-width:0}
.nav .btn{min-height:2.5rem;padding:.5rem 1.05rem;font-size:.94rem;white-space:nowrap;flex:none;text-transform:none;letter-spacing:0}
.links{display:none;gap:1.75rem;font-size:.97rem;color:var(--muted)}
.links a{text-decoration:none}.links a:hover,.footer a:hover{color:var(--text)}
@media(min-width:820px){.links{display:flex}}
.cta-s{display:none}
@media(max-width:480px){.nav .wrap{gap:.5rem}.nav .brand{font-size:calc(var(--bs)*.86);overflow:hidden;padding-right:.9rem;margin-right:-.5rem;-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - .9rem),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - .9rem),transparent)}.nav .btn{padding:.4rem .75rem;font-size:.84rem;min-height:2.75rem}.cta-l{display:none}.cta-s{display:inline}}
.strip{border-block:1px solid var(--border);padding-block:1.2rem}
.strip .wrap{display:grid;gap:.2rem 2rem}
.strip-k{font-weight:600}.strip-v{color:var(--muted)}
@media(min-width:760px){.strip .wrap{grid-template-columns:auto minmax(0,1fr);align-items:baseline}}
.rows{list-style:none;margin:0;padding:0;border-top:1px solid var(--text)}
.rows li{display:grid;gap:.3rem 2.5rem;padding:1.3rem 0;border-bottom:1px solid var(--border)}
.rows :is(h2,h3){font-size:var(--h3);line-height:1.3;letter-spacing:0;font-weight:600;text-transform:none;max-width:none}
.rows p{color:var(--muted);max-width:var(--measure)}
@media(min-width:800px){.rows li{grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);align-items:baseline}}
.list>.wrap>.rows:first-child{margin-top:0}
.page-head{padding:clamp(3rem,7vw,5.5rem) 0 var(--pad)}
.page-head h1{max-width:20ch}
.page-head .lede{margin-top:1.1rem}
.tiers{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,16.5rem),1fr));margin-top:clamp(1.75rem,4vw,3rem)}
.tier{display:flex;flex-direction:column;border:1px solid var(--border);border-radius:var(--r-card);background:var(--bg);padding:1.6rem 1.5rem 1.75rem}
.tier.on{border-color:var(--text);box-shadow:inset 0 0 0 1px var(--text)}
.tier :is(h2,h3){font-size:1.2rem;line-height:1.3;letter-spacing:0;font-weight:600;text-transform:none}
.tier-tag{font-size:.88rem;font-weight:600;margin-bottom:.4rem}
.price{margin:.5rem 0 .35rem;font-family:var(--font-heading);font-weight:var(--w-h);font-size:2.3rem;line-height:1.1;letter-spacing:-.02em}
.price small{margin-left:.4rem;font-family:var(--font-body);font-weight:400;font-size:.95rem;letter-spacing:0;color:var(--muted)}
.incl{list-style:none;margin:1.1rem 0 0;padding:0}
.incl li{padding:.55rem 0;border-top:1px solid var(--border);font-size:.97rem}
.cmp{overflow-x:auto}
@media(max-width:560px){.cmp table{font-size:.85rem}.cmp :is(td,thead th:not(:first-child)){width:4.6rem!important}.cmp :is(th,td){padding-right:.4rem!important}}
table{width:100%;border-collapse:collapse;font-size:.97rem}
th,td{text-align:left;padding:.85rem .75rem .85rem 0;border-bottom:1px solid var(--border);font-weight:400;vertical-align:top}
thead th{font-weight:600;border-bottom-color:var(--text)}
.cmp :is(td,thead th:not(:first-child)){width:9.5rem;color:var(--muted)}.cmp thead th{color:var(--text)}
.qa{max-width:46rem;border-top:1px solid var(--border)}
details{border-bottom:1px solid var(--border)}
summary{display:flex;justify-content:space-between;gap:1rem;padding:1.1rem 0;font-weight:600;cursor:pointer;list-style:none}
summary::-webkit-details-marker{display:none}
summary::after{content:"+";font-weight:400;flex:none}
details[open] summary::after{content:"\\2212"}
details p{padding-bottom:1.2rem;color:var(--muted);max-width:62ch}
.quote blockquote{margin:0;font-family:var(--font-heading);font-size:clamp(1.4rem,2.6vw,2rem);line-height:1.3;max-width:34ch}
.quote figure{margin:0}.quote figcaption{margin-top:1rem;color:var(--muted);font-size:.95rem}
.form{display:flex;flex-wrap:wrap;gap:.6rem;margin-top:1.75rem}
.form input,.field input{min-height:2.9rem;padding:.7rem 1rem;border-radius:var(--r-control);border:1px solid color-mix(in srgb,var(--text) 45%,transparent);background:var(--bg);color:var(--text);font:inherit}
.form input{flex:1 1 15rem;max-width:22rem}
.final{padding-block:var(--pad);border-top:1px solid var(--border)}
.final h2{font-size:clamp(2rem,4.6vw,3.5rem);max-width:18ch}
.pdp{padding:clamp(2.5rem,6vw,5rem) 0}
.pdp>.wrap{display:grid;gap:clamp(2rem,5vw,4.5rem);align-items:center}
.pdp-pic.is-photo{aspect-ratio:1;overflow:hidden;border-radius:var(--r-card)}
.pdp h1{font-size:clamp(2.1rem,3.9vw,3.5rem)}.pdp .price{margin-top:.9rem}.pdp .lede{margin-top:.9rem}
@media(min-width:900px){.pdp>.wrap{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
.keep{padding-block:clamp(2rem,4vw,3rem) var(--pad)}
.docs{padding:clamp(2.5rem,6vw,4.5rem) 0 var(--pad)}
.docs>.wrap{display:grid;gap:2.5rem;grid-template-columns:minmax(0,1fr)}
.docs-nav{display:grid;gap:.1rem;align-content:start;font-size:.97rem}
.docs-nav a{padding:.4rem 0;color:var(--muted);text-decoration:none}.docs-nav a:hover{color:var(--text)}
.docs-body{background:var(--bg)}
.docs-body h1{font-size:clamp(2.1rem,4vw,3.2rem)}
.docs-body .lede{margin-top:1rem}
.docs-body h2{margin-top:2.75rem;font-size:clamp(1.35rem,2.4vw,1.75rem);line-height:1.2}
.docs-body h3{margin-top:1.6rem}
.docs-body :is(h2,h3)+p{margin-top:.6rem;max-width:62ch}
@media(min-width:900px){.docs>.wrap{grid-template-columns:13rem minmax(0,44rem);column-gap:clamp(2rem,6vw,5rem)}.docs-nav{position:sticky;top:6rem}}
.app{display:grid;min-height:100vh}
.side{border-bottom:1px solid var(--border);padding:1.25rem;background:var(--surface)}
.side nav{display:flex;flex-wrap:wrap;gap:.25rem;margin-top:1rem}
.side nav a{padding:.5rem .7rem;border-radius:min(var(--r-control),10px);color:var(--muted);text-decoration:none}
.side nav a[aria-current]{background:var(--bg);color:var(--text);font-weight:600}
.main{padding:clamp(1.5rem,4vw,3rem) clamp(1.25rem,4vw,3.5rem) 3rem;max-width:62rem}
.main h1{font-size:clamp(1.9rem,3.4vw,2.6rem)}
.main .lede{margin-top:.6rem}
.main section{margin-top:clamp(2rem,5vw,3.25rem)}
.main h2{font-size:1.3rem;line-height:1.25;letter-spacing:0;margin-bottom:1rem}
.app-steps{margin:0;padding-left:1.3rem;display:grid;gap:.9rem}
.app-steps p,.app-foot{color:var(--muted)}
.app-foot{margin-top:3rem;padding-top:1.25rem;border-top:1px solid var(--border);font-size:.92rem}
@media(min-width:860px){.app{grid-template-columns:15rem minmax(0,1fr)}.side{border-bottom:0;border-right:1px solid var(--border);padding:1.5rem}.side nav{display:grid}}
.pay{padding:clamp(2.5rem,6vw,5rem) 0 var(--pad)}
.pay>.wrap{display:grid;gap:clamp(1.5rem,4vw,3rem);align-items:start}
.pay form{display:grid;gap:1.1rem}
.pay h1{font-size:clamp(2rem,3.6vw,2.8rem)}
.field{display:grid;gap:.4rem;font-weight:600;font-size:.97rem}
.sum{border:1px solid var(--border);border-radius:var(--r-card);background:var(--surface);padding:1.5rem}
.sum h2{font-size:1.2rem;letter-spacing:0;line-height:1.3;text-transform:none}
.sum-row{display:flex;justify-content:space-between;gap:1rem;margin-top:1rem;font-weight:600}
.sum p{margin-top:.75rem;color:var(--muted)}
@media(min-width:900px){.pay>.wrap{grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr)}}
.footer{padding:3.5rem 0;border-top:1px solid var(--border);font-size:.97rem;color:var(--muted)}
.footer .wrap{display:grid;gap:2rem}
.footer .brand{color:var(--text)}
.foot-line{margin-top:.8rem;max-width:32ch}
.footer nav{display:grid;gap:.1rem;align-content:start}
.footer nav a{padding:.25rem 0;text-decoration:none}
.legal{margin-top:2rem;font-size:.88rem}
@media(min-width:720px){.footer .wrap:first-child{grid-template-columns:2fr 1fr}}
${PHOTO_CSS}
${SCREEN_CSS}
${OFFER_CSS}
${doc.sections.some((id) => ["cases", "articles", "timeline", "roles"].includes(id)) ? ENTRY_CSS : ""}
${doc.sections.some((id) => ["product", "checkout", "dashboard"].includes(id)) ? JOB_CSS : ""}
@media(min-width:820px){
.ln1 .nav .wrap{display:grid;grid-template-columns:1fr auto 1fr}.ln1 .nav .brand{order:2}.ln1 .nav .links{order:1}.ln1 .nav .btn{order:3;justify-self:end}
.ln3 .nav .links{margin-left:auto}.ln3 .nav .btn{background:transparent;color:inherit;border-color:currentColor}
}
.ln2 .nav{top:.75rem;border-bottom:0;background:none;backdrop-filter:none}
.ln2 .nav .wrap{min-height:3.6rem;padding-inline:1.5rem .6rem;border:1px solid var(--border);border-radius:var(--r-nav,999px);background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(12px)}
.ln2 .nav .btn{border-radius:var(--r-nav,999px)}
@media(max-width:480px){.ln2 .nav .wrap{padding-inline:1.1rem .5rem}}
@media(min-width:960px){
.lq1 #faq>.wrap{max-width:none;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.7fr);column-gap:4rem;align-items:start}
.lq1 #faq>.wrap>.qa{margin-top:0;max-width:none}
.lq2 #faq>.wrap{max-width:none}
.lq2 #faq .qa{max-width:none;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:clamp(1.5rem,4vw,4rem);align-items:start}
.lc1 .final>.wrap{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);column-gap:4rem;align-items:end}
.lc1 .final>.wrap>h2{grid-row:1/span 2}.lc1 .final :is(.actions,.form){margin-top:0}
}
.lc2 .final{border-top:0;padding-block:clamp(1.5rem,4vw,3rem)}
.lc2 .final>.wrap{background:var(--panel-bg,var(--accent));color:var(--panel-fg,var(--accent-text));--focus:var(--panel-fg,var(--accent-text));border-radius:var(--r-card);padding:clamp(2.25rem,6vw,4.5rem) clamp(1.25rem,4vw,4rem)}
.lc2 .final .note{color:inherit}
.lc2 .final .btn-primary{background:var(--panel-fg,var(--accent-text));color:var(--panel-bg,var(--accent));border-color:transparent}
.lc2 .final .btn-primary:hover{background:var(--panel-fg,var(--accent-text));opacity:.9}
.lc2 .final input{background:transparent;border-color:currentColor;color:inherit}
.lc2 .final input::placeholder{color:inherit;opacity:.8}
.lc3 .final{text-align:center}.lc3 .final h2{margin-inline:auto}.lc3 .final :is(.actions,.form){justify-content:center}.lc3 .final .note{margin-inline:auto}
.lo1 .footer .wrap{grid-template-columns:1fr;justify-items:center;text-align:center;gap:1.25rem}.lo1 .footer nav{display:flex;flex-wrap:wrap;gap:.25rem 1.5rem;justify-content:center}.lo1 .foot-line{margin-inline:auto}
.lo2 .footer{overflow:hidden;padding-bottom:0}
.lo2 .footer::after{content:attr(data-name);display:block;margin-top:3rem;font-family:var(--font-heading);font-weight:700;font-size:min(13rem,15vw,calc((100vw - 3rem)/${nameFit}));line-height:.8;letter-spacing:-.05em;white-space:nowrap;text-align:center;color:color-mix(in srgb,var(--text) 10%,transparent);transform:translateY(12%)}
.lo3 .footer{background:var(--text);color:var(--bg);--focus:var(--bg);border-top:0}.lo3 .footer .brand{color:var(--bg)}.lo3 .footer a:hover{color:var(--bg)}
${d.css}
${leadsWithOffer(doc) ? LEAD_CSS : ""}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}`;
}

/**
 * The brand is the name set in type: one of six wordmark settings, chosen from
 * the brand's seed, or from its name when it has none. A page carries no logo.
 */
const brandClass = (doc: PageDoc) => `brand bw${wordmarkStyle(doc.brand.seed ?? doc.brand.name)}`;

const note = (doc: PageDoc) => (doc.content.reassurance.trim() ? `<p class="note">${esc(doc.content.reassurance)}</p>` : "");

/** Where the second button goes: the section its own words point at. */
function secondaryTarget(text: string): string {
  if (/\b(pric|plans?\b|fees?\b|subscription|membership|cost)/i.test(text)) return "pricing";
  if (/\b(menu|services?|sessions?|practice|episodes?|collection|materials|schedule|syllabus|areas|classes|trips?)\b/i.test(text)) return "offer";
  if (/\b(work|portfolio)\b/i.test(text)) return "work";
  return "how";
}

function actions(doc: PageDoc): string {
  const c = doc.content;
  const second = c.ctaSecondary.trim();
  return `<div class="actions"><a class="btn btn-primary" href="#start">${esc(c.cta)}</a>${
    second ? `<a class="btn btn-ghost" href="#${secondaryTarget(second)}">${esc(second)}</a>` : ""
  }</div>${note(doc)}`;
}

/**
 * The page's action as a control that can be wired to something: a form whose
 * button is the call to action. It asks for an email only when `email` is set;
 * without one it is the button alone, ready to post to a booking, shop or
 * donation flow.
 */
function actionForm(doc: PageDoc, email: boolean, text = doc.content.cta): string {
  return `<form class="form" action="#" method="post">${
    email ? `<input type="email" name="email" placeholder="name@example.com" aria-label="Email address" autocomplete="email" required>` : ""
  }<button class="btn btn-primary" type="submit">${esc(text)}</button></form>`;
}

/** Kinds whose hero may state a price beside the picture: the pages that are about the offer itself. */
const OFFER_KINDS = new Set<PageDoc["kind"]>(["saas_landing", "ai_landing", "features"]);

function heroBody(doc: PageDoc, mode: "actions" | "form"): HeroBody {
  const c = doc.content;
  // A page that lists its prices further down does not also state them in the hero.
  const priced = OFFER_KINDS.has(doc.kind) && !doc.sections.includes("pricing") ? c.tiers.filter((tier) => tier.name.trim() && tier.price.trim()).slice(0, 4) : [];
  const tier = priced.find((item) => item.highlight) ?? priced[0];
  const caption = esc(label(doc, "pricing"));
  return {
    eyebrow: esc(c.eyebrow.trim()),
    h1: `<h1${c.headline.length > 46 ? ' class="long"' : ""}>${esc(c.headline)}</h1>`,
    rest: `<p class="lede">${esc(c.subhead)}</p>${mode === "form" ? `${actionForm(doc, true)}${note(doc)}` : actions(doc)}`,
    fact: tier ? { label: caption, name: esc(tier.name), value: esc(priceOf(tier)) } : null,
    spec: priced.length ? { caption, rows: priced.map((item) => [esc(item.name), esc(priceOf(item))]) } : null,
  };
}

/**
 * The closing asks for an email only when an email is how the action starts:
 * a software sign-up, an alert or a newsletter, or something a person arranges
 * by replying (a quote, a consultation, a first class). A restaurant's "Book a
 * table" and a shop's "Shop coffee" are a button and nothing else.
 */
const EMAIL_ACTION = /\b(e-?mail|alerts?|newsletter|waitlist|notify|subscribe|quote|valuation|consultation|appointment|session|class|cohort|project|demo|call)\b/i;
const wantsEmail = (doc: PageDoc) => doc.kind !== "ecommerce_pdp" && !/^(?:call|phone|ring)\b/i.test(doc.content.cta) && (EMAIL_ACTION.test(doc.content.cta) || isSoftware(doc));

/**
 * What a page connects to or handles, as rows. A heading that would only say
 * the headline again is left out and the items step up a level.
 */
function list(doc: PageDoc): string {
  const id = "offer";
  const shown = doc.content.items.filter((item) => item.title.trim());
  if (!shown.length) return "";
  const title = label(doc, "items");
  const bare = echoes(title, doc.content.headline);
  const level = bare ? "h2" : "h3";
  return `<section class="section list" id="${id}" ${bare ? `aria-label="${esc(title)}"` : `aria-labelledby="${id}-h"`}><div class="wrap">${bare ? "" : `<h2 id="${id}-h">${esc(title)}</h2>`}<ul class="rows">${shown
    .map((item) => `<li><${level}>${esc(item.title)}</${level}><p>${esc(item.body)}</p></li>`)
    .join("")}</ul></div></section>`;
}

/** What the business offers, set out in its own form: a menu, a timetable, a shelf. */
function offer(doc: PageDoc, form: OfferForm): string {
  const title = label(doc, "items");
  const bare = echoes(title, doc.content.headline);
  const body = offerList(form, doc.content.items, bare ? "h2" : "h3");
  return `<section class="section offer" id="offer" ${bare ? `aria-label="${esc(title)}"` : 'aria-labelledby="offer-h"'}><div class="wrap">${bare ? "" : `<h2 id="offer-h">${esc(title)}</h2>`}${body}</div></section>`;
}

/**
 * What each tier includes, with "Everything in Team" lines followed back to
 * the tier they name: a tier that inherits a feature has it.
 */
function inclusions(tiers: Tier[]): { rows: string[]; has: (tier: number, row: string) => boolean } {
  const inherit = /^everything in ([^,.]+)/i;
  const own = tiers.map((tier) => tier.features.filter((line) => !inherit.test(line)));
  const sets = tiers.map((tier, index) => {
    const set = new Set(own[index]);
    const seen = new Set([index]);
    const queue = [tier];
    while (queue.length) {
      for (const line of queue.pop()!.features) {
        const named = line.match(inherit)?.[1].trim().toLowerCase();
        const parent = named ? tiers.findIndex((other) => other.name.trim().toLowerCase() === named) : -1;
        if (parent < 0 || seen.has(parent)) continue;
        seen.add(parent);
        own[parent].forEach((item) => set.add(item));
        queue.push(tiers[parent]);
      }
    }
    return set;
  });
  return { rows: [...new Set(own.flat())], has: (tier, row) => sets[tier].has(row) };
}

const SECTIONS: Record<SectionId, (doc: PageDoc) => string> = {
  // Nothing on a checkout competes with paying: the name, and no menu or second button.
  nav: (doc) => doc.kind === "checkout" ? `<header class="nav"><div class="wrap"><a class="${brandClass(doc)}" href="#top">${esc(doc.brand.name)}</a></div></header>` :
    `<header class="nav"><div class="wrap"><a class="${brandClass(doc)}" href="#top">${esc(doc.brand.name)}</a><nav class="links" aria-label="Main">${NAV_SLOT}</nav>${doc.kind === "thank_you" ? "" : navCta(doc)}</div></header>`,
  hero: (doc) => {
    const id = directionOf(doc);
    const { hero } = picturesFor(doc, id);
    return leadsWithOffer(doc) ? leadHero(doc, id, heroBody(doc, "actions"), hero) : dir(doc).hero(doc, heroBody(doc, "actions"), hero);
  },
  hero_split: (doc) => dir(doc).hero(doc, heroBody(doc, "actions"), picturesFor(doc, directionOf(doc)).hero),
  hero_form: (doc) => dir(doc).hero(doc, heroBody(doc, "form"), picturesFor(doc, directionOf(doc)).hero),
  pills: (doc) => {
    // A business whose list is something to read (a menu, a timetable) sets it out in full. Names alone stay a strip.
    if (leadsWithOffer(doc)) return "";
    const form = offerForm(doc);
    if (form) return offer(doc, form);
    const names = doc.content.items.map((item) => item.title.trim()).filter(Boolean).slice(0, 8);
    if (!names.length) return "";
    return `<section class="strip" id="offer" aria-label="${esc(label(doc, "items"))}"><div class="wrap"><p class="strip-k">${esc(label(doc, "items"))}</p><p class="strip-v">${esc(sentenceList(names))}</p></div></section>`;
  },
  features: (doc) => (doc.content.features.length ? dir(doc).features(doc, head(doc, "features", "features"), doc.content.features) : ""),
  steps: (doc) => (doc.content.steps.length ? dir(doc).steps(doc, head(doc, "how", "steps"), doc.content.steps) : ""),
  visual: (doc) => {
    // The band is the brand's line beside the page's second picture. Without a picture, or a line of its own, it would be filler.
    const picture = picturesFor(doc, directionOf(doc)).band;
    const line = doc.brand.tagline.trim();
    if (!picture || !line || same(line, doc.content.headline)) return "";
    return dir(doc).band(doc, picture);
  },
  pricing: (doc) => {
    const c = doc.content;
    // As the first section after the nav (a pricing page), it carries the H1.
    const lead = doc.sections[1] === "pricing";
    const level = lead ? "h2" : "h3";
    const tiers = c.tiers
      .map(
        (tier) =>
          `<article class="tier${tier.highlight ? " on" : ""}">${tier.highlight ? `<p class="tier-tag">Recommended</p>` : ""}<${level}>${esc(tier.name)}</${level}><p class="price">${esc(tier.price)}${
            tier.period ? `<small>${esc(tier.period)}</small>` : ""
          }</p><p class="muted">${esc(tier.blurb)}</p>${tier.features.length ? `<ul class="incl">${tier.features.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>` : ""}</article>`,
      )
      .join("");
    const grid = tiers ? `<div class="tiers">${tiers}</div>` : "";
    if (lead)
      return `<section class="page-head" id="pricing"><div class="wrap"><h1${c.headline.length > 46 ? ' class="long"' : ""}>${esc(c.headline)}</h1><p class="lede">${esc(c.subhead)}</p>${grid}<div class="actions"><a class="btn btn-primary" href="#start">${esc(c.cta)}</a></div>${note(doc)}</div></section>`;
    return `<section class="section" id="pricing" aria-labelledby="pricing-h"><div class="wrap"><h2 id="pricing-h">${esc(label(doc, "pricing"))}</h2>${grid}${note(doc)}</div></section>`;
  },
  compare: (doc) => {
    const tiers = doc.content.tiers;
    const { rows, has } = inclusions(tiers);
    // A table is worth drawing only when tiers share something: three products with nothing in common are not a comparison.
    const shared = rows.filter((row) => tiers.filter((_, index) => has(index, row)).length > 1);
    if (tiers.length < 2 || !shared.length) return "";
    return `<section class="section" aria-labelledby="compare"><div class="wrap"><h2 id="compare">What each includes</h2><div class="cmp"><table><thead><tr><th scope="col"><span class="sr">Included</span></th>${tiers
      .map((tier) => `<th scope="col">${esc(tier.name)}</th>`)
      .join("")}</tr></thead><tbody>${rows
      .slice(0, 10)
      .map((row) => `<tr><th scope="row">${esc(row)}</th>${tiers.map((_, index) => `<td>${has(index, row) ? "Included" : `<span class="sr">Not included</span>`}</td>`).join("")}</tr>`)
      .join("")}</tbody></table></div></div></section>`;
  },
  quote: (doc) =>
    doc.content.quote?.text.trim()
      ? `<section class="section quote" aria-label="Customer quote"><div class="wrap"><figure><blockquote>“${esc(doc.content.quote.text.trim())}”</blockquote><figcaption>${esc(doc.content.quote.name)}</figcaption></figure></div></section>`
      : "",
  faq: (doc) =>
    doc.content.faqs.length
      ? `<section class="section" id="faq" aria-labelledby="faq-h"><div class="wrap narrow"><h2 id="faq-h">${esc(doc.sections.includes("next_steps") ? LABELS.faq : label(doc, "faq"))}</h2><div class="qa">${doc.content.faqs
          .map((item) => `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`)
          .join("")}</div></div></section>`
      : "",
  cta: (doc) =>
    `<section class="final" id="start" aria-labelledby="start-h"><div class="wrap"><h2 id="start-h">${esc(doc.content.closing)}</h2>${
      // The size is chosen beside the picture, so a product page's last button goes back up to it.
      doc.kind === "ecommerce_pdp" ? `<div class="actions"><a class="btn btn-primary" href="#buy">${esc(doc.content.cta)}</a></div>` : actionForm(doc, wantsEmail(doc))
    }${note(doc)}</div></section>`,
  cases: (doc) => entries(doc, "work"),
  values: (doc) => (doc.content.features.length ? dir(doc).features(doc, head(doc, "values", "values"), doc.content.features) : ""),
  product: (doc) => {
    const c = doc.content;
    const picture = picturesFor(doc, directionOf(doc)).hero;
    return `<section class="pdp" id="top"><div class="wrap">${picture ? `<div class="pdp-pic is-${picture.kind}">${picture.html}</div>` : ""}<div class="pdp-copy"><h1>${esc(c.product.name)}</h1><p class="price">${esc(c.product.price)}</p><p class="lede">${esc(
      c.product.detail,
    )}</p>${buyForm(doc)}${note(doc)}</div></div></section>`;
  },
  articles: (doc) => entries(doc, "articles"),
  docs: (doc) => {
    const c = doc.content;
    const more = c.faqs.slice(0, 4);
    return `<section class="docs" id="top"><div class="wrap"><nav class="docs-nav" aria-label="On this page">${c.steps.map((step, index) => `<a href="#step-${index + 1}">${esc(step.title)}</a>`).join("")}${
      more.length ? `<a href="#more">${esc(label(doc, "faq"))}</a>` : ""
    }</nav><article class="docs-body"><h1>${esc(c.headline)}</h1><p class="lede">${esc(c.subhead)}</p>${c.steps
      .map((step, index) => `<h2 id="step-${index + 1}">${index + 1}. ${esc(step.title)}</h2><p>${esc(step.body)}</p>`)
      .join("")}${more.length ? `<h2 id="more">${esc(label(doc, "faq"))}</h2>${more.map((item) => `<h3>${esc(item.q)}</h3><p>${esc(item.a)}</p>`).join("")}` : ""}</article></div></section>`;
  },
  timeline: (doc) => entries(doc, "updates"),
  roles: (doc) => entries(doc, "roles"),
  directory: (doc) => {
    const form = offerForm(doc);
    return form ? offer(doc, form) : list(doc);
  },
  dashboard: (doc) => {
    const own = dashboardMain(doc);
    if (own)
      return `<div class="app" id="top"><aside class="side"><a class="${brandClass(doc)}" href="#top">${esc(doc.brand.name)}</a><nav aria-label="Sections">${own.links
        .map(([id, text], index) => `<a href="#${id}"${index === 0 ? ' aria-current="page"' : ""}>${esc(text)}</a>`)
        .join("")}</nav></aside><main class="main">${own.main}<footer class="app-foot"><p>${esc(doc.brand.name)}. ${esc(doc.brand.tagline)}</p></footer></main></div>`;
    const c = doc.content;
    const items = c.items.filter((item) => item.title.trim());
    const help = c.faqs.slice(0, 3);
    const links: [string, string][] = [["top", "Overview"]];
    if (items.length) links.push(["offer", label(doc, "items")]);
    if (c.steps.length) links.push(["how", label(doc, "steps")]);
    if (help.length) links.push(["help", label(doc, "faq")]);
    return `<div class="app" id="top"><aside class="side"><a class="${brandClass(doc)}" href="#top">${esc(doc.brand.name)}</a><nav aria-label="Sections">${links
      .map(([id, text], index) => `<a href="#${id}"${index === 0 ? ' aria-current="page"' : ""}>${esc(text)}</a>`)
      .join("")}</nav></aside><main class="main"><h1>${esc(c.headline)}</h1><p class="lede">${esc(c.subhead)}</p>${
      items.length
        ? `<section id="offer" aria-labelledby="offer-h"><h2 id="offer-h">${esc(label(doc, "items"))}</h2><ul class="rows">${items.map((item) => `<li><h3>${esc(item.title)}</h3><p>${esc(item.body)}</p></li>`).join("")}</ul></section>`
        : ""
    }${
      c.steps.length
        ? `<section id="how" aria-labelledby="how-h"><h2 id="how-h">${esc(label(doc, "steps"))}</h2><ol class="app-steps">${c.steps.map((step) => `<li><strong>${esc(step.title)}</strong><p>${esc(step.body)}</p></li>`).join("")}</ol></section>`
        : ""
    }${
      help.length
        ? `<section id="help" aria-labelledby="help-h"><h2 id="help-h">${esc(label(doc, "faq"))}</h2><div class="qa">${help.map((item) => `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`).join("")}</div></section>`
        : ""
    }<footer class="app-foot"><p>${esc(doc.brand.name)}. ${esc(doc.brand.tagline)}</p></footer></main></div>`;
  },
  checkout: checkoutSection,
  next_steps: (doc) => {
    const c = doc.content;
    return `<section class="page-head" id="top"><div class="wrap"><h1${c.headline.length > 46 ? ' class="long"' : ""}>${esc(c.headline)}</h1><p class="lede">${esc(c.subhead)}</p></div></section>${
      c.steps.length ? dir(doc).steps(doc, { id: "how", title: c.labels?.steps?.trim() || "What happens next" }, c.steps) : ""
    }${
      // The visitor has already signed up: the one useful action left is keeping these steps.
      c.steps.length ? `<div class="wrap keep"><form action="#" method="post"><button class="btn btn-primary" type="submit">Email me these steps</button></form></div>` : ""
    }`;
  },
  footer: (doc) =>
    `<footer class="footer" data-name="${esc(doc.brand.name)}"><div class="wrap"><div><a class="${brandClass(doc)}" href="#top">${esc(doc.brand.name)}</a>${
      doc.brand.tagline.trim() && !same(doc.brand.tagline, doc.content.headline) ? `<p class="foot-line">${esc(doc.brand.tagline)}</p>` : ""
    }</div><nav aria-label="On this page">${NAV_SLOT}</nav></div><div class="wrap legal"><p>© ${esc(doc.brand.name)}</p></div></footer>`,
};

/**
 * Menu and footer links go only to sections the page has: a portfolio page has
 * no pricing or FAQ, so a fixed "Features, Pricing, FAQ" menu led nowhere. A
 * link is named by the page's own heading when that is short enough for a menu.
 */
const NAV_SLOT = "\u0000nav\u0000";
const NAV_TARGETS: [id: string, text: string, own?: LabelId][] = [
  ["features", "Overview"],
  ["offer", "What we offer", "items"],
  ["work", "Work", "work"],
  ["how", "How it works"],
  ["values", "About"],
  ["articles", "Articles", "articles"],
  ["roles", "Open roles", "roles"],
  ["updates", "Updates", "updates"],
  ["pricing", "Pricing", "pricing"],
  ["compare", "Compare"],
  ["faq", "Questions"],
];

function navLinks(doc: PageDoc, body: string): string {
  const has = (id: string) => body.includes(` id="${id}"`);
  const picked = NAV_TARGETS.filter(([id]) => has(id));
  // Pricing and questions are what visitors look for, so they keep their place when present.
  const keep = picked.filter(([id]) => id === "pricing" || id === "faq");
  const rest = picked.filter(([id]) => id !== "pricing" && id !== "faq").slice(0, 3 - keep.length);
  const order = new Map(NAV_TARGETS.map(([id], index) => [id, index]));
  return [...rest, ...keep]
    .sort((a, b) => order.get(a[0])! - order.get(b[0])!)
    .map(([id, text, own]) => {
      const named = own ? ((own === "items" ? voiceOfSeed(doc.brand.seed)?.offerNav : "") || label(doc, own)) : "";
      return `<a href="#${id}">${esc(named && named.length <= 16 ? named : text)}</a>`;
    })
    .join("");
}

/** Where root-relative pictures (the library's own photography) are served from. */
const ASSET_BASE = process.env.NEXT_PUBLIC_APP_URL || "https://www.tactmcp.com";

export function renderSections(input: PageDoc, assetBase = ASSET_BASE): string {
  const doc = withAssetBase(input, assetBase);
  const body = doc.sections
    .map((id) => SECTIONS[id](doc))
    .filter(Boolean)
    .join("\n");
  const links = navLinks(doc, body);
  // A page with no named sections gets no menu rather than an empty one.
  const linked = links ? body.split(NAV_SLOT).join(links) : body.replace(/<nav [^>]*>\u0000nav\u0000<\/nav>/g, "");
  // The main action goes to #start, the closing section. A page without one (a waitlist) signs up in its first form.
  const anchored = linked.includes(' id="start"') ? linked : linked.replace('<form class="form"', '<form id="start" class="form"');
  // Any other in-page link to a section this page lacks goes to its first content section instead.
  const ids = new Set([...anchored.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  const fallback = NAV_TARGETS.find(([id]) => ids.has(id))?.[0] ?? (ids.has("start") ? "start" : "top");
  return anchored.replace(/href="#([a-z0-9-]+)"/g, (link, id: string) => (id === "top" || ids.has(id) ? link : `href="#${fallback}"`));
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
