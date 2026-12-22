import { echoes, esc, imageFor, labelOf } from "./parts";
import { closeUps, type CloseUp } from "./photo-frames";
import type { Feature, LabelId, PageDoc } from "./types";

/**
 * The four pages that are a list, each drawn as the thing it is: articles with
 * linked titles, updates as a dated log, jobs with their hours and a way to
 * apply, and work shown in pictures. One shared row of "title, sentence" made
 * a blog, a changelog and a careers page the same page.
 */

export type EntryKind = "work" | "articles" | "updates" | "roles";

const HOURS = /\b(full time|part time|freelance|seasonal|volunteer|days? a week|remote|hybrid|by the day)\b/i;

/** "Build the scheduler. Remote, full time." is a job and its terms: the last sentence is the terms when it reads like them. */
function terms(body: string): { text: string; terms: string } {
  const parts = body.trim().split(/(?<=\.)\s+/);
  const last = parts[parts.length - 1] ?? "";
  if (parts.length < 2 || !HOURS.test(last)) return { text: body.trim(), terms: "" };
  // "Full time or part time, in clinic." and "Volunteer, two hours a week." are both one line of terms.
  return { text: parts.slice(0, -1).join(" "), terms: last.replace(/\.$/, "") };
}

/** Packs whose close-ups really show the work each caption names. A crewneck captioned "The beanie" is worse than no picture. */
const CAPTIONED = new Set(["studio", "photography", "coffee", "fitness"]);

const RATIO = { hero: 16 / 9, detail: 0.8 } as const;
const FRAME = 4 / 3;

/** One close-up inside a photograph, placed by its own arithmetic so the named point is in the middle of the frame. */
function crop(doc: PageDoc, shot: CloseUp): string {
  const image = doc.images?.[shot.src];
  if (!image?.src) return "";
  const wide = RATIO[shot.src] > FRAME;
  const w = (wide ? (RATIO[shot.src] / FRAME) * 100 : 100) * shot.zoom;
  const h = (wide ? 100 : (FRAME / RATIO[shot.src]) * 100) * shot.zoom;
  const whole = shot.zoom === 1 && !shot.x && !shot.y;
  const at = (point: number, size: number) => Math.min(0, Math.max(100 - size, 50 - (point / 100) * size));
  const left = at(whole ? (wide ? 66 : 50) : shot.x, w);
  const top = at(whole ? 40 : shot.y, h);
  const size = shot.src === "detail" ? 'width="880" height="1100"' : 'width="1536" height="864"';
  return `<div class="en-crop"><img src="${esc(image.src)}" ${size} alt="${esc(whole ? image.alt : `Detail: ${image.alt.charAt(0).toLowerCase()}${image.alt.slice(1)}`)}" loading="lazy" decoding="async" style="width:${w.toFixed(1)}%;height:${h.toFixed(1)}%;left:${left.toFixed(1)}%;top:${top.toFixed(1)}%"></div>`;
}

const LABEL: Record<EntryKind, LabelId> = { work: "work", articles: "articles", updates: "updates", roles: "roles" };

export function entries(doc: PageDoc, kind: EntryKind): string {
  const items = doc.content.items.filter((item) => item.title.trim());
  if (!items.length) return "";
  const title = labelOf(doc, LABEL[kind]);
  const bare = echoes(title, doc.content.headline);
  const h = bare ? "h2" : "h3";
  const date = (item: Feature) => (item.date?.trim() ? `<p class="en-date">${esc(item.date)}</p>` : "");
  let list: string;
  if (kind === "articles") {
    list = `<ul class="en-articles">${items
      .map((item, i) => `<li id="article-${i + 1}">${date(item)}<${h}><a href="#article-${i + 1}">${esc(item.title)}</a></${h}><p>${esc(item.body)}</p></li>`)
      .join("")}</ul>`;
  } else if (kind === "updates") {
    list = `<ul class="en-log${items.some((item) => item.date) ? " dated" : ""}">${items.map((item) => `<li>${date(item)}<div><${h}>${esc(item.title)}</${h}><p>${esc(item.body)}</p></div></li>`).join("")}</ul>`;
  } else if (kind === "roles") {
    list = `<ul class="en-roles">${items
      .map((item) => {
        const role = terms(item.body);
        return `<li><div><${h}>${esc(item.title)}</${h}><p>${esc(role.text)}</p></div>${role.terms ? `<p class="en-terms">${esc(role.terms)}</p>` : ""}<a class="en-apply" href="#start">Ask about this role<span class="sr">: ${esc(item.title)}</span></a></li>`;
      })
      .join("")}</ul>`;
  } else {
    const own = ["hero", "detail"].every((slot) => !doc.images?.[slot as "hero"] || /\/photos\//.test(doc.images[slot as "hero"]!.src ?? ""));
    const shots = own && imageFor(doc, "hero") ? closeUps(doc.brand.seed) : [];
    const rows = `<ul class="rows">${items.map((item) => `<li><${h}>${esc(item.title)}</${h}><p>${esc(item.body)}</p></li>`).join("")}</ul>`;
    if (shots.length >= items.length && CAPTIONED.has(doc.brand.seed?.split("--")[1] ?? "")) {
      list = `<ul class="en-cases">${items.map((item, i) => `<li>${crop(doc, shots[i])}<${h}>${esc(item.title)}</${h}><p>${esc(item.body)}</p></li>`).join("")}</ul>`;
    } else {
      // Close-ups that are of the business, not of each item, stand together above the list and caption nothing. The hero is not shown again.
      const strip = shots.filter((shot) => shot.zoom > 1 || shot.src === "detail").slice(0, 3);
      list = `${strip.length === 3 ? `<div class="en-strip">${strip.map((shot) => crop(doc, shot)).join("")}</div>` : ""}${rows}`;
    }
  }
  return `<section class="section list en-${kind}-s" id="${kind}" ${bare ? `aria-label="${esc(title)}"` : `aria-labelledby="${kind}-h"`}><div class="wrap">${bare ? "" : `<h2 id="${kind}-h">${esc(title)}</h2>`}${list}</div></section>`;
}

export const ENTRY_CSS = `:is(.en-articles,.en-log,.en-roles,.en-cases){list-style:none;margin-bottom:0;padding:0}
:is(.en-articles,.en-log,.en-roles,.en-cases) :is(h2,h3){font-size:clamp(1.25rem,2vw,1.6rem);line-height:1.2;letter-spacing:-.01em;font-weight:var(--w-h);max-width:26ch}
:is(.en-articles,.en-log,.en-roles,.en-cases) p{color:var(--muted);max-width:var(--measure)}
.en-date{font-size:.95rem}
.en-articles{display:grid;gap:clamp(2rem,4vw,3rem) clamp(1.5rem,4vw,4rem)}
.en-articles li{border-top:1px solid var(--border);padding-top:1.1rem}.en-articles li:first-child{border-top-color:var(--text)}
.en-articles :is(h2,h3){margin:.35rem 0 .5rem}.en-articles a{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.18em}.en-articles a:hover{text-decoration-thickness:2px}
.en-articles li:first-child :is(h2,h3){font-size:clamp(1.9rem,4vw,3.1rem);line-height:1.08;max-width:18ch}
@media(min-width:760px){.en-articles{grid-template-columns:repeat(3,minmax(0,1fr))}.en-articles li:first-child{grid-column:1/-1;display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);column-gap:3rem;align-items:end}.en-articles li:first-child .en-date{grid-column:1/-1}}
.en-log{max-width:54rem}
.en-log li{display:grid;gap:.2rem 2.5rem;padding:0 0 2rem}.en-log :is(h2,h3){margin-bottom:.4rem}
@media(min-width:680px){.en-log.dated li{grid-template-columns:8rem minmax(0,1fr)}.en-log.dated li>div{border-left:1px solid var(--border);padding:0 0 .75rem 2.5rem;position:relative}.en-log.dated li{padding-bottom:0}.en-log.dated li:not(:last-child)>div{padding-bottom:2.75rem}.en-log.dated li>div::before{content:"";position:absolute;left:-.35rem;top:.55rem;width:.65rem;height:.65rem;border-radius:50%;background:var(--accent);box-shadow:0 0 0 .3rem var(--bg)}.en-log .en-date{padding-top:.15rem;color:var(--text)}}
.en-roles{border-top:1px solid var(--text)}
.en-roles li{display:grid;gap:.6rem 2.5rem;padding:1.5rem 0;border-bottom:1px solid var(--border)}.en-roles li>div>p{margin-top:.35rem}
.en-terms{color:var(--text)!important}
.en-apply{justify-self:start;font-weight:600;text-underline-offset:.25em;padding-block:.35rem}
@media(min-width:860px){.en-roles li{grid-template-columns:minmax(0,1.7fr) minmax(0,1fr) auto;align-items:baseline}}
.en-cases{display:grid;gap:clamp(2rem,4vw,3.5rem) clamp(1rem,3vw,2.5rem)}
.en-strip{display:grid;gap:clamp(.6rem,1.5vw,1.25rem);margin-bottom:clamp(1.75rem,4vw,3rem)}.en-strip+.rows{margin-top:0}
@media(max-width:699px){.en-strip>:nth-child(n+2){display:none}}@media(min-width:700px){.en-strip{grid-template-columns:repeat(3,minmax(0,1fr))}}
.en-crop{position:relative;aspect-ratio:4/3;overflow:hidden;border-radius:var(--r-card);background:var(--surface)}
.en-crop img{position:absolute;max-width:none;display:block}
.en-cases :is(h2,h3){margin-top:1rem}.en-cases p{margin-top:.35rem}
@media(min-width:760px){.en-cases{grid-template-columns:repeat(2,minmax(0,1fr))}.en-cases li:nth-child(even):not(:last-child){margin-top:clamp(2rem,5vw,4.5rem)}.en-cases li:nth-child(4){margin-top:clamp(2rem,5vw,4.5rem)}}`;
