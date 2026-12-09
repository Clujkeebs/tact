import * as cheerio from "cheerio";
import { z } from "zod";
import { safeFetchHtml } from "../fetch-safe";
import { KIND_SECTIONS, styleFor } from "../templates/catalog";
import type { Feature, PageContent, PageDoc, PageKind, SectionId } from "../templates/types";
import { PageDocSchema } from "./patch";

/**
 * Remix a site: read an existing page's structure and words, and rebuild it as
 * an editable Tact page in a new style.
 *
 * It keeps the page's own copy (remix pages you own or have permission to
 * use), never its markup, scripts or images, and never invents content: a
 * section with nothing to fill it is dropped instead of padded. The source is
 * fetched with the same SSRF-safe fetcher as audit_page.
 */

export const RemixInput = z
  .object({
    url: z.string().url().max(2048).optional().describe("Public page to remix"),
    html: z.string().min(50).max(1_000_000).optional().describe("Or the page's HTML"),
    mood: z.string().trim().min(2).max(160).default("modern, clear, confident").describe("The new look, e.g. 'warm, editorial, premium'"),
    scheme: z.enum(["light", "dark"]).default("light"),
    keep_brand_color: z.boolean().default(true).describe("Derive the palette from the site's own brand colour when it declares one"),
  })
  .refine((value) => Boolean(value.url) !== Boolean(value.html), { message: "Provide exactly one of url or html." });
export type RemixInput = z.input<typeof RemixInput>;

const CTA = /\b(get started|start|sign up|try|book|buy|add to cart|subscribe|join|request|download|talk to|contact|get|shop|create|see pricing|apply|donate|order|reserve)\b/i;
const RISK = /\b(no card|no credit card|free trial|free for|cancel any ?time|money.?back|refund|no contract|free shipping)\b/i;

const clean = (value: string | undefined, max: number): string =>
  (value ?? "").replace(/\s+/g, " ").trim().slice(0, max).replace(/\s+\S*$/, (tail) => ((value ?? "").length > max ? "" : tail)).trim();

function textOf($: cheerio.CheerioAPI, el: cheerio.Cheerio<never> | ReturnType<cheerio.CheerioAPI>): string {
  return clean($(el as never).text(), 400);
}

function firstParagraphAfter($: cheerio.CheerioAPI, el: ReturnType<cheerio.CheerioAPI>): string {
  const scoped = el.nextAll("p").first();
  if (scoped.length) return textOf($, scoped);
  const parentP = el.parent().find("p").first();
  return parentP.length ? textOf($, parentP) : "";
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
  if (/\b(open roles|open positions|we're hiring|careers)\b/.test(lower)) return "careers";
  if (/\b(ai|assistant|model|gpt|agent)\b/.test(lower)) return "ai_landing";
  return "saas_landing";
}

export interface RemixResult {
  doc: PageDoc;
  source: { url: string | null; title: string };
  kept: string[];
  dropped: SectionId[];
}

export function remixFromHtml(html: string, input: z.infer<typeof RemixInput>, sourceUrl: string | null): RemixResult {
  const $ = cheerio.load(html);
  $("script, style, noscript, svg, iframe, template").remove();
  const host = sourceUrl ? new URL(sourceUrl).hostname.replace(/^www\./, "") : "";

  const title = clean($("title").first().text(), 140);
  const siteName = clean($('meta[property="og:site_name"]').attr("content"), 40);
  const brand = siteName || clean(title.split(/\s[|–—-]\s/)[0], 40) || clean(host.split(".")[0], 40) || "Your brand";
  const description = clean($('meta[name="description"]').attr("content") || $('meta[property="og:description"]').attr("content"), 300);

  const h1 = $("h1").first();
  const headline = clean(h1.text(), 140) || title || brand;
  const subhead = clean(h1.length ? firstParagraphAfter($, h1) : "", 300) || description;

  const ctaTexts = $("a, button")
    .map((_, el) => clean($(el).text(), 40))
    .get()
    .filter((label) => label.length >= 3 && label.length <= 32 && CTA.test(label));
  const ctas = [...new Set(ctaTexts)];

  const features: Feature[] = [];
  $("h3").each((_, el) => {
    if (features.length >= 6) return;
    const title3 = clean($(el).text(), 120);
    const body = clean(firstParagraphAfter($, $(el)), 400);
    if (title3 && body && !title3.endsWith("?")) features.push({ title: title3, body });
  });
  if (features.length < 3) {
    $("h2").each((_, el) => {
      if (features.length >= 6) return;
      const title2 = clean($(el).text(), 120);
      const body = clean(firstParagraphAfter($, $(el)), 400);
      if (title2 && body && !title2.endsWith("?") && !features.some((f) => f.title === title2)) features.push({ title: title2, body });
    });
  }

  const steps: Feature[] = $("ol li")
    .slice(0, 4)
    .map((_, el) => {
      const strong = clean($(el).find("strong, b, h3, h4").first().text(), 120);
      const all = clean($(el).text(), 400);
      return { title: strong || clean(all.split(/[.:]/)[0], 120), body: strong ? clean(all.replace(strong, ""), 400) : all };
    })
    .get()
    .filter((step) => step.title);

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

  const reassurance = clean(bodyText.match(new RegExp(`[^.!?]{0,60}${RISK.source}[^.!?]{0,40}`, "i"))?.[0], 140);
  const lastH2 = clean($("h2").last().text(), 160);
  const kind = guessKind(bodyText, $, priceMatches.length);

  const content: PageContent = {
    eyebrow: "",
    headline,
    subhead,
    cta: ctas[0] ?? "Get started",
    ctaSecondary: ctas[1] ?? "Learn how it works",
    reassurance,
    features,
    steps,
    faqs,
    tiers: kind === "pricing" || tiers.length >= 2 ? tiers : [],
    product: { name: headline.slice(0, 80), price: clean(priceMatches[0], 30), detail: subhead },
    items: features.slice(0, 6),
    closing: lastH2 && lastH2 !== headline ? lastH2 : `Get started with ${brand}`,
  };

  // Keep only sections the source can fill; never pad with invented copy.
  const has: Partial<Record<SectionId, boolean>> = {
    features: features.length >= 2,
    pills: features.length >= 3,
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
    style: styleFor({ mood: input.mood, industry: "general", scheme: input.scheme, radius: "soft", seed: brand, baseColor }),
    sections,
    content,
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
  return { doc, source: { url: sourceUrl, title }, kept, dropped };
}

export async function remixSite(raw: RemixInput): Promise<RemixResult> {
  const input = RemixInput.parse(raw);
  if (input.html) return remixFromHtml(input.html, input, null);
  const fetched = await safeFetchHtml(input.url!, { maxBytes: 1_500_000 });
  return remixFromHtml(fetched.html, input, fetched.finalUrl);
}
