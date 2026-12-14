import type { z } from "zod";
import { adjustForContrast, contrastRatio } from "../wcag";
import { reviewMark, type ReviewedMark } from "./logo-review";
import { outlineSvg, outlineText } from "./logo-type";
import { pickColors } from "./pick-colors";
import { pickFonts } from "./pick-fonts";
import { PickColorsInput, PickFontsInput } from "./schemas";
import type { CreativeFormat, MakeCreativesInput, MakeCreativesOutput } from "./schemas-brand";
import { escapeXml, n, svgDoc, textWidth } from "./svg";

type Input = z.infer<typeof MakeCreativesInput>;
type Output = z.infer<typeof MakeCreativesOutput>;
type Creative = Output["creatives"][number];

/**
 * make_creatives: social and ad creatives as SVG, one per placement.
 *
 * Each format has the platform's pixel size, a safe zone where nothing important
 * may sit (story UI, feed crops), and a layout chosen for its aspect ratio.
 * Headlines are wrapped and sized to fit, and every creative carries checks: text
 * contrast, headline length against the platform limit, and whether the copy
 * fits without truncation. Proof is printed only when the user supplied it.
 *
 * Tact does not draw a brand mark. A creative shows the caller's own mark when
 * `mark_svg` is sent and survives the same review design_logo runs; otherwise
 * it carries the product name in type and nothing else stands in for a logo.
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

function rolesFor(input: Input, scheme: Input["scheme"]) {
  return pickColors(
    PickColorsInput.parse({
      brand: input.product,
      industry: input.industry,
      mood: input.vibe ?? DEFAULT_VIBE,
      base_color: input.base_color,
      scheme,
      count: 1,
    }),
  ).palettes[0].roles;
}

function brandFor(input: Input) {
  const palette = rolesFor(input, input.scheme);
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

/* ------------------------------------------------------------------ type */

interface Face {
  family: string;
  stack: string;
  role: "heading" | "body";
  weight: number;
}

interface Line {
  width: number;
  draw: (x: number, baseline: number, fill: string, anchor?: "start" | "middle" | "end", opacity?: number) => string;
}

/**
 * One line of text at `size` px. Set as outlines from the real font when the
 * typeface has them, so the creative looks the same in a browser, a viewer or a
 * rasteriser with no fonts installed; live <text> otherwise.
 */
function setLine(text: string, size: number, face: Face): Line {
  const outline = outlineText(text, face.family, 0, face.role);
  if (outline) {
    const width = (outline.width * size) / 1000;
    return {
      width,
      draw: (x, baseline, fill, anchor = "start", opacity = 1) => {
        const left = anchor === "middle" ? x - width / 2 : anchor === "end" ? x - width : x;
        const group = outlineSvg(outline, left, baseline, size, fill);
        return opacity < 1 ? group.replace("<g ", `<g fill-opacity="${opacity}" `) : group;
      },
    };
  }
  return {
    width: textWidth(text, size),
    draw: (x, baseline, fill, anchor = "start", opacity = 1) =>
      `<text x="${n(x)}" y="${n(baseline)}" text-anchor="${anchor}" font-family="${escapeXml(face.stack)}" font-size="${n(size)}" font-weight="${face.weight}" fill="${fill}"${opacity < 1 ? ` fill-opacity="${opacity}"` : ""}>${escapeXml(text)}</text>`,
  };
}

function widthOf(text: string, size: number, face: Face): number {
  return setLine(text, size, face).width;
}

/** Greedy wrap by measured width. */
function wrapTo(text: string, size: number, face: Face, boxWidth: number): string[] {
  const lines: string[] = [];
  let current = "";
  for (const wordText of text.split(/\s+/).filter(Boolean)) {
    const next = current ? `${current} ${wordText}` : wordText;
    if (!current || widthOf(next, size, face) <= boxWidth) current = next;
    else {
      lines.push(current);
      current = wordText;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** The largest size at which the text wraps into `maxLines` lines no wider than the box. */
function fitText(text: string, face: Face, boxWidth: number, maxSize: number, minSize: number, maxLines: number) {
  const step = Math.max(1, (maxSize - minSize) / 24);
  for (let size = maxSize; size >= minSize; size -= step) {
    const lines = wrapTo(text, size, face, boxWidth);
    if (lines.length <= maxLines && lines.every((line) => widthOf(line, size, face) <= boxWidth)) return { size, lines, truncated: false };
  }
  const lines = wrapTo(text, minSize, face, boxWidth);
  const kept = lines.slice(0, maxLines);
  if (lines.length > maxLines) kept[maxLines - 1] = `${kept[maxLines - 1].replace(/[.,;:!?]?$/, "")}…`;
  while (kept.length && widthOf(kept[kept.length - 1], minSize, face) > boxWidth && kept[kept.length - 1].length > 2) {
    kept[kept.length - 1] = `${kept[kept.length - 1].replace(/…$/, "").slice(0, -2)}…`;
  }
  return { size: minSize, lines: kept, truncated: true };
}

function drawLines(lines: string[], x: number, firstBaseline: number, size: number, leading: number, face: Face, fill: string, anchor: "start" | "middle" | "end" = "start", opacity = 1): string {
  return lines.map((line, index) => setLine(line, size, face).draw(x, firstBaseline + index * size * leading, fill, anchor, opacity)).join("");
}

/* ------------------------------------------------------------------ look */

/**
 * Three art directions, chosen from the vibe so a calm wellness brand and a
 * loud developer tool do not get the same ad:
 *  - poster: background colour, headline hard left
 *  - flood: the brand colour floods the canvas and the type reverses out of it
 *  - frame: a thin inset frame with everything centred, for quieter brands
 * When the caller sent its own mark, each direction also uses it large as the
 * graphic. Without one the layouts are type only.
 */
type Style = "poster" | "flood" | "frame";

const FLOOD_WORDS = ["playful", "bright", "warm", "friendly", "fun", "energetic", "vibrant", "loud", "youthful"];
const FRAME_WORDS = ["luxury", "premium", "elegant", "institutional", "trustworthy", "calm", "minimal", "refined", "classic", "serene"];

interface Look {
  style: Style;
  bg: string;
  fg: string;
  /** Colour the caller's mark is drawn in, small and as the large graphic. */
  graphic: string;
  graphicOpacity: number;
  buttonFill: string;
  buttonText: string;
  mutedOpacity: number;
}

function lookFor(input: Input, brand: Brand): Look {
  const vibe = (input.vibe ?? "").toLowerCase();
  const count = (words: string[]) => words.filter((entry) => vibe.includes(entry)).length;
  const flood = count(FLOOD_WORDS);
  const frame = count(FRAME_WORDS);
  const p = brand.palette;
  const base: Look = { style: "poster", bg: p.background, fg: p.text, graphic: p.accent, graphicOpacity: 1, buttonFill: p.accent, buttonText: p.accent_text, mutedOpacity: 0.72 };
  if (flood > frame) {
    const reversed = adjustForContrast(p.accent_text, p.accent, 7);
    // Only flood when the type can reverse out of the brand colour at AAA.
    if (contrastRatio(reversed.color, p.accent) >= 7) {
      return { style: "flood", bg: p.accent, fg: reversed.color, graphic: reversed.color, graphicOpacity: 0.13, buttonFill: reversed.color, buttonText: p.accent, mutedOpacity: 0.82 };
    }
  }
  if (frame > flood) return { ...base, style: "frame", graphicOpacity: 0.08 };
  return base;
}

/* ----------------------------------------------------------------- parts */

/** The caller's own mark, cleaned by the review design_logo runs. Null when none was sent or none could be read. */
type Mark = ReviewedMark | null;

/** Gates whose result depends on the palette; a creative redraws the mark in one colour of its own, so they do not apply here. */
const COLOUR_GATES = new Set(["colors", "contrast"]);

function readMark(input: Input, brand: Brand): { mark: Mark; note: string } {
  if (!input.mark_svg) {
    return {
      mark: null,
      note: "No mark_svg was sent, so each creative carries the product name in type only. Tact does not draw a mark: pass your own, once it passes design_logo's review, to have it placed.",
    };
  }
  const palette = { paper: brand.palette.background, ink: brand.palette.text, primary: brand.palette.accent };
  let review = reviewMark(input.mark_svg, palette);
  // A mark drawn for the other scheme has its cut-outs in that background colour. Read it against that one instead.
  if (review.mark && (review.mark.cutouts === 0 || review.mark.colors.length === 0)) {
    const other = reviewMark(input.mark_svg, { ...palette, paper: rolesFor(input, input.scheme === "dark" ? "light" : "dark").background });
    if (other.mark && other.mark.colors.length > 0 && (other.mark.cutouts > 0 || review.mark.colors.length === 0)) review = other;
  }
  if (!review.mark || review.mark.colors.length === 0) {
    const reason = review.mark ? "Every shape in it is the background colour, so nothing would show." : (review.fixes.at(-1) ?? "No shapes could be read from it.");
    return {
      mark: null,
      note: `mark_svg could not be used, so no mark was drawn and each creative carries the product name in type only. ${reason} Send it through design_logo and apply \`review.fixes\` first.`,
    };
  }
  const failed = review.checks.filter((check) => !check.ok && !COLOUR_GATES.has(check.id)).map((check) => check.id);
  return {
    mark: review.mark,
    note:
      failed.length === 0
        ? "Your mark was cleaned by the same review design_logo runs and placed in one colour from this palette. Tact did not alter its shapes."
        : `Your mark was cleaned and placed in one colour from this palette, but it fails ${failed.length} of design_logo's gates (${failed.join(", ")}). Fix it with design_logo before these go live.`,
  };
}

/** The caller's mark, drawn in `color` and fitted to a `size` px square at (x, y). Cut-outs take `ground`. */
function placeMark(mark: ReviewedMark, color: string, ground: string, x: number, y: number, size: number, opacity = 1): string {
  return `<g transform="translate(${n(x)} ${n(y)}) scale(${Number((size / 64).toFixed(5))})"${opacity < 1 ? ` opacity="${opacity}"` : ""}>${mark.body(color, ground)}</g>`;
}

/**
 * The brand line at the top of a creative: the caller's mark with the product
 * name beside it, or the name alone, in type, when there is no mark. With a
 * mark, the name shrinks to fit and is dropped if it cannot; alone, it is
 * shortened instead, because it is all that names the brand.
 */
function lockup(input: Input, mark: Mark, look: Look, faces: Faces, x: number, y: number, height: number, maxWidth: number, anchor: "start" | "middle" = "start"): string {
  if (!mark) {
    const fit = fitText(input.product, faces.heading, maxWidth, height * 0.72, Math.max(9, height * 0.4), 1);
    const name = setLine(fit.lines[0] ?? input.product, fit.size, faces.heading);
    return name.draw(x, y + height / 2 + fit.size * 0.35, look.fg, anchor);
  }
  const gap = height * 0.34;
  let size = height * 0.6;
  const min = Math.max(9, height * 0.4);
  while (size > min && height + gap + widthOf(input.product, size, faces.heading) > maxWidth) size -= 1;
  const name = setLine(input.product, size, faces.heading);
  const fits = height + gap + name.width <= maxWidth;
  const total = fits ? height + gap + name.width : height;
  const left = anchor === "middle" ? x - total / 2 : x;
  const markColor = look.style === "flood" ? look.fg : look.graphic;
  return `${placeMark(mark, markColor, look.bg, left, y, height)}${fits ? name.draw(left + height + gap, y + height / 2 + size * 0.35, look.fg) : ""}`;
}

interface Faces {
  heading: Face;
  body: Face;
}

function button(label: string, x: number, y: number, height: number, look: Look, faces: Faces, anchor: "start" | "middle" | "end" = "start", maxWidth = Infinity) {
  let size = height * 0.38;
  let text = setLine(label, size, faces.body);
  while (text.width + height * 1.1 > maxWidth && size > 7) {
    size -= 0.5;
    text = setLine(label, size, faces.body);
  }
  const width = Math.min(maxWidth, Math.max(height * 2.2, text.width + height * 1.1));
  const left = anchor === "middle" ? x - width / 2 : anchor === "end" ? x - width : x;
  const radius = look.style === "frame" ? height * 0.14 : height / 2;
  return {
    width,
    svg: `<rect x="${n(left)}" y="${n(y)}" width="${n(width)}" height="${n(height)}" rx="${n(radius)}" fill="${look.buttonFill}"/>${text.draw(left + width / 2, y + height / 2 + size * 0.35, look.buttonText, "middle")}`,
  };
}

interface Copy {
  headline: string;
  subhead: string | null;
  cta: string;
  proof: string | null;
  url: string | null;
}

interface Drawn {
  body: string;
  layout: string;
  truncated: boolean;
}

/* --------------------------------------------------------------- layouts */

function leaderboard(spec: FormatSpec, input: Input, mark: Mark, look: Look, faces: Faces, copy: Copy): Drawn {
  const { width: W, height: H, safe } = spec;
  const box = H - safe.y * 2 - 14;
  const btn = button(copy.cta, W - safe.x - 6, (H - 42) / 2, 42, look, faces, "end", W * 0.3);
  const start = safe.x + 8;
  // The brand comes first: the caller's mark, or the product name in type when there is none.
  let lead: string;
  let leadWidth: number;
  if (mark) {
    lead = placeMark(mark, look.style === "flood" ? look.fg : look.graphic, look.bg, start, (H - box) / 2, box);
    leadWidth = box;
  } else {
    const fit = fitText(input.product, faces.heading, W * 0.2, 20, 11, 1);
    const name = setLine(fit.lines[0] ?? input.product, fit.size, faces.heading);
    // A hairline keeps the name from running into the headline set in the same face.
    lead = `${name.draw(start, H / 2 + fit.size * 0.35, look.fg)}<rect x="${n(start + name.width + 12)}" y="${n(H / 2 - 14)}" width="1" height="28" fill="${look.fg}" fill-opacity="0.28"/>`;
    leadWidth = name.width + 7;
  }
  const textLeft = start + leadWidth + 18;
  const fit = fitText(copy.headline, faces.heading, W - safe.x - 6 - btn.width - 18 - textLeft, 30, 13, 2);
  const firstBaseline = H / 2 - ((fit.lines.length - 1) * fit.size * 1.08) / 2 + fit.size * 0.35;
  return {
    layout: "inline",
    truncated: fit.truncated,
    body: `${lead}${drawLines(fit.lines, textLeft, firstBaseline, fit.size, 1.08, faces.heading, look.fg)}${btn.svg}`,
  };
}

/** Left-aligned poster and flood layouts, for every size except the leaderboard. */
function poster(spec: FormatSpec, input: Input, mark: Mark, look: Look, faces: Faces, copy: Copy): Drawn {
  const { width: W, height: H, safe } = spec;
  const aspect = W / H;
  const small = W < 400;
  const wide = aspect > 1.25;
  const tall = aspect < 0.7;
  const unit = wide ? H : W;
  const left = safe.x;
  const right = W - safe.x;
  const muted = look.mutedOpacity;

  const brandH = small ? (tall ? 26 : 24) : unit * (wide ? 0.088 : 0.074);
  const btnH = small ? (tall ? 34 : 32) : unit * (wide ? 0.118 : tall ? 0.11 : 0.098);
  const footSize = small ? 0 : unit * (wide ? 0.034 : 0.03);
  const showUrl = Boolean(copy.url) && !small;
  // Wide: the web address follows the button. Otherwise it is the last line, under it.
  const urlBelow = showUrl && !wide;
  const btnY = H - safe.y - btnH - (urlBelow ? footSize * 2 : 0);

  // A wide format keeps its right side for the mark as a graphic; with no mark the type takes the width.
  const textWidthBox = wide && mark ? W * 0.56 - left : right - left;
  const maxSize = small ? (tall ? 27 : 31) : unit * (wide ? 0.172 : tall ? 0.142 : 0.122);
  const minSize = small ? 12.5 : unit * (wide ? 0.072 : 0.058);
  const maxLines = small ? (tall ? 8 : 3) : wide ? 3 : tall ? 6 : 4;
  let fit = fitText(copy.headline, faces.heading, textWidthBox, maxSize, minSize, maxLines);
  const leading = 1.03;

  const subSize = small ? 0 : unit * (wide ? 0.043 : tall ? 0.042 : 0.037);
  let subLines = copy.subhead && !small ? wrapTo(copy.subhead, subSize, faces.body, textWidthBox).slice(0, tall ? 3 : 2) : [];
  const proofSize = small ? 0 : unit * (wide ? 0.034 : 0.031);
  const proofBeside = wide;
  const proofAbove = Boolean(copy.proof) && !small && !proofBeside;

  const top = safe.y + brandH + (small ? 10 : unit * 0.06);
  const gapAboveButton = small ? 12 : unit * 0.06;
  const blockHeight = () =>
    fit.size * (0.78 + (fit.lines.length - 1) * leading) +
    (subLines.length ? fit.size * 0.42 + subSize * (0.8 + (subLines.length - 1) * 1.36) : 0) +
    (proofAbove ? proofSize * 2.4 : 0);
  const available = btnY - gapAboveButton - top;
  while (subLines.length && blockHeight() > available) subLines = subLines.slice(0, -1);
  while (blockHeight() > available && fit.size > minSize) fit = fitText(copy.headline, faces.heading, textWidthBox, fit.size - 2, minSize, maxLines);

  // Wide formats centre the text block; square and tall ones sit it on the button.
  // A narrow skyscraper reads top-down instead: name, headline, graphic, button.
  const topDown = small && tall;
  const blockTop = topDown ? top + 6 : wide ? top + Math.max(0, (available - blockHeight()) / 2) : Math.max(top, btnY - gapAboveButton - blockHeight());
  const headBaseline = blockTop + fit.size * 0.78;
  const headBottom = headBaseline + (fit.lines.length - 1) * fit.size * leading;
  const subBaseline = headBottom + fit.size * 0.42 + subSize * 0.8;
  const subBottom = subLines.length ? subBaseline + (subLines.length - 1) * subSize * 1.36 : headBottom;

  // The graphic: the caller's own mark, huge and cropped by the edge of the canvas. No mark, no graphic.
  let art = "";
  if (mark && wide) {
    const size = H * 1.12;
    art = placeMark(mark, look.graphic, look.bg, W - size * 0.74, H * 0.5 - size * 0.46, size, look.graphicOpacity);
  } else if (mark && look.style === "flood" && !topDown) {
    const size = W * 1.15;
    art = placeMark(mark, look.graphic, look.bg, W - size * 0.7, (tall ? H * 0.16 : -size * 0.16), size, look.graphicOpacity);
  } else if (mark && topDown) {
    const size = Math.min(W * 1.15, btnY - 16 - (blockTop + blockHeight()) - 12);
    if (size > W * 0.4) art = placeMark(mark, look.graphic, look.bg, W - size * 0.82, btnY - 16 - size, size, look.graphicOpacity);
  } else if (mark) {
    // On the background colour the graphic must not sit behind the headline.
    const room = blockTop - (small ? 6 : unit * 0.03) - (tall ? safe.y * 0.55 : -W * 0.12);
    const size = Math.min(W * (small ? 0.62 : 0.86), room);
    if (size > W * 0.3) art = placeMark(mark, look.graphic, look.bg, W - size * (small ? 0.8 : 0.78), blockTop - (small ? 6 : unit * 0.03) - size, size, look.graphicOpacity);
  }

  const btn = button(copy.cta, left, btnY, btnH, look, faces, "start", right - left);
  const proofLine = copy.proof && !small ? setLine(copy.proof, proofSize, faces.body) : null;
  const proof = !proofLine
    ? ""
    : proofBeside
      ? proofLine.draw(left + btn.width + unit * 0.04, btnY + btnH / 2 + proofSize * 0.35, look.fg, "start", muted)
      : proofLine.draw(left, subBottom + proofSize * 2.1, look.fg, "start", muted);
  // Wide: the address follows the button (and the proof line), clear of the graphic.
  const url = !showUrl
    ? ""
    : wide
      ? setLine(copy.url as string, footSize, faces.body).draw(left + btn.width + unit * 0.04 + (proofLine ? proofLine.width + unit * 0.05 : 0), btnY + btnH / 2 + footSize * 0.35, look.fg, "start", muted)
      : setLine(copy.url as string, footSize, faces.body).draw(left, H - safe.y - footSize * 0.2, look.fg, "start", muted);
  const lockupWidth = wide ? W * 0.5 : small ? right - left - (art && look.style !== "flood" ? W * 0.3 : 0) : right - left;

  return {
    layout: wide ? "poster-wide" : tall ? "poster-tall" : "poster-square",
    truncated: fit.truncated,
    body: [
      art,
      lockup(input, mark, look, faces, left, safe.y, brandH, lockupWidth),
      drawLines(fit.lines, left, headBaseline, fit.size, leading, faces.heading, look.fg),
      subLines.length ? drawLines(subLines, left, subBaseline, subSize, 1.36, faces.body, look.fg, "start", muted) : "",
      proof,
      btn.svg,
      url,
    ].join(""),
  };
}

/** Centred layout inside a thin frame, for quieter brands. */
function framed(spec: FormatSpec, input: Input, mark: Mark, look: Look, faces: Faces, copy: Copy): Drawn {
  const { width: W, height: H, safe } = spec;
  const aspect = W / H;
  const small = W < 400;
  const wide = aspect > 1.25;
  const tall = aspect < 0.7;
  const unit = wide ? H : W;
  const cx = W / 2;
  const muted = look.mutedOpacity;

  const inset = small ? 7 : unit * 0.04;
  const frameTop = tall && !small ? safe.y - unit * 0.07 : inset;
  const frameBottom = tall && !small ? H - safe.y + unit * 0.07 : H - inset;
  const frame = `<rect x="${n(inset)}" y="${n(frameTop)}" width="${n(W - inset * 2)}" height="${n(frameBottom - frameTop)}" fill="none" stroke="${look.fg}" stroke-opacity="0.28" stroke-width="${small ? 1 : n(unit * 0.003)}"/>`;

  const padX = Math.max(safe.x, inset + (small ? 10 : unit * 0.07));
  const box = W - padX * 2;
  const brandH = small ? (tall ? 26 : 22) : unit * (wide ? 0.085 : 0.075);
  const brandY = Math.max(safe.y, frameTop + (small ? 10 : unit * 0.06));
  const btnH = small ? (tall ? 34 : 30) : unit * (wide ? 0.108 : tall ? 0.1 : 0.09);
  const footSize = small ? 0 : unit * (wide ? 0.03 : 0.028);
  const showUrl = Boolean(copy.url) && !small;
  const btnY = Math.min(H - safe.y, frameBottom - (small ? 10 : unit * 0.06)) - btnH - (showUrl ? footSize * 2 : 0);

  const maxSize = small ? (tall ? 24 : 27) : unit * (wide ? 0.142 : tall ? 0.122 : 0.106);
  const minSize = small ? 12 : unit * (wide ? 0.066 : 0.054);
  const maxLines = small ? (tall ? 8 : 3) : wide ? 3 : tall ? 6 : 4;
  let fit = fitText(copy.headline, faces.heading, box, maxSize, minSize, maxLines);
  const leading = 1.08;
  const subSize = small ? 0 : unit * (wide ? 0.041 : tall ? 0.04 : 0.035);
  let subLines = copy.subhead && !small ? wrapTo(copy.subhead, subSize, faces.body, box * 0.86).slice(0, tall ? 3 : 2) : [];
  const proofSize = small ? 0 : unit * (wide ? 0.031 : 0.029);
  const showProof = Boolean(copy.proof) && !small;
  const ruleGap = small ? 0 : fit.size * 0.5;

  const top = brandY + brandH + (small ? 8 : unit * 0.05);
  const bottom = btnY - (small ? 10 : unit * 0.05) - (showProof ? proofSize * 2.2 : 0);
  const blockHeight = () =>
    fit.size * (0.78 + (fit.lines.length - 1) * leading) + (subLines.length ? ruleGap * 2 + subSize * (0.8 + (subLines.length - 1) * 1.4) : 0);
  while (subLines.length && blockHeight() > bottom - top) subLines = subLines.slice(0, -1);
  while (blockHeight() > bottom - top && fit.size > minSize) fit = fitText(copy.headline, faces.heading, box, fit.size - 2, minSize, maxLines);
  const blockTop = top + Math.max(0, (bottom - top - blockHeight()) / 2);
  const headBaseline = blockTop + fit.size * 0.78;
  const headBottom = headBaseline + (fit.lines.length - 1) * fit.size * leading;
  const rule = subLines.length
    ? `<rect x="${n(cx - unit * 0.03)}" y="${n(headBottom + ruleGap)}" width="${n(unit * 0.06)}" height="${n(Math.max(1.5, unit * 0.004))}" fill="${look.buttonFill}"/>`
    : "";
  const subBaseline = headBottom + ruleGap * 2 + subSize * 0.8;

  // The caller's mark, very faint and very large behind the type, centred. No mark, nothing behind the type.
  const artSize = Math.min(W, H) * (small ? 0.9 : 1.02);
  const art = mark ? placeMark(mark, look.graphic, look.bg, cx - artSize / 2, (frameTop + frameBottom) / 2 - artSize / 2, artSize, look.graphicOpacity) : "";
  const btn = button(copy.cta, cx, btnY, btnH, look, faces, "middle", box);
  return {
    layout: wide ? "frame-wide" : tall ? "frame-tall" : "frame-square",
    truncated: fit.truncated,
    body: [
      art,
      frame,
      lockup(input, mark, look, faces, cx, brandY, brandH, box, "middle"),
      drawLines(fit.lines, cx, headBaseline, fit.size, leading, faces.heading, look.fg, "middle"),
      rule,
      subLines.length ? drawLines(subLines, cx, subBaseline, subSize, 1.4, faces.body, look.fg, "middle", muted) : "",
      showProof ? setLine(copy.proof as string, proofSize, faces.body).draw(cx, btnY - proofSize * 1.1, look.fg, "middle", muted) : "",
      btn.svg,
      showUrl ? setLine(copy.url as string, footSize, faces.body).draw(cx, btnY + btnH + footSize * 1.55, look.fg, "middle", muted) : "",
    ].join(""),
  };
}

function render(format: CreativeFormat, input: Input, brand: Brand, mark: Mark, look: Look, copy: Copy, alt: string): { svg: string; layout: string; truncated: boolean } {
  const spec = FORMAT_SPECS[format];
  const { width: W, height: H } = spec;
  const faces: Faces = {
    heading: { family: brand.font.headingFamily, stack: brand.font.heading, role: "heading", weight: 700 },
    body: { family: brand.font.bodyFamily, stack: brand.font.body, role: "body", weight: 500 },
  };
  const drawn =
    format === "display_leaderboard"
      ? leaderboard(spec, input, mark, look, faces, copy)
      : look.style === "frame"
        ? framed(spec, input, mark, look, faces, copy)
        : poster(spec, input, mark, look, faces, copy);
  // Display networks require a visible edge when an ad's background matches the page.
  const border = W < 800 && H < 700 ? `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" fill="none" stroke="${look.fg}" stroke-opacity="0.35"/>` : "";
  return {
    layout: drawn.layout,
    truncated: drawn.truncated,
    // The type is outlines, so the words live in <desc> for screen readers and search.
    svg: svgDoc(W, H, `<desc>${escapeXml(alt)}</desc><rect width="${W}" height="${H}" fill="${look.bg}"/>${drawn.body}${border}`, `${input.product}: ${copy.headline}`),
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
  const look = lookFor(input, brand);
  const { mark, note: markNote } = readMark(input, brand);
  const textContrast = Math.round(contrastRatio(look.fg, look.bg) * 100) / 100;
  const buttonContrast = Math.round(contrastRatio(look.buttonText, look.buttonFill) * 100) / 100;
  const alt = [`${input.product}: ${headline}`, subhead, copy.proof, `Button: ${input.cta}`, copy.url].filter(Boolean).join(". ");

  const creatives: Creative[] = input.formats.map((format) => {
    const spec = FORMAT_SPECS[format];
    const drawn = render(format, input, brand, mark, look, copy, alt);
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
      "Ad platforms take PNG or JPG: rasterise each SVG at its width×height (resvg, Sharp or a headless browser). The type is already outlines, so no fonts need to be installed.",
      copy.proof
        ? "The proof line is printed exactly as supplied; keep it truthful and current."
        : "No proof line was supplied, so none is printed. Never add numbers, logos or quotes the user did not give you.",
      "Headline variants are built only from the supplied headline, benefit and audience. Test two at a time; keep the image and CTA fixed while you do.",
      markNote,
    ],
    next: [
      "Show the user the creatives and the headline variants before uploading anything.",
      "Write each `svg` to `file_name`, rasterise to PNG, and upload with `copy.alt_text` as the alt text.",
      mark
        ? "Keep sending the same `mark_svg` with every make_creatives call, so each new size carries the same mark."
        : "To put the brand's mark on these, draw it from design_logo's brief, get it through the review, then call make_creatives again with it in `mark_svg`.",
    ],
  };
}
