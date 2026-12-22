import type { HeroBody } from "./directions";
import { offerForm, offerList } from "./offers";
import { esc, labelOf, type Picture } from "./parts";
import type { DirectionId, PageDoc } from "./types";

/**
 * A landing page that opens with the thing its visitors came for: tonight's
 * menu, this week's classes, the bags on the shelf, the next departures.
 *
 * A direction decides how a hero looks. Left to decide what is in it as well,
 * all of a direction's businesses opened on the same skeleton: a headline, a
 * sentence, two buttons and a photograph. Here the business decides what is in
 * the hero and the direction draws it.
 */

const LEADS = new Set(["restaurant", "fitness", "coffee", "travel", "podcast", "course", "clinic"]);

/** Wide objects run under the headline; tall ones stand beside it. */
const WIDE = new Set(["timetable", "shelf"]);

/** True when this page's hero is its own list, so the list is not repeated below. */
export function leadsWithOffer(doc: PageDoc): boolean {
  return doc.kind === "saas_landing" && doc.sections.includes("pills") && LEADS.has(doc.brand.seed?.split("--")[1] ?? "") && offerForm(doc) !== null && doc.content.items.length > 0;
}

export function leadHero(doc: PageDoc, id: DirectionId, body: HeroBody, picture: Picture | null): string {
  const form = offerForm(doc)!;
  return `<section class="lo-hero lo-${id} ${WIDE.has(form) ? "lo-wide" : "lo-tall"}" id="top" style="--lw:${Math.max(6, ...doc.content.headline.split(/[\s-]+/).map((word) => word.length))}"><div class="wrap"><div class="lo-head">${body.h1}<div class="lo-rest">${body.rest}</div></div><div class="lo-obj offer" id="offer" role="group" aria-labelledby="offer-h"><h2 id="offer-h">${esc(
    labelOf(doc, "items"),
  )}</h2>${offerList(form, doc.content.items, "h3")}</div>${picture ? `<div class="lo-pic is-${picture.kind}">${picture.html}</div>` : ""}</div></section>`;
}

export const LEAD_CSS = `.lo-hero{padding:clamp(2rem,4.5vw,4rem) 0 clamp(2.5rem,6vw,5rem)}
.lo-hero>.wrap{display:grid;gap:clamp(1.75rem,3.5vw,3rem);grid-template-columns:minmax(0,1fr)}
.lo-hero h1{font-size:min(var(--h1),clamp(2.3rem,4.6vw,4.4rem))}.lo-hero .lede{margin-top:1.1rem}
.lo-obj{padding:0!important;min-width:0}.lo-obj>h2{font-size:clamp(1.35rem,2.2vw,1.75rem);line-height:1.15;margin:0 0 1.1rem!important;text-align:left!important}
.lo-pic{overflow:hidden;border-radius:var(--r-card);aspect-ratio:16/10;min-height:0}
.lo-tall .of-menu,.lo-tall .of-list,.lo-tall .of-sequence{grid-template-columns:minmax(0,1fr)!important}
.lo-tall .of-menu{gap:0}.lo-tall .of-menu li{padding:1rem 0;border-top:1px solid var(--border)}.lo-tall .of-menu :is(h3){font-size:clamp(1.2rem,1.9vw,1.5rem)}
#offer.lo-obj :is(.of-list,.of-sequence) li{grid-template-columns:minmax(0,1fr) auto!important;gap:.15rem 1.25rem;padding:.95rem 0}
.lo-obj :is(.of-list,.of-sequence) li{display:grid}
#offer.lo-obj :is(.of-list,.of-sequence)>li>*{grid-area:auto/1/auto/-1!important}#offer.lo-obj .priced>li>.of-price{grid-area:1/2!important;text-align:right}
#offer.lo-obj .priced:not(.marked)>li>h3,#offer.lo-obj .marked.priced>li>.of-mark{grid-area:1/1!important}
@media(min-width:960px){
.lo-tall>.wrap{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:auto 1fr;column-gap:clamp(2.5rem,5vw,5rem)}.lo-tall .lo-obj{grid-area:1/2/3/3}
.lo-tall .lo-pic{aspect-ratio:auto;min-height:15rem;position:relative}.lo-tall .lo-pic .ph{position:absolute;inset:0}
.lo-wide>.wrap{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr)}.lo-wide .lo-obj{grid-column:1/-1;order:3}.lo-wide .lo-head{align-self:center}:is(.lo-poster,.lo-kinetic).lo-wide .lo-pic{aspect-ratio:auto;height:100%;min-height:20rem;position:relative}:is(.lo-poster,.lo-kinetic).lo-wide .lo-pic .ph{position:absolute;inset:0}
.lh1 .lo-tall:not(.lo-editorial) .lo-obj{grid-area:1/1/3/2}.lh1 .lo-wide:not(.lo-cinematic) .lo-head{order:2}.lh1 .lo-wide .lo-pic{order:1}
}
.lo-cinematic{padding-top:0}.lo-cinematic .lo-pic{border-radius:0;order:-1;width:100vw;margin-left:calc(50% - 50vw);aspect-ratio:auto;height:clamp(15rem,44vh,27rem);min-height:0}
@media(min-width:960px){.lo-cinematic>.wrap{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:auto!important}.lo-cinematic .lo-pic{grid-area:1/1/2/-1!important}.lo-cinematic .lo-obj{grid-area:2/2/3/3!important;background:var(--bg);margin-top:-9rem;position:relative;padding:2.25rem 0 0 2.5rem!important}.lo-cinematic .lo-head{grid-area:2/1/3/2;align-self:start}
.lo-cinematic.lo-wide .lo-head{grid-area:2/1/3/-1;display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:3rem;align-items:end}.lo-cinematic.lo-wide .lo-obj{grid-area:3/1/4/-1!important;margin-top:0;padding:0!important}}
.lo-atelier .lo-pic{border-radius:calc(var(--r-card) + 10px)}.lo-atelier.lo-tall .lo-obj{background:var(--surface);border:1px solid var(--border);border-radius:calc(var(--r-card) + 10px);padding:clamp(1.25rem,3vw,2.25rem)!important}
.lo-editorial h1{font-size:var(--h1)}
@media(min-width:960px){.lo-editorial>.wrap{grid-template-rows:auto auto!important}.lo-editorial .lo-head{display:contents}.lo-editorial h1{grid-column:1/-1;max-width:16ch}.lo-editorial .lo-rest{border-top:1px solid var(--text);padding-top:1.25rem;order:1}.lo-editorial .lo-obj{order:2;border-top:1px solid var(--text);padding-top:1.25rem!important}.lo-editorial.lo-tall .lo-obj{grid-area:2/2/4/3}.lo-editorial.lo-tall .lo-pic{grid-area:3/1/4/2}.lo-editorial .lo-pic{order:1}.lo-editorial.lo-tall>.wrap{grid-template-rows:auto auto 1fr!important}.lo-editorial.lo-wide .lo-obj{order:3}}
.lo-kinetic{padding-top:clamp(1.25rem,3vw,2rem)}.lo-kinetic>.wrap{gap:.9rem}.lo-kinetic>.wrap>*{border-radius:calc(var(--r-card) + 10px)}.lo-kinetic .lo-head{background:var(--surface);border:1px solid var(--border);padding:clamp(1.5rem,3.5vw,3rem);align-self:stretch!important}
.lo-kinetic .lo-obj{background:var(--text);color:var(--bg);--muted:color-mix(in srgb,var(--bg) 78%,var(--text));--border:color-mix(in srgb,var(--bg) 26%,var(--text));--surface:color-mix(in srgb,var(--bg) 9%,var(--text));--focus:var(--bg);padding:clamp(1.5rem,3.5vw,3rem)!important}
.lo-product .lo-obj{background:var(--bg);border-radius:calc(var(--r-card) + 4px);box-shadow:0 0 0 1px var(--border),0 34px 60px -34px color-mix(in srgb,var(--text) 55%,transparent);padding:clamp(1.25rem,3vw,2.25rem)!important}
.lo-poster{background:var(--accent);color:var(--accent-text);--focus:var(--accent-text)}.lo-poster .lede,.lo-poster .note{color:inherit}.lo-poster .lo-head .btn-primary{background:var(--accent-text);color:var(--accent);border-color:var(--accent-text)}.lo-poster .lo-head .btn-ghost{border-color:currentColor}
.lo-poster h1{font-size:min(clamp(2.5rem,6vw,5.4rem),calc(min(33rem,86vw)/(var(--lw)*.8)))}.lo-poster .lo-obj{background:var(--bg);color:var(--text);--focus:var(--text);border:3px solid var(--text);box-shadow:10px 10px 0 var(--text);margin:0 10px 10px 0;padding:clamp(1.25rem,2.5vw,2rem)!important}.lo-poster .lo-obj>h2{text-transform:uppercase}.lo-poster .lo-pic{border:3px solid var(--text)}.lo-poster .of-menu li{border-top:3px solid var(--text)}
.lo-organic .lo-pic{border-radius:999px 999px calc(var(--r-card) + 6px) calc(var(--r-card) + 6px);aspect-ratio:4/3}.lo-organic.lo-tall .lo-obj{background:color-mix(in srgb,var(--accent) 8%,var(--bg));border-radius:calc(var(--r-card) + 8px);padding:clamp(1.5rem,3vw,2.5rem)!important}.lo-organic.lo-tall .of-text{color:var(--text)}
@media(min-width:960px){.lo-organic.lo-tall .lo-pic{min-height:19rem}}
.lo-blueprint{border-bottom:1px solid var(--border)}.lo-blueprint :is(.lo-head,.lo-obj){background:var(--bg);border:1px solid var(--border);padding:clamp(1.25rem,2.5vw,2rem)!important}.lo-blueprint>.wrap{gap:1rem}.lo-blueprint .lo-pic{border:1px solid var(--text);border-radius:0}.lo-blueprint .lo-obj :is(.of-menu,.of-list,.of-sequence,.of-shelf){border:0}.lo-blueprint .lo-obj li{padding-inline:0!important}.lo-blueprint .of-shelf li{padding-inline:1.1rem!important}`;
