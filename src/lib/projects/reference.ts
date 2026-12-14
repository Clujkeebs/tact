import * as cheerio from "cheerio";
import { safeFetchHtml } from "../fetch-safe";
import type { DirectionId, PageStyle, SectionId } from "../templates/types";

/**
 * Read a reference site's design, not its content.
 *
 * "Make mine look like that one" is a fair brief as long as only the look
 * travels: how light or dark the page is, the accent colour's family, serif or
 * sans, how round the corners are, whether a photograph leads, and the order of
 * its sections. Nothing else is kept: no words, images, logos or markup of the
 * reference ever reach the page that is built.
 */

export interface ReferenceTraits {
  url: string;
  host: string;
  scheme: "light" | "dark";
  /** A saturated colour the site leans on, as #RRGGBB, when one stands out. */
  accent?: string;
  type: "serif" | "sans" | "mono";
  radius: PageStyle["radius"];
  /** Whether a photograph or video leads the page. */
  heroMedia: boolean;
  direction: DirectionId;
  /** Section kinds in the order the reference presents them. */
  order: SectionId[];
  /** Words for the palette and font pickers. */
  mood: string;
  /** Plain-language summary of what was borrowed. */
  borrowed: string[];
}

const hex2 = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0");

function parseColor(raw: string): [number, number, number] | null {
  const value = raw.trim().toLowerCase();
  let m = value.match(/^#([0-9a-f]{3})$/);
  if (m) return m[1].split("").map((c) => parseInt(c + c, 16)) as [number, number, number];
  m = value.match(/^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16)) as [number, number, number];
  m = value.match(/^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  if (value === "white") return [255, 255, 255];
  if (value === "black") return [0, 0, 0];
  return null;
}

function hsl([r, g, b]: [number, number, number]): { h: number; s: number; l: number } {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return { h: h * 60, s, l };
}

const luminance = ([r, g, b]: [number, number, number]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

const COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]{5,40}\)/g;

/** The page's own background, from the rules that paint `html`, `body` or `:root`. */
function pageBackground(css: string, $: cheerio.CheerioAPI): [number, number, number] | null {
  const inline = `${$("body").attr("style") ?? ""};${$("html").attr("style") ?? ""}`;
  const rules = [...css.matchAll(/(?:^|[},\s])(?:html|body|:root)\b[^{}]*\{([^}]*)\}/g)].map((m) => m[1]);
  for (const block of [inline, ...rules]) {
    const m = block.match(/background(?:-color)?\s*:\s*([^;]+)/i);
    // Follow one level of custom property, the way most design systems declare the page colour.
    const variable = m?.[1].match(/var\(\s*(--[\w-]+)/)?.[1];
    const resolved = variable ? css.match(new RegExp(`${variable}\\s*:\\s*([^;}]+)`))?.[1] : undefined;
    const value = resolved ?? m?.[1];
    const color = value && (value.match(COLOR)?.[0] ?? value.trim().split(/\s/)[0]);
    const parsed = color ? parseColor(color) : null;
    if (parsed) return parsed;
  }
  return null;
}

function dominantAccent(css: string): string | undefined {
  const buckets = new Map<number, { weight: number; rgb: [number, number, number] }>();
  for (const match of css.match(COLOR) ?? []) {
    const rgb = parseColor(match);
    if (!rgb) continue;
    const { h, s, l } = hsl(rgb);
    if (s < 0.4 || l < 0.22 || l > 0.72) continue;
    const key = Math.round(h / 20);
    const bucket = buckets.get(key) ?? { weight: 0, rgb };
    bucket.weight += 1;
    // Keep the most saturated member of each hue family as its representative.
    if (hsl(bucket.rgb).s < s) bucket.rgb = rgb;
    buckets.set(key, bucket);
  }
  const best = [...buckets.values()].sort((a, b) => b.weight - a.weight)[0];
  return best ? `#${best.rgb.map(hex2).join("").toUpperCase()}` : undefined;
}

function typeOf(css: string): ReferenceTraits["type"] {
  const families = [...css.matchAll(/font-family\s*:\s*([^;}]+)/gi)].map((m) => m[1].toLowerCase());
  // Heading and body rules say more than a stray code block: weigh every declaration.
  let serif = 0;
  let mono = 0;
  let sans = 0;
  for (const family of families) {
    const first = family.split(",")[0];
    if (/mono|courier|consolas|menlo/.test(first)) mono += 1;
    else if (/(^|[\s,"'])serif|georgia|times|garamond|playfair|merriweather|lora|tiempos|canela|caslon|baskerville|didot|bodoni|freight|fraunces|newsreader/.test(family) && !/sans-serif\s*$/.test(family.trim())) serif += 1;
    else sans += 1;
  }
  if (families.length < 4) return "sans";
  if (mono > (sans + serif) * 2) return "mono";
  return serif > sans * 0.6 && serif > 0 ? "serif" : "sans";
}

function radiusOf(css: string): PageStyle["radius"] {
  const values: number[] = [];
  for (const m of css.matchAll(/border-radius\s*:\s*([^;}]+)/gi)) {
    const first = m[1].trim().split(/\s+/)[0];
    if (/^(50%|9999?px|100px|100vw|999em)/.test(first)) values.push(40);
    else if (/px$/.test(first)) values.push(parseFloat(first));
    else if (/r?em$/.test(first)) values.push(parseFloat(first) * 16);
  }
  if (values.length < 3) return "soft";
  values.sort((a, b) => a - b);
  const median = values[Math.floor(values.length / 2)];
  return median <= 3 ? "sharp" : median <= 14 ? "soft" : "round";
}

const SECTION_HINTS: [SectionId, RegExp][] = [
  ["features", /\b(features?|why|benefits?|what you get|capabilit|everything you need)\b/i],
  ["steps", /\b(how it works|get started in|steps?|process)\b/i],
  ["pricing", /\b(pricing|plans?|compare plans)\b/i],
  ["quote", /\b(testimonials?|customers? say|loved by|reviews?)\b/i],
  ["faq", /\b(faq|questions?)\b/i],
];

export function readReference(html: string, url: string, extraCss = ""): ReferenceTraits {
  const $ = cheerio.load(html);
  const css = `${$("style").text()}\n${$("[style]").map((_, el) => $(el).attr("style")).get().join(";")}\n${extraCss}`.slice(0, 1_500_000);
  const host = new URL(url).hostname.replace(/^www\./, "");

  const themeColor = parseColor($('meta[name="theme-color"]').attr("content") ?? "");
  const background = pageBackground(css, $);
  const declared = ($('meta[name="color-scheme"]').attr("content") ?? "").trim().toLowerCase();
  const cssScheme = css.match(/(?:html|body|:root)[^{}]*\{[^}]*color-scheme\s*:\s*(dark|light)/i)?.[1]?.toLowerCase();
  const scheme: ReferenceTraits["scheme"] = background ? (luminance(background) < 0.4 ? "dark" : "light") : (cssScheme ?? declared).startsWith("dark") ? "dark" : "light";

  const themeHsl = themeColor ? hsl(themeColor) : null;
  const accent = dominantAccent(css) ?? (themeColor && themeHsl && themeHsl.s >= 0.4 ? `#${themeColor.map(hex2).join("").toUpperCase()}` : undefined);
  const type = typeOf(css);
  const radius = radiusOf(css);

  // What leads the page: media that appears before the second heading.
  const lead = $("body").find("h1, h2, img, picture, video").slice(0, 12);
  let headings = 0;
  let heroMedia = false;
  lead.each((_, el) => {
    const tag = (el as { tagName?: string }).tagName?.toLowerCase();
    if (tag === "h1" || tag === "h2") headings += 1;
    else if (headings <= 1) {
      const width = Number($(el).attr("width") ?? 0);
      const src = `${$(el).attr("src") ?? ""}${$(el).attr("srcset") ?? ""}`;
      if (tag === "video" || tag === "picture" || width >= 480 || (!width && !/logo|icon|sprite|avatar|\.svg/i.test(src))) heroMedia = true;
    }
  });
  if (!heroMedia && /background(-image)?\s*:[^;}]*url\(/i.test($("header, section, main > div").first().attr("style") ?? "")) heroMedia = true;
  // Picture-heavy pages often paint the hero from the stylesheet instead of an <img>.
  const large = $("picture, video").length + $("img").filter((_, el) => Number($(el).attr("width") ?? 0) >= 600).length;
  if (!heroMedia && (large >= 3 || /hero[\w-]*[^{}]*\{[^}]*background(-image)?\s*:[^;}]*url\(/i.test(css))) heroMedia = true;

  const direction: DirectionId = heroMedia
    ? radius === "round"
      ? "atelier"
      : "cinematic"
    : type === "mono"
      ? "blueprint"
      : type === "serif"
        ? "editorial"
        : scheme === "dark"
          ? "kinetic"
          : "product";

  const order: SectionId[] = [];
  $("h2, h3").each((_, el) => {
    const text = $(el).text();
    for (const [id, pattern] of SECTION_HINTS) if (!order.includes(id) && pattern.test(text)) order.push(id);
  });

  const mood = [
    type === "serif" ? "editorial, elegant, refined" : type === "mono" ? "technical, precise, engineered" : "modern, clean, confident",
    scheme === "dark" ? "dark, cinematic" : "bright, airy",
    radius === "round" ? "friendly, soft" : radius === "sharp" ? "crisp, minimal" : "calm",
    heroMedia ? "premium" : "",
  ]
    .filter(Boolean)
    .join(", ");

  const borrowed = [
    `${scheme} scheme`,
    accent ? `accent colour family (${accent})` : "",
    `${type === "sans" ? "sans-serif" : type === "serif" ? "serif" : "monospace"} type`,
    `${radius} corners`,
    heroMedia ? "a picture-led hero" : "a type-led hero",
    order.length ? `section order (${order.join(", ")})` : "",
  ].filter(Boolean);

  return { url, host, scheme, accent, type, radius, heroMedia, direction, order, mood, borrowed };
}

/** Put the sections the page has into the reference's order, leaving everything else where it was. */
export function reorderSections(sections: SectionId[], order: SectionId[]): SectionId[] {
  const movable = order.filter((id) => sections.includes(id));
  if (movable.length < 2) return sections;
  const queue = [...movable];
  return sections.map((id) => (movable.includes(id) ? queue.shift()! : id));
}

/** Fetch a reference page and up to three of its stylesheets, all through the SSRF-safe fetcher. */
export async function fetchReference(rawUrl: string): Promise<ReferenceTraits> {
  const page = await safeFetchHtml(rawUrl, { maxBytes: 1_500_000 });
  const $ = cheerio.load(page.html);
  const sheets = $('link[rel~="stylesheet"][href]')
    .map((_, el) => $(el).attr("href"))
    .get()
    .slice(0, 3)
    .map((href) => {
      try {
        return new URL(href, page.finalUrl).toString();
      } catch {
        return null;
      }
    })
    .filter((href): href is string => Boolean(href && href.startsWith("https://")));
  const css = await Promise.all(
    sheets.map((href) =>
      safeFetchHtml(href, { maxBytes: 600_000, timeoutMs: 5000, allowCss: true })
        .then((sheet) => sheet.html)
        .catch(() => ""),
    ),
  );
  return readReference(page.html, page.finalUrl, css.join("\n"));
}
