import type { z } from "zod";
import { adjustForContrast, contrastRatio } from "../wcag";
import { drawMonogram, drawSymbol, type SymbolName } from "./logo-symbols";
import { pickColors } from "./pick-colors";
import { pickFonts } from "./pick-fonts";
import { PickColorsInput, PickFontsInput } from "./schemas";
import type { CreativeFormat, MakeCreativesInput, MakeCreativesOutput } from "./schemas-brand";
import { escapeXml, initials, n, svgDoc, wrap } from "./svg";

type Input = z.infer<typeof MakeCreativesInput>;
type Output = z.infer<typeof MakeCreativesOutput>;
type Creative = Output["creatives"][number];

/**
 * make_creatives — social and ad creatives as SVG, one per placement.
 *
 * Each format has the platform's pixel size, a safe zone where nothing important
 * may sit (story UI, feed crops), and a layout chosen for its aspect ratio.
 * Headlines are wrapped and sized to fit, and every creative carries checks: text
 * contrast, headline length against the platform limit, and whether the copy
 * fits without truncation. Proof is printed only when the user supplied it.
 */

interface FormatSpec {
  platform: string;
  width: number;
  height: number;
  /** Inset, in px, that platform chrome or crops can cover. */
  safe: { x: number; y: number };
  safeNote: string;
  /** Advisory headline length for the placement. */
  headlineLimit: number;
}

export const FORMAT_SPECS: Record<CreativeFormat, FormatSpec> = {
  og: { platform: "Open Graph link preview (Slack, LinkedIn, iMessage)", width: 1200, height: 630, safe: { x: 80, y: 60 }, safeNote: "Some apps crop to 1.91:1 or square; keep text inside the central 1080×510.", headlineLimit: 70 },
  x_post: { platform: "X (Twitter) image post", width: 1600, height: 900, safe: { x: 96, y: 72 }, safeNote: "Timeline previews crop to 16:9; nothing important in the outer 72px.", headlineLimit: 70 },
  linkedin_post: { platform: "LinkedIn single-image post / ad", width: 1200, height: 627, safe: { x: 80, y: 60 }, safeNote: "LinkedIn overlays nothing, but keep 60px margins for mobile crops.", headlineLimit: 70 },
  instagram_square: { platform: "Instagram / Facebook feed (1:1)", width: 1080, height: 1080, safe: { x: 90, y: 90 }, safeNote: "Keep text in the central 900×900; Meta recommends little text on the image.", headlineLimit: 40 },
  instagram_story: { platform: "Instagram / Facebook Stories and Reels (9:16)", width: 1080, height: 1920, safe: { x: 64, y: 270 }, safeNote: "The top 250px and bottom 340px are covered by profile and reply UI.", headlineLimit: 40 },
  reddit_feed: { platform: "Reddit promoted post image", width: 1200, height: 628, safe: { x: 80, y: 60 }, safeNote: "Reddit shows the post title above the image; let the image support it, not repeat it.", headlineLimit: 60 },
  display_mrec: { platform: "Google Display medium rectangle", width: 300, height: 250, safe: { x: 16, y: 16 }, safeNote: "Keep a 1px border if the background is white (network policy).", headlineLimit: 30 },
  display_leaderboard: { platform: "Google Display leaderboard", width: 728, height: 90, safe: { x: 12, y: 10 }, safeNote: "Room for one short line and a button only.", headlineLimit: 30 },
  display_skyscraper: { platform: "Google Display wide skyscraper", width: 160, height: 600, safe: { x: 12, y: 16 }, safeNote: "Narrow: short words stack best.", headlineLimit: 30 },
};

const DEFAULT_VIBE = "modern, clear, confident";

function sentence(value: string): string {
  const trimmed = value.trim().replace(/\s+/g, " ");
  const capital = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  return /[.!?]$/.test(capital) ? capital.replace(/\.$/, "") : capital;
}

/** Deterministic headline variants from the user's own words; nothing invented. */
function headlineVariants(input: Input): string[] {
  const variants: string[] = [];
  if (input.headline) variants.push(sentence(input.headline));
  if (input.benefit) {
    variants.push(sentence(input.benefit));
    if (input.audience) variants.push(`${sentence(input.benefit)}, for ${input.audience.trim()}`);
  }
  if (input.audience) variants.push(`${input.product} for ${input.audience.trim()}`);
  variants.push(`Meet ${input.product}`);
  return [...new Set(variants)].slice(0, 4);
}

function brandFor(input: Input) {
  const palette = pickColors(
    PickColorsInput.parse({
      brand: input.product,
      industry: input.industry,
      mood: input.vibe ?? DEFAULT_VIBE,
      base_color: input.base_color,
      scheme: input.scheme,
      count: 1,
    }),
  ).palettes[0].roles;
  const pair = pickFonts(PickFontsInput.parse({ vibe: input.vibe ?? DEFAULT_VIBE, industry: input.industry, use_case: "landing", count: 1 })).pairs[0];
  const background = palette.background;
  return {
    palette: {
      background,
      surface: palette.surface,
      // Creatives are seen small and fast: hold text to AAA where possible.
      text: adjustForContrast(palette.text, background, 7).color,
      muted: adjustForContrast(palette.textMuted, background, 4.5).color,
      accent: palette.accent,
      accent_text: adjustForContrast(palette.accentText, palette.accent, 4.5).color,
    },
    font: {
      heading: pair.heading.stack,
      body: pair.body.stack,
      google_fonts_url: pair.heading.google_fonts_url,
      headingFamily: pair.heading.family,
      bodyFamily: pair.body.family,
    },
  };
}

type Brand = ReturnType<typeof brandFor>;

function logoGroup(input: Input, brand: Brand, x: number, y: number, size: number): string {
  const scale = size / 64;
  const symbol = input.logo_symbol;
  const mark =
    !symbol || symbol === "monogram" || symbol === "wordmark"
      ? drawMonogram(initials(input.product), brand.palette.accent, brand.palette.accent_text, brand.font.heading)
      : drawSymbol(symbol as SymbolName, brand.palette.accent, brand.palette.muted);
  return `<g transform="translate(${n(x)} ${n(y)}) scale(${n(scale)})">${mark}</g>`;
}

function textLines(lines: string[], x: number, y: number, size: number, lineHeight: number, family: string, fill: string, weight: number, anchor = "start"): string {
  return lines
    .map(
      (line, index) =>
        `<text x="${n(x)}" y="${n(y + index * size * lineHeight)}" text-anchor="${anchor}" font-family="${escapeXml(family)}" font-size="${n(size)}" font-weight="${weight}" fill="${fill}">${escapeXml(line)}</text>`,
    )
    .join("");
}

function button(label: string, x: number, y: number, height: number, brand: Brand, anchor: "start" | "middle" = "start"): { svg: string; width: number } {
  const size = height * 0.4;
  const width = Math.max(height * 2.4, label.length * size * 0.62 + height);
  const left = anchor === "middle" ? x - width / 2 : x;
  return {
    width,
    svg: `<rect x="${n(left)}" y="${n(y)}" width="${n(width)}" height="${n(height)}" rx="${n(height / 2)}" fill="${brand.palette.accent}"/><text x="${n(left + width / 2)}" y="${n(y + height / 2 + size * 0.36)}" text-anchor="middle" font-family="${escapeXml(brand.font.body)}" font-size="${n(size)}" font-weight="600" fill="${brand.palette.accent_text}">${escapeXml(label)}</text>`,
  };
}

interface Copy {
  headline: string;
  subhead: string | null;
  cta: string;
  proof: string | null;
  url: string | null;
}

/** Fit a headline into a box: largest size whose wrap fits in `maxLines`. */
function fitHeadline(text: string, boxWidth: number, maxSize: number, minSize: number, maxLines: number) {
  for (let size = maxSize; size >= minSize; size -= 2) {
    const perLine = Math.max(6, Math.floor(boxWidth / (size * 0.56)));
    const lines = wrap(text, perLine, maxLines);
    if (!lines[lines.length - 1].endsWith("…")) return { size, lines, truncated: false };
  }
  const perLine = Math.max(6, Math.floor(boxWidth / (minSize * 0.56)));
  return { size: minSize, lines: wrap(text, perLine, maxLines), truncated: true };
}

function render(format: CreativeFormat, input: Input, brand: Brand, copy: Copy): { svg: string; layout: string; truncated: boolean } {
  const spec = FORMAT_SPECS[format];
  const { width: W, height: H, safe } = spec;
  const p = brand.palette;
  const bg = `<rect width="${W}" height="${H}" fill="${p.background}"/>`;
  // A quiet accent shape gives every placement the same brand signature.
  const accentBar = (x: number, y: number, w: number, h: number) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(Math.min(w, h) / 2)}" fill="${p.accent}"/>`;
  const glow = `<circle cx="${n(W * 0.92)}" cy="${n(H * 0.1)}" r="${n(Math.max(W, H) * 0.38)}" fill="${p.accent}" opacity="0.10"/>`;
  const aspect = W / H;

  if (format === "display_leaderboard") {
    const logoSize = H - safe.y * 2;
    const btn = button(copy.cta, 0, 0, 40, brand);
    const textBox = W - safe.x * 2 - logoSize - 16 - btn.width - 16;
    const fit = fitHeadline(copy.headline, textBox, 26, 14, 2);
    const btnX = W - safe.x - btn.width;
    const placed = button(copy.cta, btnX, (H - 40) / 2, 40, brand);
    const textY = H / 2 - ((fit.lines.length - 1) * fit.size * 1.1) / 2 + fit.size * 0.35;
    return {
      layout: "inline",
      truncated: fit.truncated,
      svg: svgDoc(W, H, `${bg}<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" fill="none" stroke="${p.muted}" stroke-opacity="0.4"/>${logoGroup(input, brand, safe.x, safe.y, logoSize)}${textLines(fit.lines, safe.x + logoSize + 16, textY, fit.size, 1.1, brand.font.heading, p.text, 700)}${placed.svg}`, `${input.product}: ${copy.headline}`),
    };
  }

  if (aspect <= 1.25) {
    // Tall (story, skyscraper) and square (feed, medium rectangle): a centred
    // stack. Headline and subhead are one block, centred in the space between
    // the logo and the button, so no size leaves a hole or a collision.
    const tall = aspect < 0.7;
    const small = W < 400;
    const logoSize = small ? (tall ? 40 : 32) : tall ? 120 : 96;
    const box = W - safe.x * 2;
    const fit = fitHeadline(copy.headline, box, small ? (tall ? 30 : 28) : tall ? 104 : 92, small ? (tall ? 16 : 14) : tall ? 56 : 48, small ? (tall ? 6 : 3) : tall ? 5 : 4);
    const btnH = small ? (tall ? 36 : 34) : tall ? 120 : 104;
    const footSize = small ? 11 : tall ? 34 : 30;
    const foot = copy.url && (tall || !small) ? footSize * 1.8 : 0;
    const btnY = H - safe.y - btnH - foot;
    const proofSize = small ? 0 : tall ? 34 : 30;
    const proofH = copy.proof && !small ? proofSize * 2 : 0;
    const top = safe.y + logoSize + (small ? 10 : 48);
    const bottom = btnY - proofH - (small ? 10 : 48);
    const subSize = small ? 0 : tall ? 44 : 38;
    const headH = fit.size * (0.95 + (fit.lines.length - 1) * 1.1);
    let subLines = copy.subhead && !small ? wrap(copy.subhead, Math.floor(box / (subSize * 0.5)), tall ? 3 : 2) : [];
    const subGap = fit.size * 0.55;
    const subH = () => (subLines.length ? subGap + subSize * (0.9 + (subLines.length - 1) * 1.3) : 0);
    while (subLines.length && headH + subH() > bottom - top) subLines = subLines.slice(0, -1);
    const blockTop = top + Math.max(0, (bottom - top - headH - subH()) / 2);
    const headY = blockTop + fit.size * 0.8;
    const sub = subLines.length ? textLines(subLines, W / 2, headY + (fit.lines.length - 1) * fit.size * 1.1 + subGap + subSize * 0.85, subSize, 1.3, brand.font.body, p.muted, 400, "middle") : "";
    const btn = button(copy.cta, W / 2, btnY, btnH, brand, "middle");
    const proof = proofH ? textLines([copy.proof as string], W / 2, btnY - proofSize * 0.9, proofSize, 1, brand.font.body, p.muted, 500, "middle") : "";
    const footer = foot ? textLines([copy.url as string], W / 2, H - safe.y - footSize * 0.3, footSize, 1, brand.font.body, p.muted, 400, "middle") : "";
    const border = small ? `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" fill="none" stroke="${p.muted}" stroke-opacity="0.4"/>` : "";
    return {
      layout: tall ? "vertical" : "centered",
      truncated: fit.truncated,
      svg: svgDoc(W, H, `${bg}${glow}${border}${logoGroup(input, brand, W / 2 - logoSize / 2, safe.y, logoSize)}${textLines(fit.lines, W / 2, headY, fit.size, 1.1, brand.font.heading, p.text, 700, "middle")}${sub}${proof}${btn.svg}${footer}`, `${input.product}: ${copy.headline}`),
    };
  }

  // Landscape (OG, X, LinkedIn, Reddit): headline left, brand panel right.
  const panelW = W * 0.34;
  const box = W - panelW - safe.x * 2;
  const btnH = Math.round(H * 0.11);
  const btnY = H - safe.y - btnH;
  const top = safe.y + H * 0.06 + 10 + H * 0.06;
  const bottom = btnY - H * 0.06;
  // Leave room for one subhead line when there is one: a slightly smaller
  // headline with context reads better than a bigger one alone.
  const fit = fitHeadline(copy.headline, box, Math.round(H * (copy.subhead ? 0.105 : 0.13)), Math.round(H * 0.07), 3);
  const subSize = Math.round(H * 0.045);
  const headH = fit.size * (0.95 + (fit.lines.length - 1) * 1.08);
  const subGap = fit.size * 0.5;
  let subLines = copy.subhead ? wrap(copy.subhead, Math.floor(box / (subSize * 0.52)), 2) : [];
  const subH = () => (subLines.length ? subGap + subSize * (0.9 + (subLines.length - 1) * 1.35) : 0);
  while (subLines.length && headH + subH() > bottom - top) subLines = subLines.slice(0, -1);
  const blockTop = top + Math.max(0, (bottom - top - headH - subH()) / 2);
  const headY = blockTop + fit.size * 0.8;
  const sub = subLines.length ? textLines(subLines, safe.x, headY + (fit.lines.length - 1) * fit.size * 1.08 + subGap + subSize * 0.85, subSize, 1.35, brand.font.body, p.muted, 400) : "";
  const btn = button(copy.cta, safe.x, btnY, btnH, brand);
  const panelX = W - panelW;
  const logoSize = panelW * 0.42;
  const brandName = textLines([input.product], panelX + panelW / 2, H / 2 + logoSize / 2 + H * 0.09, Math.round(H * 0.055), 1, brand.font.heading, p.text, 700, "middle");
  const foot = copy.url ? textLines([copy.url], panelX + panelW / 2, H - safe.y, Math.round(H * 0.035), 1, brand.font.body, p.muted, 400, "middle") : "";
  const proof = copy.proof ? textLines([copy.proof], safe.x + btn.width + 28, btnY + btnH / 2 + H * 0.012, Math.round(H * 0.035), 1, brand.font.body, p.muted, 500) : "";
  return {
    layout: "split",
    truncated: fit.truncated,
    svg: svgDoc(
      W,
      H,
      `${bg}<rect x="${n(panelX)}" y="0" width="${n(panelW)}" height="${H}" fill="${p.surface}"/>${glow}${accentBar(safe.x, safe.y + H * 0.06, 72, 10)}${textLines(fit.lines, safe.x, headY, fit.size, 1.08, brand.font.heading, p.text, 700)}${sub}${btn.svg}${proof}${logoGroup(input, brand, panelX + panelW / 2 - logoSize / 2, H / 2 - logoSize / 2 - H * 0.04, logoSize)}${brandName}${foot}`,
      `${input.product}: ${copy.headline}`,
    ),
  };
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "creative";
}

export function makeCreatives(input: Input): Output {
  const brand = brandFor(input);
  const variants = headlineVariants(input);
  const headline = variants[0];
  const subhead = input.headline && input.benefit ? sentence(input.benefit) : input.audience && !variants[0].includes(input.audience) ? `Built for ${input.audience.trim()}` : null;
  const copy: Copy = {
    headline,
    subhead,
    cta: input.cta,
    proof: input.proof?.trim() || null,
    url: input.url?.trim() || null,
  };
  const textContrast = Math.round(contrastRatio(brand.palette.text, brand.palette.background) * 100) / 100;
  const buttonContrast = Math.round(contrastRatio(brand.palette.accent_text, brand.palette.accent) * 100) / 100;

  const creatives: Creative[] = input.formats.map((format) => {
    const spec = FORMAT_SPECS[format];
    const drawn = render(format, input, brand, copy);
    return {
      format,
      platform: spec.platform,
      width: spec.width,
      height: spec.height,
      layout: drawn.layout,
      file_name: `${slug(input.product)}-${format}-${spec.width}x${spec.height}.svg`,
      svg: drawn.svg,
      safe_zone: spec.safeNote,
      checks: [
        { rule: "Text contrast ≥ 7:1", ok: textContrast >= 7, detail: `${textContrast}:1 headline on background` },
        { rule: "Button contrast ≥ 4.5:1", ok: buttonContrast >= 4.5, detail: `${buttonContrast}:1 label on button` },
        { rule: `Headline ≤ ${spec.headlineLimit} characters`, ok: headline.length <= spec.headlineLimit, detail: `${headline.length} characters` },
        { rule: "Headline fits without truncation", ok: !drawn.truncated, detail: drawn.truncated ? "Shorten the headline for this size." : "Fits." },
      ],
    };
  });

  return {
    query: { product: input.product, formats: input.formats, scheme: input.scheme },
    brand: {
      palette: brand.palette,
      font: { heading: brand.font.headingFamily, body: brand.font.bodyFamily, google_fonts_url: brand.font.google_fonts_url },
    },
    copy: {
      headline,
      headline_variants: variants,
      subhead,
      cta: input.cta,
      alt_text: `${input.product}: ${headline}${subhead ? `. ${subhead}` : ""}. Button: ${input.cta}.`,
    },
    creatives,
    notes: [
      "Ad platforms take PNG or JPG: rasterise each SVG at its width×height (resvg, Sharp or a headless browser) with the fonts installed, or the text falls back to a system face.",
      copy.proof
        ? "The proof line is printed exactly as supplied; keep it truthful and current."
        : "No proof line was supplied, so none is printed. Never add numbers, logos or quotes the user did not give you.",
      "Headline variants are built only from the supplied headline, benefit and audience. Test two at a time; keep the image and CTA fixed while you do.",
    ],
    next: [
      "Show the user the creatives and the headline variants before uploading anything.",
      "Write each `svg` to `file_name`, rasterise to PNG, and upload with `copy.alt_text` as the alt text.",
      "Run design_logo with the same vibe first if the brand has no mark, then pass its symbol as `logo_symbol`.",
    ],
  };
}
