import { esc } from "./escape";
import { voiceOfSeed } from "./pack-labels";
import { DEMO_CSS, demoScreen } from "./screens";
import { objectPosition, photoFrame } from "./photo-frames";
import type { ImageSlot, LabelId, PageDoc, PageImage } from "./types";

/**
 * Shared building blocks for the template renderer: escaping, a stable hash,
 * photographs and the one drawn picture a page may carry, a product screen.
 * Everything is plain HTML and CSS: no script, so it runs inside a sandboxed
 * preview.
 *
 * A page shows only what belongs to its subject. There are no generated art
 * tiles, charts, status chips or stand-in thumbnails here: a page without a
 * photograph leads with its type.
 */

export { esc };

/** A small stable hash, so each brand gets its own arrangement of the same parts. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** "a, b and c": a list as a sentence would say it. */
export function sentenceList(items: string[]): string {
  if (items.length < 2) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/* ---------------------------------------------------------------- labels */

/**
 * Plain headings for a page that has not named its own sections. A template
 * carries headings in its subject's words ("On the menu"); these are what is
 * left when a document has none, and they claim nothing.
 */
export const LABELS: Record<LabelId, string> = {
  features: "What you get",
  steps: "How it works",
  faq: "Questions",
  pricing: "Pricing",
  items: "What we offer",
  work: "Work",
  articles: "Articles",
  updates: "Updates",
  roles: "Open roles",
  values: "How we work",
};

/** A section's heading: the document's own, else its template pack's, else the plain default. */
export function labelOf(doc: PageDoc, id: LabelId): string {
  const own = doc.content.labels?.[id]?.trim();
  if (own) return own;
  const voice = voiceOfSeed(doc.brand.seed);
  // A values section lists the page's features, so it takes the pack's heading for them.
  return (voice ? voice.labels[id === "values" ? "features" : id] : undefined) ?? LABELS[id];
}

const SMALL_WORDS = new Set("a an and are at by for from how i in is it my of on our the this to us we what who with you your".split(" "));

const keyWords = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((word) => word && !SMALL_WORDS.has(word))
    .map((word) => word.replace(/ies$/, "y").replace(/s$/, ""));

/**
 * True when a section heading only says the page's headline again: "Clinic
 * news" under "News from the clinic". A heading like that tells the reader
 * nothing, so the renderer leaves it out.
 */
export function echoes(heading: string, headline: string): boolean {
  const a = keyWords(heading);
  const b = keyWords(headline);
  if (!a.length || !b.length) return heading.trim().toLowerCase() === headline.trim().toLowerCase();
  return a.every((word) => b.includes(word)) && (a.length > 1 || a[0] === b[0]);
}

/* ---------------------------------------------------------------- photos */

const SAFE_SRC = /^(https:\/\/[^\s"'<>]+|http:\/\/localhost(:\d+)?\/[^\s"'<>]*|\/(?!\/)[^\s"'<>]*)$/;

const usable = (image: PageImage | undefined): image is PageImage => Boolean(image?.src && SAFE_SRC.test(image.src));

/** The picture for a slot, falling back to the other slot, when it has a usable address. */
export function imageFor(doc: PageDoc, slot: ImageSlot): PageImage | undefined {
  const order: ImageSlot[] = slot === "hero" ? ["hero", "detail"] : ["detail", "hero"];
  return order.map((id) => doc.images?.[id]).find(usable);
}

/** True when the page has two different photographs, so a second picture is not the first one again. */
export function hasSecondPhoto(doc: PageDoc): boolean {
  const hero = doc.images?.hero;
  const detail = doc.images?.detail;
  return usable(hero) && usable(detail) && hero.src !== detail.src;
}

/**
 * A photograph for a slot, or `fallback` when the page has none yet. Only
 * https and root-relative addresses are ever written.
 */
export function photo(doc: PageDoc, slot: ImageSlot, fallback: string, options: { eager?: boolean } = {}): string {
  const image = imageFor(doc, slot);
  if (!image) return fallback;
  // Our own photographs have known sizes: stating them reserves the space so the page does not shift as they load.
  const size = /\/photos\/[a-z-]+(-detail)?\.webp$/.test(image.src!) ? (/-detail\.webp$/.test(image.src!) ? ' width="880" height="1100"' : ' width="1536" height="864"') : "";
  return `<img class="ph" src="${esc(image.src!)}"${size} alt="${esc(image.alt)}" ${options.eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" style="object-position:${objectPosition(photoFrame(image.src))}">`;
}

export const PHOTO_CSS = `.ph{display:block;width:100%;height:100%;object-fit:cover}`;

/** Resolve root-relative picture addresses against a site, so an exported page works anywhere. */
export function withAssetBase(doc: PageDoc, base: string): PageDoc {
  if (!doc.images) return doc;
  const root = base.replace(/\/$/, "");
  const images: PageDoc["images"] = {};
  for (const [slot, image] of Object.entries(doc.images) as [ImageSlot, PageImage | undefined][]) {
    if (image) images[slot] = image.src?.startsWith("/") ? { ...image, src: `${root}${image.src}` } : image;
  }
  return { ...doc, images };
}

/* -------------------------------------------------------- product screen */

/**
 * Words only software uses about itself. A page that never says one of them is
 * a shop, a clinic or a studio, and a drawn app window on it would be a prop.
 */
const SOFTWARE_WORDS =
  /\b(apps?|software|dashboards?|plug-?ins?|repositor(?:y|ies)|pull requests?|sign[- ]?on|integrations?|autocapture|warehouse sync|bank links?|bank feeds?|snippet|read-only access|offline downloads|export anywhere|uploads?|workspaces?|works offline|syncs?|bank connections?|your bank|cloud and saas|saas|scan(?:s|ned)?|job boards|carriers?, one view|scorecards)\b/gi;

/**
 * Whether the page is about software, so it may draw a product screen. The
 * document can say so itself (`content.screen`) and a template's pack knows; any
 * other document is read from its own words, and needs two different software
 * words to count.
 */
export function isSoftware(doc: PageDoc): boolean {
  const c = doc.content;
  if (typeof c.screen === "boolean") return c.screen;
  const voice = voiceOfSeed(doc.brand.seed);
  if (voice) return voice.software;
  const text = [c.eyebrow, c.headline, c.subhead, ...c.features.flatMap((x) => [x.title, x.body]), ...c.steps.flatMap((x) => [x.title, x.body])].join(" \n ");
  const found = new Set((text.match(SOFTWARE_WORDS) ?? []).map((word) => word.toLowerCase().replace(/s$/, "")));
  return found.size >= 2;
}

/**
 * The product's first screen. A software template shows its own product at work
 * (`screens`). Any other page gets a plain sketch built only from what it
 * already says: the page's own steps as the checklist a new account opens on,
 * and its feature names down the side. No numbers, charts or statuses, because
 * the page has none to show. Empty when the page has nothing to put in it.
 */
export function screen(doc: PageDoc): string {
  const demo = demoScreen(doc.brand.seed, doc.brand.name);
  if (demo) return demo;
  const c = doc.content;
  const steps = c.steps.filter((x) => x.title.trim()).slice(0, 4);
  const features = c.features.filter((x) => x.title.trim());
  const rows = steps.length ? steps : features.slice(0, 3);
  if (!rows.length) return "";
  const heading = labelOf(doc, steps.length ? "steps" : "features");
  const side = (steps.length ? features : features.slice(3)).slice(0, 4);
  const label = `A sketch of the ${doc.brand.name} screen: ${sentenceList(rows.map((x) => x.title.toLowerCase()))}`;
  // Only a real sequence is numbered.
  const list = steps.length ? "ol" : "ul";
  return `<div class="screen" role="img" aria-label="${esc(label)}"><div class="screen-in" aria-hidden="true"><div class="screen-bar"><i></i><i></i><i></i><b>${esc(doc.brand.name)}</b></div><div class="screen-body"><ul class="screen-nav"><li class="on">${esc(
    heading,
  )}</li>${side.map((x) => `<li>${esc(x.title)}</li>`).join("")}</ul><div class="screen-main"><p class="screen-h">${esc(heading)}</p><${list} class="screen-steps${rows.length === 3 ? " n3" : ""}">${rows
    .map((x) => `<li><b>${esc(x.title)}</b><span>${esc(x.body)}</span></li>`)
    .join("")}</${list}></div></div></div></div>`;
}

export const SCREEN_CSS = `.screen{border:1px solid var(--border);border-radius:var(--r-card);background:var(--bg);color:var(--text);overflow:hidden;font-family:var(--font-body);font-size:.82rem;line-height:1.4;text-align:left}
.screen-bar{display:flex;align-items:center;gap:.35rem;padding:.6rem .8rem;border-bottom:1px solid var(--border);background:var(--surface)}
.screen-bar i{width:.55rem;height:.55rem;border-radius:50%;background:var(--border)}
.screen-bar b{margin-left:.5rem;font-weight:600;font-size:.8rem}
.screen-body{display:grid;grid-template-columns:minmax(0,10.5rem) minmax(0,1fr)}
.screen-nav{list-style:none;margin:0;padding:.7rem .5rem;border-right:1px solid var(--border);display:grid;gap:.15rem;align-content:start}
.screen-nav li{padding:.4rem .55rem;border-radius:min(var(--r-control),6px);color:var(--muted);line-height:1.3}
.screen-nav .on{background:var(--surface);color:var(--text);font-weight:600}
.screen-main{padding:1rem 1.1rem 1.2rem;min-width:0}
.screen-h{font-weight:600;font-size:.95rem;margin:0 0 .7rem}
.screen-steps{list-style:none;margin:0;padding:0;display:grid;gap:.5rem;counter-reset:screen}
.screen-steps li{display:grid;gap:.1rem;padding:.6rem .7rem;border:1px solid var(--border);border-radius:min(var(--r-control),8px)}
ol.screen-steps li{counter-increment:screen;grid-template-columns:1.5rem minmax(0,1fr);column-gap:.6rem}
ol.screen-steps li::before{content:counter(screen);grid-row:1/span 2;display:grid;place-items:center;width:1.5rem;height:1.5rem;border-radius:50%;border:1px solid var(--border);font-size:.72rem;font-weight:600;color:var(--muted)}
.screen-steps b{font-weight:600}.screen-steps span{color:var(--muted)}ol.screen-steps span{grid-column:2}
@media(max-width:560px){.screen-body{grid-template-columns:minmax(0,1fr)}.screen-nav{display:none}}
${DEMO_CSS}`;

/* --------------------------------------------------------------- pictures */

export type Picture = { kind: "photo" | "screen"; html: string };

/**
 * The page's pictures: what the hero shows and what a later picture band shows.
 * A direction says which it would rather open with. Software may open with its
 * product screen and keep the photograph for later, or the other way round;
 * everything else opens with its photograph, and gets a second picture only
 * when it has a second photograph. Nothing is ever shown twice.
 */
export function pictures(doc: PageDoc, lead: "photo" | "screen"): { hero: Picture | null; band: Picture | null } {
  const hasPhoto = Boolean(imageFor(doc, "hero"));
  const shot = (slot: ImageSlot, eager: boolean): Picture => ({ kind: "photo", html: photo(doc, slot, "", { eager }) });
  const sketch = isSoftware(doc) ? screen(doc) : "";
  const drawn: Picture | null = sketch ? { kind: "screen", html: sketch } : null;
  if (drawn && (lead === "screen" || !hasPhoto)) return { hero: drawn, band: hasPhoto ? shot("detail", false) : null };
  if (!hasPhoto) return { hero: null, band: null };
  return { hero: shot("hero", true), band: drawn ?? (hasSecondPhoto(doc) ? shot("detail", false) : null) };
}
