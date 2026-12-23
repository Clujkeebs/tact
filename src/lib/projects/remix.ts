import * as cheerio from "cheerio";
import { z } from "zod";
import { safeFetchHtml } from "../fetch-safe";
import { KIND_SECTIONS, styleFor } from "../templates/catalog";
import { offerForm } from "../templates/offers";
import { standInImages } from "../templates/photos";
import type { Feature, PageContent, PageDoc, PageKind, SectionId } from "../templates/types";
import { closingLine, MAX_OFFERS, readBrief } from "./brief-copy";
import { PageDocSchema } from "./patch";
import { fetchReference, reorderSections, type ReferenceTraits } from "./reference";

/**
 * Remix has two sources that never mix. The words come from you: your own page
 * (`url` or `html`) or a short brief of your business (`business`). The look
 * can come from somewhere else: `reference_url` names a site whose design to
 * borrow, and only its design traits are read.
 *
 * Remix a site: read an existing page's structure and words, and rebuild it as
 * an editable Tact page in a new style.
 *
 * It keeps the page's own copy (remix pages you own or have permission to
 * use), never its markup, scripts or images, and never invents content: a
 * section with nothing to fill it is dropped instead of padded. The source is
 * fetched with the same SSRF-safe fetcher as audit_page.
 */

const line = (max: number) => z.string().trim().min(1).max(max);
const pair = z.object({ title: line(120), body: line(400) });

export const BusinessBrief = z.object({
  name: line(40).describe("Business or product name"),
  description: line(300).describe("One or two sentences: what it is and who it is for"),
  headline: line(140).optional().describe("The main headline; defaults to the description's first sentence"),
  cta: line(40).optional().describe("The main action, e.g. 'Book a table'"),
  reassurance: line(140).optional().describe("A true risk reducer, e.g. 'Free cancellation up to 24 hours before'"),
  features: z
    .array(z.object({ title: line(120), body: z.string().trim().max(400).default("") }))
    .max(MAX_OFFERS)
    .optional()
    .describe("What you offer, in your words. End a body with its price, e.g. 'Baked daily. £4.50'"),
  steps: z.array(pair).max(4).optional().describe("How it works, in order"),
  faqs: z.array(z.object({ q: line(160), a: line(500) })).max(8).optional(),
  kind: z.enum(["saas_landing", "ai_landing", "waitlist", "about", "ecommerce_pdp"]).optional(),
});
export type BusinessBrief = z.infer<typeof BusinessBrief>;

export const RemixInput = z
  .object({
    url: z.string().url().max(2048).optional().describe("Your own public page to remix: its words are kept"),
    html: z.string().min(50).max(1_000_000).optional().describe("Or your page's HTML"),
    business: BusinessBrief.optional().describe("Or describe the business when there is no page yet. Only what you write here is used: nothing is invented"),
    reference_url: z
      .string()
      .url()
      .max(2048)
      .optional()
      .describe("A site whose look to borrow, e.g. https://www.apple.com. Only design traits are read (light or dark, colour family, type, corners, hero style, section order); its words, images and logo are never copied"),
    mood: z.string().trim().min(2).max(160).optional().describe("The new look, e.g. 'warm, editorial, premium'. Defaults to the reference site's mood, or 'modern, clear, confident'"),
    scheme: z.enum(["light", "dark"]).optional().describe("Defaults to the reference site's scheme, or light"),
    keep_brand_color: z.boolean().default(true).describe("Derive the palette from your own site's brand colour when it declares one"),
  })
  .refine((value) => [value.url, value.html, value.business].filter(Boolean).length === 1, { message: "Provide exactly one of url, html or business." });
export type RemixInput = z.input<typeof RemixInput>;

const CTA = /\b(get started|start|sign up|try|book|buy|add to cart|subscribe|join|request|download|talk to|contact|get|shop|create|see pricing|apply|donate|order|reserve)\b/i;
const RISK = /\b(no card|no credit card|free trial|free for|cancel any ?time|money.?back|refund|no contract|free shipping)\b/i;

/** "1. Pick your app", "Step 2: Sign in". */
const NUMBERED = /^(?:step\s+)?\d{1,2}(?:[.):]\s*|\s+(?=[A-Z]))/i;
/** Arrows, hearts and bullets drawn in front of a heading. */
const MARKS = /^\s*[^\p{L}\p{N}\s"“'‘(¿¡$£€#@&+]+\s*/u;
/** "More >>>" and "Read more" under a heading are links, not what the heading is about. */
const saysSomething = (body: string) => (body.split(" ").length >= 4 || /\s.*[.!?]$/.test(body)) && !/^(?:read|see|view|learn|show|find out)?\s*(?:more|all)(?: \w+)?\W*$/i.test(body);

const clean = (value: string | undefined, max: number): string =>
  (value ?? "").replace(/\s+/g, " ").trim().slice(0, max).replace(/\s+\S*$/, (tail) => ((value ?? "").length > max ? "" : tail)).trim();

function textOf($: cheerio.CheerioAPI, el: cheerio.Cheerio<never> | ReturnType<cheerio.CheerioAPI>): string {
  return clean($(el as never).text(), 400);
}

/**
 * The paragraph that belongs to a heading: the next one beside it, or the one in the smallest box that holds this heading
 * and no other. A box with several headings says nothing about which paragraph is whose.
 */
function firstParagraphAfter($: cheerio.CheerioAPI, el: ReturnType<cheerio.CheerioAPI>): string {
  const scoped = el.nextUntil("h1, h2, h3, h4").filter("p").first();
  if (scoped.length) return textOf($, scoped);
  const inside = el.nextUntil("h1, h2, h3, h4").not(":has(h1, h2, h3, h4)").find("p").first();
  if (inside.length) return textOf($, inside);
  for (let box = el.parent(), up = 0; up < 4 && box.length && !box.is("body, html"); box = box.parent(), up += 1) {
    if (box.find("h1, h2, h3, h4").length > 1) return "";
    const own = box.find("p").first();
    if (own.length) return textOf($, own);
  }
  return "";
}

function hexFromMeta($: cheerio.CheerioAPI): string | undefined {
  const theme = $('meta[name="theme-color"]').attr("content")?.trim();
  if (theme && /^#?[0-9a-f]{6}$/i.test(theme)) return theme.startsWith("#") ? theme : `#${theme}`;
  if (theme && /^#?[0-9a-f]{3}$/i.test(theme)) {
    const short = theme.replace("#", "");
    return `#${short.split("").map((c) => c + c).join("")}`;
  }
  return undefined;
}

function guessKind(text: string, $: cheerio.CheerioAPI, prices: number): PageKind {
  const lower = text.toLowerCase();
  if (/\b(add to cart|add to bag|buy now)\b/.test(lower)) return "ecommerce_pdp";
  if (prices >= 3 && /\b(per month|\/mo|\/month|pricing|plans)\b/.test(lower)) return "pricing";
  if (/\b(waitlist|wait list|coming soon|early access|notify me)\b/.test(lower) && $("form").length > 0) return "waitlist";
  if ($("article").length >= 3) return "blog";
  // Most sites link to their careers page. Only a page headed that way is one.
  if (/\b(open roles|open positions|we're hiring|careers|jobs at)\b/i.test(`${$("title").first().text()} ${$("h1").first().text()}`)) return "careers";
  if (/\b(ai|assistant|model|gpt|agent)\b/.test(lower)) return "ai_landing";
  return "saas_landing";
}

export interface RemixResult {
  doc: PageDoc;
  source: { url: string | null; title: string };
  kept: string[];
  dropped: SectionId[];
  /** What was borrowed from the reference site's design, when one was given. */
  reference?: { url: string; borrowed: string[] };
}

type Parsed = z.infer<typeof RemixInput>;

/** Design tokens for the page: the reference's look when there is one, else the brief's mood. */
function lookFor(input: Parsed, brand: string, ownColor: string | undefined, reference?: ReferenceTraits): PageDoc["style"] {
  const scheme = input.scheme ?? reference?.scheme ?? "light";
  const style = styleFor({
    mood: input.mood ?? reference?.mood ?? "modern, clear, confident",
    industry: "general",
    scheme,
    radius: reference?.radius ?? "soft",
    seed: brand,
    // Your own brand colour wins; a reference lends only its colour family.
    baseColor: ownColor ?? reference?.accent,
  });
  return reference ? { ...style, direction: reference.direction } : style;
}

/** A photograph brief for the page, so an agent with an image tool can make the picture. */
function imageBriefs(brand: string, about: string): NonNullable<PageDoc["images"]> {
  const briefs = ownBriefs(brand, about);
  // Until the real photographs exist, show the nearest library one: the prompt stays the business's own.
  const standIn = standInImages(`${brand} ${about}`);
  if (!standIn) return briefs;
  return {
    hero: { ...briefs.hero!, ...(standIn.hero ? { src: standIn.hero.src, alt: standIn.hero.alt, credit: standIn.hero.credit } : {}) },
    detail: { ...briefs.detail!, ...(standIn.detail ? { src: standIn.detail.src, alt: standIn.detail.alt, credit: standIn.detail.credit } : {}) },
  };
}

function ownBriefs(brand: string, about: string): NonNullable<PageDoc["images"]> {
  const subject = clean(about, 220) || brand;
  return {
    hero: { alt: `${brand}: ${clean(about, 120) || "hero photograph"}`.slice(0, 200), prompt: `Editorial photograph for the website of ${brand}. ${subject} Wide 16:9 landscape with calm space on the left for a headline. Natural light, shallow depth of field, photorealistic. No text, no logos, no watermarks.` },
    detail: { alt: `${brand} close-up`, prompt: `Close-up photograph for ${brand}. ${subject} Vertical 4:5 composition, natural light, shallow depth of field, photorealistic. No text, no logos, no watermarks.` },
  };
}

function finish(result: RemixResult, reference: ReferenceTraits | undefined): RemixResult {
  if (!reference) return result;
  return {
    ...result,
    doc: { ...result.doc, sections: reorderSections(result.doc.sections, reference.order) },
    reference: { url: reference.url, borrowed: reference.borrowed },
  };
}

/** Build a page from a short brief of the business. Only sections the brief can fill are kept. */
export function remixFromBrief(input: Parsed, reference?: ReferenceTraits): RemixResult {
  const brief = input.business!;
  const kind: PageKind = brief.kind ?? "saas_landing";
  const features = brief.features ?? [];
  const steps = brief.steps ?? [];
  const faqs = brief.faqs ?? [];
  const copy = readBrief(brief.name, brief.description);
  const headline = brief.headline ?? clean(copy.headline, 140);
  const cta = brief.cta ?? (copy.action || "Get in touch");
  // Never say the same sentence twice: the subhead is whatever the headline left unsaid.
  const unsaid = copy.headline.startsWith(headline) ? copy.headline.slice(headline.length) : "";
  const content: PageContent = {
    eyebrow: copy.place,
    headline,
    subhead: clean(brief.headline ? [copy.headline, copy.subhead].filter(Boolean).join(" ") : `${unsaid} ${copy.subhead}`, 300),
    cta,
    // A second button needs somewhere to go.
    ctaSecondary: steps.length >= 2 ? "See how it works" : features.length ? "See what we offer" : "",
    reassurance: brief.reassurance ?? "",
    features,
    steps,
    faqs,
    tiers: [],
    product: { name: brief.name, price: "", detail: brief.description },
    items: features,
    closing: closingLine(cta, brief.name),
  };
  // The offers are set out once: as a price list, as blocks when they are described, or as a line of names.
  const asList = offerForm({ brand: { name: brief.name, tagline: "" }, content } as PageDoc) !== null;
  const described = features.some((feature) => feature.body);
  const has: Partial<Record<SectionId, boolean>> = {
    features: described && !asList,
    pills: features.length > 0 && (asList || !described),
    values: features.length >= 2,
    visual: false,
    steps: steps.length >= 2,
    faq: faqs.length >= 1,
    pricing: false,
    compare: false,
    quote: false,
    product: kind === "ecommerce_pdp",
  };
  const wanted = KIND_SECTIONS[kind];
  const sections = wanted.filter((id) => has[id] !== false);
  if (!sections.includes("cta")) sections.splice(Math.max(0, sections.indexOf("footer")), 0, "cta");
  const doc = PageDocSchema.parse({
    version: 1,
    kind,
    brand: { name: brief.name, tagline: clean(copy.headline, 120) },
    style: lookFor(input, brief.name, undefined, reference),
    sections,
    content,
    images: imageBriefs(brief.name, brief.description),
  }) as PageDoc;
  const kept = ["your description", features.length ? `${features.length} ${features.length === 1 ? "offer" : "offers"}` : "", steps.length ? `${steps.length} steps` : "", faqs.length ? `${faqs.length} FAQs` : ""].filter(Boolean);
  return finish({ doc, source: { url: null, title: brief.name }, kept, dropped: wanted.filter((id) => has[id] === false) }, reference);
}

export function remixFromHtml(html: string, input: Parsed, sourceUrl: string | null, reference?: ReferenceTraits): RemixResult {
  const $ = cheerio.load(html);
  $("script, style, noscript, svg, iframe, template").remove();
  // Two blocks with no space between them in the markup are still two lines: "Claude Code" then "add a webhook".
  $("p, div, li, ul, ol, dl, dt, dd, h1, h2, h3, h4, h5, h6, pre, blockquote, section, article, table, tr, td, th, br, figure, figcaption, button, summary")
    .before(" ")
    .after(" ");
  const host = sourceUrl ? new URL(sourceUrl).hostname.replace(/^www\./, "") : "";

  const title = clean($("title").first().text(), 140);
  const siteName = clean($('meta[property="og:site_name"]').attr("content"), 40);
  const brand = siteName || clean(title.split(/\s[|–—-]\s/)[0].replace(/\s+home ?page$/i, ""), 40) || clean(host.split(".")[0], 40) || "Your brand";
  const description = clean($('meta[name="description"]').attr("content") || $('meta[property="og:description"]').attr("content"), 300);

  const h1 = $("h1").first();
  const headline = clean(h1.text(), 140) || title || brand;
  const subhead = clean(h1.length ? firstParagraphAfter($, h1) : $("p").first().text(), 300) || description;

  const ctaTexts = $("a, button")
    // "♥ Donate" and "Get started →" are the words without the mark.
    .map((_, el) => clean($(el).text().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}!?).]+$/gu, ""), 40))
    .get()
    .filter((label) => label.length >= 3 && label.length <= 32 && CTA.test(label) && !/^(?:get|start|try|contact us:?|create|request)$|\btyping\b|\bsearch\b|[⌘›»>]/i.test(label));
  const ctas = [...new Set(ctaTexts)];

  const features: Feature[] = [];
  $("h3").each((_, el) => {
    if (features.length >= 12) return;
    const title3 = clean($(el).text().replace(MARKS, ""), 120);
    const body = clean(firstParagraphAfter($, $(el)), 400);
    if (title3 && !features.some((f) => f.body === body) && saysSomething(body) && !title3.endsWith("?")) features.push({ title: title3, body });
  });
  if (features.length < 3) {
    $("h2").each((_, el) => {
      if (features.length >= 12) return;
      const title2 = clean($(el).text().replace(MARKS, ""), 120);
      const body = clean(firstParagraphAfter($, $(el)), 400);
      if (title2 && !features.some((f) => f.body === body) && saysSomething(body) && !title2.endsWith("?") && !features.some((f) => f.title === title2)) features.push({ title: title2, body });
    });
  }

  const steps: Feature[] = $("ol li")
    .slice(0, 4)
    .map((_, el) => {
      const strong = clean($(el).find("strong, b, h3, h4").first().text(), 120);
      const all = clean($(el).text(), 400);
      const opening = strong || clean(all.split(/[.:](?=\s|$)/)[0], 120);
      // A list item with no short name of its own is a paragraph, not a step.
      return { title: opening.length <= 80 ? opening : "", body: clean(all.replace(opening, "").replace(/^[\s.:]+/, ""), 400) };
    })
    .get()
    .filter((step) => step.title);
  // Headings numbered in order are the page's steps, whatever markup they sit in.
  const numbered = features.filter((feature) => NUMBERED.test(feature.title));
  if (numbered.length >= 2) {
    steps.splice(0, steps.length, ...numbered.slice(0, 4).map((step) => ({ ...step, title: step.title.replace(NUMBERED, "") })));
    features.splice(0, features.length, ...features.filter((feature) => !NUMBERED.test(feature.title)));
  }

  // What is already a step is not also a feature.
  const asSteps = new Set(steps.map((step) => step.title));
  features.splice(0, features.length, ...features.filter((feature) => !asSteps.has(feature.title)).slice(0, 6));

  const faqs: { q: string; a: string }[] = [];
  $("h2, h3, h4, summary, dt, button").each((_, el) => {
    if (faqs.length >= 8) return;
    const q = clean($(el).text(), 160);
    if (!q.endsWith("?") || q.length < 8) return;
    const node = $(el);
    const a = clean(node.is("dt") ? node.next("dd").text() : node.is("summary") ? node.parent().find("p").first().text() : firstParagraphAfter($, node), 500);
    if (a && !faqs.some((f) => f.q === q)) faqs.push({ q, a });
  });

  const bodyText = clean($("body").text(), 20_000);
  const priceMatches = bodyText.match(/[$€£]\s?\d[\d,.]*/g) ?? [];
  const tiers: PageContent["tiers"] = [];
  $("h2, h3, h4").each((_, el) => {
    if (tiers.length >= 3) return;
    const block = $(el).parent();
    const price = clean(block.text().match(/[$€£]\s?\d[\d,.]*/)?.[0], 20);
    const name = clean($(el).text(), 40);
    if (!price || !name || name.length > 30) return;
    const items = block
      .find("li")
      .slice(0, 5)
      .map((_, li) => clean($(li).text(), 80))
      .get()
      .filter(Boolean);
    if (!tiers.some((t) => t.name === name)) tiers.push({ name, price, period: /\/\s?mo|month/i.test(block.text()) ? "/month" : "", blurb: clean(block.find("p").first().text(), 120), features: items, highlight: tiers.length === 1 });
  });

  // The promise as the page prints it, from the smallest element that holds it, so no neighbour comes along.
  const reassurance =
    $("p, small, span, li, em, strong, figcaption")
      .map((_, el) => textOf($, $(el)))
      .get()
      .filter((text) => text.length >= 8 && text.length <= 140 && RISK.test(text))
      .sort((a, b) => a.length - b.length)[0] ?? "";
  const lastH2 = clean($("h2").last().text(), 160);
  const kind = guessKind(bodyText, $, priceMatches.length);

  const content: PageContent = {
    eyebrow: "",
    headline,
    subhead,
    cta: ctas[0] ?? "Get started",
    // A second button needs somewhere to go.
    ctaSecondary: ctas[1] ?? (steps.length >= 2 ? "See how it works" : features.length >= 2 ? "See what we offer" : ""),
    reassurance,
    features,
    steps,
    faqs,
    tiers: kind === "pricing" || tiers.length >= 2 ? tiers : [],
    product: { name: headline.slice(0, 80), price: clean(priceMatches[0], 30), detail: subhead },
    items: features.slice(0, 6),
    // The last heading closes the page only when it asks or says something. "Useful links" does not.
    closing: lastH2 && lastH2 !== headline && (CTA.test(lastH2) || /[.!?]$/.test(lastH2)) && lastH2.split(" ").length >= 3 ? lastH2 : closingLine(ctas[0] ?? "", brand),
  };

  const asList = offerForm({ brand: { name: brand, tagline: "" }, content } as PageDoc) !== null;
  // Keep only sections the source can fill; never pad with invented copy.
  const has: Partial<Record<SectionId, boolean>> = {
    features: features.length >= 2 && !(asList && KIND_SECTIONS[kind].includes("pills")),
    // The blocks below already name these. A strip is worth having only as a price list, which then replaces them.
    pills: features.length >= 3 && asList,
    values: features.length >= 2,
    articles: features.length >= 2,
    timeline: features.length >= 2,
    directory: features.length >= 2,
    cases: features.length >= 2,
    steps: steps.length >= 2,
    next_steps: steps.length >= 2,
    faq: faqs.length >= 1,
    pricing: content.tiers.length >= 2,
    compare: content.tiers.length >= 2,
    quote: false,
    product: kind === "ecommerce_pdp",
  };
  const wanted = KIND_SECTIONS[kind];
  const sections = wanted.filter((id) => has[id] !== false);
  const dropped = wanted.filter((id) => has[id] === false);
  if (!sections.includes("cta")) sections.splice(Math.max(0, sections.indexOf("footer")), 0, "cta");

  const baseColor = input.keep_brand_color ? hexFromMeta($) : undefined;
  const doc = PageDocSchema.parse({
    version: 1,
    kind,
    // Never repeat the brand as its own tagline; an empty tagline renders as
    // just the wordmark, which is honest when the page has no description.
    brand: { name: brand, tagline: clean(description || subhead, 120) },
    style: lookFor(input, brand, baseColor, reference),
    sections,
    content,
    images: imageBriefs(brand, description || subhead),
  }) as PageDoc;

  const kept = [
    `headline${subhead ? " and subhead" : ""}`,
    ctas.length ? `${Math.min(ctas.length, 2)} call${ctas.length > 1 ? "s" : ""} to action` : "",
    features.length ? `${features.length} feature blocks` : "",
    steps.length ? `${steps.length} steps` : "",
    faqs.length ? `${faqs.length} FAQs` : "",
    content.tiers.length ? `${content.tiers.length} pricing tiers` : "",
    baseColor ? `brand colour ${baseColor}` : "",
  ].filter(Boolean);
  return finish({ doc, source: { url: sourceUrl, title }, kept, dropped }, reference);
}

export async function remixSite(raw: RemixInput): Promise<RemixResult> {
  const input = RemixInput.parse(raw);
  const reference = input.reference_url ? await fetchReference(input.reference_url) : undefined;
  if (input.business) return remixFromBrief(input, reference);
  if (input.html) return remixFromHtml(input.html, input, null, reference);
  const fetched = await safeFetchHtml(input.url!, { maxBytes: 1_500_000 });
  return remixFromHtml(fetched.html, input, fetched.finalUrl, reference);
}
