import { esc } from "./escape";
import { voiceOfSeed, type OfferForm } from "./pack-labels";
import type { Feature, PageDoc } from "./types";

/**
 * The page's own list, set out the way that business would set it out: a
 * restaurant's as a menu with prices, a gym's as this week's timetable, a
 * roaster's as bags on a shelf, a course's as its weeks in order.
 *
 * An item is still a title and a body, so it can be edited anywhere a page can
 * be edited. The forms read two things out of the body: a closing price
 * ("Romesco, toasted hazelnuts. $14") and, in a sequence, an opening marker
 * ("Week 3. Answer a question that needs three tables.").
 */

interface Parts {
  title: string;
  marker: string;
  text: string;
  price: string;
}

const PRICE = /(?:^|[.,]\s+)((?:from\s+)?[$£€]\s?\d[\d,.]*(?:\s(?:each|per [a-z]+|an? [a-z]+)|\s?\/\s?[a-z]+)?)\.?$/i;

function read(item: Feature, marked: boolean): Parts {
  let text = item.body.trim();
  const found = text.match(PRICE);
  if (found) text = text.slice(0, found.index).trim();
  let marker = "";
  if (marked) {
    const at = text.indexOf(". ");
    if (at > 0 && at <= 28) [marker, text] = [text.slice(0, at), text.slice(at + 2)];
  }
  // Taking the price off the end leaves the last of several sentences without its full stop.
  if (found && text.includes(". ")) text += ".";
  return { title: item.title.trim(), marker, text, price: found?.[1].trim() ?? "" };
}

/**
 * The form for a page's list: its pack's, or a menu when the items mostly end
 * in a price, or null for a list that is only names and belongs in a strip.
 */
export function offerForm(doc: PageDoc): OfferForm | null {
  const voice = voiceOfSeed(doc.brand.seed);
  if (voice) return voice.offer ?? null;
  const items = doc.content.items.filter((item) => item.title.trim());
  const priced = items.filter((item) => PRICE.test(item.body.trim())).length;
  return priced >= 3 && priced * 2 > items.length ? "list" : null;
}

const line = (tag: string, cls: string, value: string) => (value ? `<${tag} class="${cls}">${esc(value)}</${tag}>` : "");

/** The list itself, without a heading. `level` is the heading each item gets. */
export function offerList(form: OfferForm, items: Feature[], level: "h2" | "h3"): string {
  const shown = items.filter((item) => item.title.trim());
  if (form === "timetable") {
    const days = new Map<string, { time: string; text: string }[]>();
    for (const item of shown) {
      const [day, ...rest] = item.title.trim().split(/\s+/);
      days.set(day, [...(days.get(day) ?? []), { time: rest.join(" "), text: item.body.trim() }]);
    }
    return `<div class="of-week">${[...days]
      .map(
        ([day, rows]) =>
          `<div><${level}>${esc(day)}</${level}><ul>${rows
            .map(({ time, text }) => {
              const at = text.indexOf(". ");
              const [name, more] = at > 0 ? [text.slice(0, at), text.slice(at + 2)] : [text, ""];
              return `<li>${line("span", "of-time", time)}<b>${esc(name)}</b>${line("span", "of-text", more)}</li>`;
            })
            .join("")}</ul></div>`,
      )
      .join("")}</div>`;
  }
  const parts = shown.map((item) => read(item, form === "sequence"));
  const tag = form === "sequence" ? "ol" : "ul";
  const marked = parts.some((item) => item.marker);
  const priced = parts.some((item) => item.price);
  // "£45 per person" needs a wider column than "£45".
  const wide = parts.some((item) => item.price.length > 7);
  return `<${tag} class="of-${form}${marked ? " marked" : ""}${priced ? " priced" : ""}${wide ? " wide" : ""}">${parts
    .map((item) => `<li>${line("p", "of-mark", item.marker)}<${level}>${esc(item.title)}</${level}>${line("p", "of-text", item.text)}${line("p", "of-price", item.price)}</li>`)
    .join("")}</${tag}>`;
}

export const OFFER_CSS = `[class^=of-]{list-style:none;margin:0;padding:0}
.offer :is(h2,h3){text-transform:none}.offer>.wrap>h2{text-transform:inherit}
[class^=of-] :is(h2,h3){font-size:1.15rem;line-height:1.3;letter-spacing:0;font-weight:600;max-width:none}
.of-text{color:var(--muted);max-width:var(--measure)}
.of-price{font-variant-numeric:lining-nums tabular-nums;font-weight:600;white-space:nowrap}
.of-mark{color:var(--muted)}
.of-menu{display:grid;gap:1.9rem clamp(2.5rem,7vw,7rem)}
.of-menu li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.15rem 1.5rem;align-items:baseline}
.of-menu :is(h2,h3){font-family:var(--font-heading);font-weight:var(--w-h);font-size:clamp(1.35rem,2.2vw,1.65rem);line-height:1.2}
.of-menu .of-text{grid-row:2}.of-menu .of-price{font-size:1.1rem}
@media(min-width:760px){.of-menu{grid-template-columns:repeat(2,minmax(0,1fr))}}
.of-week{display:grid;gap:2rem 1.5rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,9.5rem),1fr))}
.of-week>div{min-width:0}
.of-week :is(h2,h3){padding-bottom:.7rem;border-bottom:2px solid var(--text)}
.of-week ul{list-style:none;margin:0;padding:0}.of-week li{display:grid;gap:.05rem;padding:.9rem 0;border-bottom:1px solid var(--border)}
.of-week b{font-weight:600}.of-time{font-family:var(--font-heading);font-size:1.6rem;line-height:1.15;font-variant-numeric:tabular-nums}
@media(max-width:560px){.of-week{grid-template-columns:minmax(0,1fr)}.of-week li{grid-template-columns:5.5rem minmax(0,1fr);align-items:baseline}.of-week .of-text{grid-column:2}}
.of-shelf{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,12.5rem),1fr))}
.of-shelf li{display:flex;flex-direction:column;min-height:19rem;padding:1.4rem 1.25rem 1.25rem;background:var(--surface);border-top:.9rem solid var(--accent)}
.of-shelf li:nth-child(3n+2){border-top-color:var(--text)}.of-shelf li:nth-child(3n){border-top-color:var(--secondary)}
.of-shelf :is(h2,h3){font-family:var(--font-heading);font-weight:var(--w-h);font-size:1.55rem;line-height:1.12;letter-spacing:-.01em}
.of-shelf .of-text{margin-top:.8rem}.of-shelf .of-price{margin-top:auto;padding-top:1.25rem;font-size:1.15rem}
@media(max-width:560px){.of-shelf li{min-height:0}}
.of-list,.of-sequence{border-top:1px solid var(--text)}
:is(.of-list,.of-sequence) li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.2rem 2rem;padding:1.2rem 0;border-bottom:1px solid var(--border);align-items:baseline}
:is(.of-list,.of-sequence) .of-text{grid-column:1}:is(.of-list,.of-sequence) .of-price{grid-column:2;grid-row:1}
.of-sequence>li>*{grid-column:1/-1!important}
.of-sequence.priced>li>.of-mark{grid-area:1/1!important}.of-sequence.priced>li>.of-price{grid-area:1/2!important}
@media(min-width:820px){.of-list li{grid-template-columns:minmax(0,1fr) minmax(0,1.7fr) 5rem}.of-list:not(.priced) li{grid-template-columns:minmax(0,1fr) minmax(0,1.7fr)}.of-list.wide li{grid-template-columns:minmax(0,1fr) minmax(0,1.5fr) 10rem}.of-list .of-text{grid-column:2}.of-list .of-price{grid-column:3;text-align:right}
.of-sequence.marked li{grid-template-columns:9rem minmax(0,1fr) minmax(0,1.35fr)}.of-sequence.marked.priced li{grid-template-columns:9rem minmax(0,1fr) minmax(0,1.35fr) 5rem}.of-sequence.marked>li>.of-mark{grid-area:1/1!important}.of-sequence.marked>li>:is(h2,h3){grid-area:1/2!important}.of-sequence.marked>li>.of-text{grid-area:1/3!important}.of-sequence.marked>li>.of-price{grid-area:1/4!important;text-align:right}
.of-sequence:not(.marked) li{grid-template-columns:minmax(0,1fr) minmax(0,1.7fr)}.of-sequence:not(.marked)>li>:is(h2,h3){grid-column:1!important}.of-sequence:not(.marked)>li>.of-text{grid-column:2!important}}
.of-index{display:grid}
.of-index li{display:grid;gap:.2rem 2.5rem;padding:.7rem 0;align-items:baseline}
.of-index :is(h2,h3){font-family:var(--font-heading);font-weight:var(--w-h);font-size:clamp(2rem,5vw,3.7rem);line-height:1.05;letter-spacing:var(--track)}
@media(min-width:820px){.of-index li{grid-template-columns:minmax(0,1.5fr) minmax(0,1fr)}}`;
