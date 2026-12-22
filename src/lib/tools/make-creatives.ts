import type { z } from "zod";
import { adjustForContrast, contrastRatio } from "../wcag";
import { brandFonts, namedColour, PLAIN_BODY } from "./brand-type";
import { reviewMark, type ReviewedMark } from "./logo-review";
import { GlyphSheet, hasOutlines, outlineText } from "./logo-type";
import { pickColors } from "./pick-colors";
import { PickColorsInput } from "./schemas";
import type { CreativeFormat, MakeCreativesInput, MakeCreativesOutput } from "./schemas-brand";
import { escapeXml, hashString, n, svgDoc, textWidth } from "./svg";

type Input = z.infer<typeof MakeCreativesInput>;
type Output = z.infer<typeof MakeCreativesOutput>;
type Creative = Output["creatives"][number];

/**
 * make_creatives: social and ad creatives as SVG, one per placement.
 *
 * Each placement is composed for its own shape: a link preview is a wide
 * headline over a band of the brand colour, a story sets one word group per
 * line as large as the line allows, a leaderboard is one line between a name
 * and a button, a skyscraper stacks. All of them keep clear of the platform's
 * own buttons and crops.
 *
 * The headline is set whole, as sent, wherever it can be read. Only when it does
 * not fit is a complete shorter sentence of the user's own used, and the answer
 * marks it for review; a size nothing honest fits is left out. Proof is printed
 * only when the user supplied it.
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
  /** Advisory: past this many characters a headline still fits but reads slower in this placement. */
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

/** The user's own headline, as they punctuated it. */
const asSent = (value: string) => value.trim().replace(/\s+/g, " ");

/** Deterministic headline variants from the user's own words; nothing invented. */
function headlineVariants(input: Input): string[] {
  const variants: string[] = [];
  if (input.headline) variants.push(asSent(input.headline));
  if (input.benefit) {
    variants.push(sentence(input.benefit));
    if (input.audience) variants.push(`${sentence(input.benefit)}, for ${input.audience.trim()}`);
  }
  if (input.audience) variants.push(`${input.product} for ${input.audience.trim()}`);
  return [...new Set(variants)].slice(0, 4);
}

function rolesFor(input: Input, scheme: Input["scheme"]) {
  return pickColors(
    PickColorsInput.parse({
      brand: input.product,
      industry: input.industry,
      mood: input.vibe ?? DEFAULT_VIBE,
      base_color: input.base_color ?? namedColour(`${input.vibe ?? ""} ${input.industry ?? ""}`),
      scheme,
      count: 1,
    }),
  ).palettes[0].roles;
}

const hex = (value: string) => (value.startsWith("#") ? value : `#${value}`).toUpperCase();

function brandFor(input: Input) {
  const own = input.palette;
  const roles = own ? null : rolesFor(input, input.scheme);
  const background = own ? hex(own.background) : roles!.background;
  const accent = own ? hex(own.accent) : roles!.accent;
  const text = own ? hex(own.text) : roles!.text;
  const onAccent = own ? (own.accent_text ? hex(own.accent_text) : contrastRatio("#FFFFFF", accent) >= contrastRatio("#111111", accent) ? "#FFFFFF" : "#111111") : roles!.accentText;
  const pair = brandFonts({ vibe: input.vibe ?? DEFAULT_VIBE, industry: input.industry, use_case: "landing" });
  // A button label is read in a glance: not in a face with no outlines, and not in a display serif.
  const plain = !hasOutlines(pair.body.family, "body") || pair.body.family === "Instrument Serif";
  const headingFamily = input.fonts?.heading ?? pair.heading.family;
  const bodyFamily = input.fonts ? (input.fonts.body ?? input.fonts.heading) : plain ? PLAIN_BODY : pair.body.family;
  const stack = (family: string) => `'${family.replace(/['"\\]/g, "")}', sans-serif`;
  const url = (family: string) => encodeURIComponent(family).replace(/%20/g, "+");
  return {
    palette: {
      background,
      surface: own ? background : roles!.surface,
      // Creatives are seen small and fast: hold text to AAA where possible.
      text: adjustForContrast(text, background, 7).color,
      muted: own ? adjustForContrast(text, background, 4.5).color : adjustForContrast(roles!.textMuted, background, 4.5).color,
      accent,
      accent_text: adjustForContrast(onAccent, accent, 4.5).color,
    },
    font: {
      heading: input.fonts ? stack(headingFamily) : pair.heading.stack,
      body: input.fonts ? stack(bodyFamily) : plain ? stack(PLAIN_BODY) : pair.body.stack,
      google_fonts_url: input.fonts
        ? `https://fonts.googleapis.com/css2?${[...new Set([headingFamily, bodyFamily])].map((family) => `family=${url(family)}:wght@400;700`).join("&")}&display=swap`
        : pair.heading.google_fonts_url,
      headingFamily,
      bodyFamily,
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

type Anchor = "start" | "middle" | "end";

interface Line {
  width: number;
  draw: (x: number, baseline: number, fill: string, anchor?: Anchor, opacity?: number) => string;
}

/** The glyphs of the creative being drawn. One per render; measuring needs none. */
type Sheet = GlyphSheet | null;

/**
 * One line of text at `size` px. Set as outlines from the real font when the
 * typeface has them, so the creative looks the same in a browser, a viewer or a
 * rasteriser with no fonts installed; live <text> otherwise.
 */
function setLine(text: string, size: number, face: Face, sheet: Sheet = null): Line {
  const outline = outlineText(text, face.family, 0, face.role) ?? outlineText(text, face.family, 0, face.role === "body" ? "heading" : "body");
  if (outline) {
    const width = (outline.width * size) / 1000;
    return {
      width,
      draw: (x, baseline, fill, anchor = "start", opacity = 1) =>
        sheet ? sheet.place(outline, anchor === "middle" ? x - width / 2 : anchor === "end" ? x - width : x, baseline, size, fill, opacity) : "",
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

/** The same number of lines, broken so none is left with a single word while the others are full. */
function evenOut(text: string, size: number, face: Face, boxWidth: number, lines: string[]): string[] {
  if (lines.length < 2) return lines;
  let best = lines;
  for (let width = boxWidth * 0.96; width > boxWidth * 0.5; width -= boxWidth * 0.04) {
    const next = wrapTo(text, size, face, width);
    if (next.length > lines.length || next.some((line) => widthOf(line, size, face) > boxWidth)) break;
    best = next;
  }
  return best;
}

/** The largest size at which the text wraps into `maxLines` lines no wider than the box. */
function fitText(text: string, face: Face, boxWidth: number, maxSize: number, minSize: number, maxLines: number) {
  const step = Math.max(1, (maxSize - minSize) / 24);
  for (let size = maxSize; size >= minSize; size -= step) {
    const lines = wrapTo(text, size, face, boxWidth);
    if (lines.length <= maxLines && lines.every((line) => widthOf(line, size, face) <= boxWidth)) return { size, lines: evenOut(text, size, face, boxWidth, lines), truncated: false };
  }
  const lines = wrapTo(text, minSize, face, boxWidth);
  const kept = lines.slice(0, maxLines);
  if (lines.length > maxLines) kept[maxLines - 1] = `${kept[maxLines - 1].replace(/[.,;:!?]?$/, "")}…`;
  while (kept.length && widthOf(kept[kept.length - 1], minSize, face) > boxWidth && kept[kept.length - 1].length > 2) {
    kept[kept.length - 1] = `${kept[kept.length - 1].replace(/…$/, "").slice(0, -2)}…`;
  }
  return { size: minSize, lines: kept, truncated: true };
}

/* ------------------------------------------------------------------ look */

/**
 * Three ways to use the brand's colours, chosen from the vibe so a calm
 * wellness brand and a loud games shop do not get the same ad:
 *  - paper: the type on the background colour, with one solid area of the brand colour
 *  - flood: the brand colour covers the canvas and the type reverses out of it
 *  - quiet: the background colour alone, a hairline, and smaller type with more room
 */
type Style = "paper" | "flood" | "quiet";

const FLOOD_WORDS = ["playful", "bright", "friendly", "fun", "energetic", "vibrant", "loud", "youthful", "bold", "confident"];
const QUIET_WORDS = ["luxury", "premium", "elegant", "institutional", "trustworthy", "calm", "minimal", "refined", "classic", "serene"];

interface Look {
  style: Style;
  bg: string;
  fg: string;
  /** The solid area: its colour, and what is set on it. On a flood it is the reverse of the canvas. */
  block: string;
  onBlock: string;
}

function lookFor(input: Input, brand: Brand): Look {
  const vibe = (input.vibe ?? "").toLowerCase();
  const count = (words: string[]) => words.filter((entry) => vibe.includes(entry)).length;
  const flood = count(FLOOD_WORDS);
  const quiet = count(QUIET_WORDS);
  const p = brand.palette;
  const paper: Look = { style: "paper", bg: p.background, fg: p.text, block: p.accent, onBlock: p.accent_text };
  if (flood > quiet) {
    const reversed = adjustForContrast(p.accent_text, p.accent, 7);
    // Only flood when the type can reverse out of the brand colour at AAA.
    if (contrastRatio(reversed.color, p.accent) >= 7) return { style: "flood", bg: p.accent, fg: reversed.color, block: reversed.color, onBlock: p.accent };
  }
  return quiet > flood ? { ...paper, style: "quiet" } : paper;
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

interface Faces {
  heading: Face;
  body: Face;
}

interface Copy {
  headline: string;
  subhead: string | null;
  cta: string;
  proof: string | null;
  url: string | null;
}

/** Everything a layout needs to draw one placement. */
interface Stage {
  spec: FormatSpec;
  product: string;
  mark: Mark;
  look: Look;
  faces: Faces;
  copy: Copy;
  sheet: GlyphSheet;
  /** Draws the caller's picture into a rectangle; null when none was sent. */
  picture: ((x: number, y: number, width: number, height: number) => string) | null;
  /** Set by whatever draws the name or the mark, so the answer can check that one of them is there. */
  seen: { name: boolean; mark: boolean };
}

interface Drawn {
  body: string;
  layout: string;
  truncated: boolean;
  /** Headline size in px. */
  size: number;
}

const rect = (x: number, y: number, width: number, height: number, fill: string, extra = "") =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${n(height)}" fill="${fill}"${extra}/>`;

/** Cap height of most faces is near 0.7 em: the baseline that centres a line on `middle`. */
const centred = (middle: number, size: number) => middle + size * 0.35;

/** The brand: the caller's mark with the product name beside it, or the name alone. The name shrinks before it is cut. */
function brandLine(stage: Stage, x: number, middle: number, height: number, maxWidth: number, color: string, ground: string): string {
  const { mark, faces, product, sheet } = stage;
  const room = mark ? maxWidth - height * 1.34 : maxWidth;
  const fit = fitText(product, faces.heading, Math.max(10, room), height * 0.74, Math.max(9, height * 0.42), 1);
  const name = !mark || !fit.truncated ? setLine(fit.lines[0] ?? product, fit.size, faces.heading, sheet).draw(mark ? x + height * 1.34 : x, centred(middle, fit.size), color) : "";
  if (name) stage.seen.name = true;
  if (mark) stage.seen.mark = true;
  return `${mark ? placeMark(mark, color, ground, x, middle - height / 2, height) : ""}${name}`;
}

function button(stage: Stage, x: number, y: number, height: number, fill: string, color: string, options: { anchor?: "start" | "end"; maxWidth?: number; width?: number } = {}) {
  const { faces, copy, sheet } = stage;
  const max = options.width ?? options.maxWidth ?? Infinity;
  const pad = options.width ? height * 0.5 : height * 1.15;
  let size = height * 0.39;
  while (widthOf(copy.cta, size, faces.body) + pad > max && size > 7) size -= 0.5;
  const text = setLine(copy.cta, size, faces.body, sheet);
  const width = options.width ?? Math.min(max, Math.max(height * 2.2, text.width + pad));
  const left = options.anchor === "end" ? x - width : x;
  return { width, svg: `${rect(left, y, width, height, fill, ` rx="${n(Math.min(6, height * 0.08))}"`)}${text.draw(left + width / 2, centred(y + height / 2, size), color, "middle")}` };
}

const LEADING = 1.02;
const SUB_LEADING = 1.36;

interface Block {
  height: number;
  size: number;
  truncated: boolean;
  draw: (x: number, top: number, color: string) => string;
}

/** The headline with the line under it, as large as fits the box. The line under it goes first when room is short. */
function headlineBlock(stage: Stage, box: { width: number; height: number; max: number; min: number; lines: number; sub: number }): Block {
  const { faces, copy, sheet } = stage;
  const measure = (withSub: boolean) => {
    const sub = withSub && copy.subhead ? wrapTo(copy.subhead, box.sub, faces.body, box.width * 0.94) : [];
    let fit = fitText(copy.headline, faces.heading, box.width, box.max, box.min, box.lines);
    const total = () => fit.size * (0.74 + (fit.lines.length - 1) * LEADING) + (sub.length ? fit.size * 0.5 + box.sub * (0.76 + (sub.length - 1) * SUB_LEADING) : fit.size * 0.04);
    while (total() > box.height && fit.size > box.min) fit = fitText(copy.headline, faces.heading, box.width, Math.max(box.min, fit.size - 2), box.min, box.lines);
    return { sub, fit, height: total() };
  };
  const full = measure(true);
  const plain = full.sub.length ? measure(false) : full;
  // Keep the second line unless it costs the headline more than a third of its size.
  const chosen = full.height <= box.height && !full.fit.truncated && full.sub.length <= 3 && full.fit.size >= plain.fit.size * 0.66 ? full : plain;
  const { fit, sub } = chosen;
  return {
    height: chosen.height,
    size: fit.size,
    truncated: fit.truncated,
    draw: (x, top, color) => {
      const first = top + fit.size * 0.74;
      const below = first + (fit.lines.length - 1) * fit.size * LEADING + fit.size * 0.5 + box.sub * 0.76;
      return [
        ...fit.lines.map((text, index) => setLine(text, fit.size, faces.heading, sheet).draw(x, first + index * fit.size * LEADING, color)),
        ...sub.map((text, index) => setLine(text, box.sub, faces.body, sheet).draw(x, below + index * box.sub * SUB_LEADING, color, "start", 0.82)),
      ].join("");
    },
  };
}

/** The caller's mark as the picture, when there is no photograph: whole, on the solid area, never cropped by the edge. */
function markPanel(stage: Stage, x: number, y: number, width: number, height: number, color: string, ground: string): string {
  const size = Math.min(width, height) * 0.62;
  if (stage.mark) stage.seen.mark = true;
  return stage.mark ? placeMark(stage.mark, color, ground, x + (width - size) / 2, y + (height - size) / 2, size) : "";
}

/** The line under the headline, or the proof when there is none, in at most `max` lines. Left out rather than cut off mid-sentence. */
function support(stage: Stage, size: number, width: number, max: number): { lines: string[]; size: number } {
  for (const value of [stage.copy.subhead, stage.copy.proof]) {
    if (!value) continue;
    for (const scale of [1, 0.88, 0.78]) {
      const lines = wrapTo(value, size * scale, stage.faces.body, width);
      if (lines.length <= max && lines.every((line) => widthOf(line, size * scale, stage.faces.body) <= width)) return { lines, size: size * scale };
    }
  }
  return { lines: [], size };
}

/** The small line that shares the button's row: proof first, then the address. */
function besideButton(stage: Stage, x: number, middle: number, right: number, size: number, color: string): string {
  const { copy, faces, sheet } = stage;
  const url = copy.url ? setLine(copy.url, size, faces.body, sheet) : null;
  const urlFits = url && x + url.width <= right;
  const room = urlFits ? right - url.width - size * 1.5 - x : right - x;
  const proof = copy.proof ? fitText(copy.proof, faces.body, room, size, size * 0.8, 1) : null;
  return [
    proof && !proof.truncated ? setLine(proof.lines[0], proof.size, faces.body, sheet).draw(x, centred(middle, proof.size), color) : "",
    urlFits ? url.draw(right, centred(middle, size), color, "end") : "",
  ].join("");
}

/* --------------------------------------------------------------- layouts */

/**
 * Link previews and feed images, about two to one. The headline has the whole
 * width; the foot is a band of the brand colour holding the action. A picture,
 * or the caller's mark, takes the right side from edge to edge.
 */
function wide(stage: Stage): Drawn {
  const { spec, look, mark, picture } = stage;
  const { width: W, height: H, safe } = spec;
  const quiet = look.style === "quiet";
  const side = picture || mark ? W * (picture ? 0.42 : 0.34) : 0;
  const foot = H * 0.2;
  const right = W - side - (side ? safe.x * 0.6 : safe.x);
  const brandH = H * 0.082;
  const top = safe.y + brandH + H * 0.075;
  const bottom = H - foot - H * 0.07;
  const text = headlineBlock(stage, { width: right - safe.x, height: bottom - top, max: H * (quiet ? 0.145 : side ? 0.17 : 0.215), min: H * 0.07, lines: side ? 4 : 3, sub: H * 0.044 });
  const btnH = H * 0.1;
  const [band, onBand] = quiet ? [look.bg, look.fg] : [look.block, look.onBlock];
  const footMiddle = H - foot / 2;
  const btn = button(stage, safe.x, footMiddle - btnH / 2, btnH, quiet ? look.block : onBand, quiet ? look.onBlock : band, { maxWidth: (right - safe.x) * 0.5 });
  const panel = !side
    ? ""
    : picture
      ? picture(W - side, 0, side, H)
      : quiet
        ? `${rect(W - side, 0, side, H, look.block)}${markPanel(stage, W - side, 0, side, H, look.onBlock, look.block)}`
        : markPanel(stage, W - side - safe.x * 0.4, 0, side, H - foot, look.style === "flood" ? look.fg : look.block, look.bg);
  return {
    layout: `wide-${look.style}${picture ? "-picture" : mark ? "-mark" : ""}`,
    truncated: text.truncated,
    size: text.size,
    body: [
      brandLine(stage, safe.x, safe.y + brandH / 2, brandH, right - safe.x, look.fg, look.bg),
      // One or two short lines sit low, on the band, the way a poster is set; more than that fills the space anyway.
      text.draw(safe.x, Math.max(top, bottom - text.height), look.fg),
      quiet ? rect(safe.x, H - foot, right - safe.x, Math.max(1.5, H * 0.003), look.fg) : rect(0, H - foot, W, foot, band),
      panel,
      btn.svg,
      besideButton(stage, safe.x + btn.width + H * 0.05, footMiddle, right, H * 0.036, onBand),
    ].join(""),
  };
}

/** The feed square: the headline over a solid area that carries the rest, or over the picture. */
function square(stage: Stage): Drawn {
  const { spec, look, mark, picture } = stage;
  const { width: W, height: H, safe } = spec;
  const quiet = look.style === "quiet";
  const inner = W - safe.x * 2;
  const brandH = W * 0.058;
  const cut = H * (picture ? 0.5 : mark ? 0.58 : 0.66);
  const top = safe.y + brandH + W * 0.065;
  const btnH = W * 0.088;
  if (picture || mark) {
    // Picture above, words below: the crop is safe to a circle or a 4:5 preview either way.
    const art = H - cut;
    const start = art + W * 0.075;
    const btnY = H - safe.y - btnH;
    const text = headlineBlock(stage, { width: inner, height: btnY - W * 0.05 - start, max: W * (quiet ? 0.088 : 0.108), min: W * 0.05, lines: 3, sub: W * 0.034 });
    const btn = button(stage, safe.x, btnY, btnH, look.block, look.onBlock, { maxWidth: inner });
    const name = picture ? W * 0.045 : W * 0.05;
    return {
      layout: `square-${look.style}-${picture ? "picture" : "mark"}`,
      truncated: text.truncated,
      size: text.size,
      body: [
        picture ? picture(0, 0, W, art) : `${rect(0, 0, W, art, look.block)}${markPanel(stage, 0, 0, W, art, look.onBlock, look.block)}`,
        text.draw(safe.x, start, look.fg),
        btn.svg,
        setFit(stage, stage.product, W - safe.x, btnY + btnH / 2, name, inner - btn.width - W * 0.05, look.fg),
      ].join(""),
    };
  }
  const text = headlineBlock({ ...stage, copy: { ...stage.copy, subhead: null } }, { width: inner, height: cut - top - W * 0.055, max: W * (quiet ? 0.125 : 0.168), min: W * 0.06, lines: 4, sub: 0 });
  const [ground, on] = quiet ? [look.bg, look.fg] : [look.block, look.onBlock];
  const { lines: sub, size: subSize } = support(stage, W * 0.04, inner, 2);
  const btnY = H - safe.y - btnH;
  const btn = button(stage, safe.x, btnY, btnH, quiet ? look.block : on, quiet ? look.onBlock : ground, { maxWidth: inner });
  return {
    layout: `square-${look.style}`,
    truncated: text.truncated,
    size: text.size,
    body: [
      brandLine(stage, safe.x, safe.y + brandH / 2, brandH, inner, look.fg, look.bg),
      text.draw(safe.x, quiet ? top : Math.max(top, cut - W * 0.06 - text.height), look.fg),
      quiet ? rect(safe.x, cut, inner, 3, look.fg) : rect(0, cut, W, H - cut, ground),
      ...sub.map((line, index) => setLine(line, subSize, stage.faces.body, stage.sheet).draw(safe.x, cut + W * 0.085 + index * subSize * SUB_LEADING, on)),
      btn.svg,
      besideButton({ ...stage, copy: { ...stage.copy, proof: stage.copy.subhead ? stage.copy.proof : null } }, safe.x + btn.width + W * 0.04, btnY + btnH / 2, W - safe.x, W * 0.028, on),
    ].join(""),
  };
}

/** One line set to fit, ending at `right`. Left out when it cannot be read at that width. */
function setFit(stage: Stage, value: string, right: number, middle: number, size: number, width: number, color: string, face = stage.faces.heading): string {
  const fit = fitText(value, face, width, size, size * 0.6, 1);
  if (!fit.truncated && value === stage.product) stage.seen.name = true;
  return fit.truncated ? "" : setLine(fit.lines[0], fit.size, face, stage.sheet).draw(right, centred(middle, fit.size), color, "end");
}

/**
 * A headline as large as a tall column allows, every line at the same size. The
 * column sets the size: the most lines that fit, broken evenly.
 */
function column(stage: Stage, width: number, height: number, max: number, min: number): Block {
  const { faces, copy, sheet } = stage;
  const leading = 1;
  const tall = (size: number, lines: number) => size * (0.76 + (lines - 1) * leading + 0.2);
  let size = max;
  let lines = wrapTo(copy.headline, size, faces.heading, width);
  const fits = () => tall(size, lines.length) <= height && lines.every((line) => widthOf(line, size, faces.heading) <= width);
  while (!fits() && size > min) {
    size = Math.max(min, size * 0.96);
    lines = wrapTo(copy.headline, size, faces.heading, width);
  }
  const truncated = !fits();
  if (!truncated) lines = evenOut(copy.headline, size, faces.heading, width, lines);
  return {
    height: tall(size, lines.length),
    size,
    truncated,
    draw: (x, top, color) => lines.map((text, index) => setLine(text, size, faces.heading, sheet).draw(x, top + size * (0.76 + index * leading), color)).join(""),
  };
}

/** Stories and reels. The type is stacked to the full width between the two areas the app covers. */
function story(stage: Stage): Drawn {
  const { spec, look, mark, picture, copy, faces, sheet } = stage;
  const { width: W, height: H, safe } = spec;
  const quiet = look.style === "quiet";
  const inner = W - safe.x * 2;
  const top = safe.y;
  const floor = H - 350;
  const brandH = 74;
  const btnH = 128;
  const { lines: sub, size: subSize } = support(stage, 46, inner, 3);
  const footText = sub.length ? sub.length * subSize * SUB_LEADING + 34 : 0;
  const cut = floor - btnH - footText - 70;
  const art = picture || mark ? H * 0.4 : 0;
  const start = art ? art + 76 : top + brandH + 90;
  const text = column(stage, inner, cut - start - 60, quiet ? 150 : 210, 60);
  const [ground, on] = quiet ? [look.bg, look.fg] : [look.block, look.onBlock];
  const btn = button(stage, safe.x, floor - btnH, btnH, quiet ? look.block : on, quiet ? look.onBlock : ground, { width: inner });
  return {
    layout: `story-${look.style}${picture ? "-picture" : mark ? "-mark" : ""}`,
    truncated: text.truncated,
    size: text.size,
    body: [
      picture ? picture(0, 0, W, art) : art ? `${rect(0, 0, W, art, look.block)}${markPanel(stage, 0, top - 60, W, art - top + 60, look.onBlock, look.block)}` : brandLine(stage, safe.x, top + brandH / 2, brandH, inner, look.fg, look.bg),
      text.draw(safe.x, art ? start : Math.max(start, cut - 70 - text.height), look.fg),
      quiet ? rect(safe.x, cut, inner, 3, look.fg) : rect(0, cut, W, H - cut, ground),
      ...sub.map((line, index) => setLine(line, subSize, faces.body, sheet).draw(safe.x, cut + 84 + index * subSize * SUB_LEADING, on)),
      btn.svg,
      art || copy.url ? setFit(stage, art ? stage.product : (copy.url as string), W - safe.x, floor + 46, 38, inner, on, art ? faces.heading : faces.body) : "",
    ].join(""),
  };
}

/** 728 by 90: the name on the brand colour, one line, one button. */
function leaderboard(stage: Stage): Drawn {
  const { spec, look, mark, product, faces, copy, sheet, picture } = stage;
  const { width: W, height: H, safe } = spec;
  const nameFit = fitText(product, faces.heading, 128, 23, 12, 2);
  const nameWidth = mark ? 0 : Math.max(...nameFit.lines.map((line) => widthOf(line, nameFit.size, faces.heading)));
  const lead = picture ? 132 : mark ? H : Math.max(H, nameWidth + 36);
  const btn = button(stage, W - safe.x - 4, (H - 42) / 2, 42, look.block, look.onBlock, { anchor: "end", maxWidth: 190 });
  const left = lead + 22;
  // Beside a picture or a mark the name needs its own line, over the headline.
  const named = Boolean(picture || mark);
  const room = W - safe.x - 4 - btn.width - 22 - left;
  const fit = fitText(copy.headline, faces.heading, room, named ? 24 : 34, 13, 2);
  const centre = named ? H / 2 + 11 : H / 2;
  const lines = (items: string[], size: number, middle = H / 2) => items.map((_, index) => middle + size * 0.35 + (index - (items.length - 1) / 2) * size * 1.06);
  if (!named) stage.seen.name = true;
  return {
    layout: `leaderboard-${look.style}`,
    truncated: fit.truncated,
    size: fit.size,
    body: [
      picture ? picture(0, 0, lead, H) : rect(0, 0, lead, H, look.block),
      picture ? "" : mark ? markPanel(stage, 0, 0, lead, H, look.onBlock, look.block) : nameFit.lines.map((line, index) => setLine(line, nameFit.size, faces.heading, sheet).draw(18, lines(nameFit.lines, nameFit.size)[index], look.onBlock)).join(""),
      named ? brandLine({ ...stage, mark: null }, left, 18, 18, room, look.fg, look.bg) : "",
      fit.lines.map((line, index) => setLine(line, fit.size, faces.heading, sheet).draw(left, lines(fit.lines, fit.size, centre)[index], look.fg)).join(""),
      btn.svg,
    ].join(""),
  };
}

/** 300 by 250: the headline, then a full-width bar that is the button. */
function mrec(stage: Stage): Drawn {
  const { spec, look, picture } = stage;
  const { width: W, height: H, safe } = spec;
  const bar = picture ? 46 : 52;
  const art = picture ? 82 : 0;
  const brandH = art ? 17 : 20;
  const brandY = art ? art + 17 : safe.y + brandH / 2;
  const top = brandY + brandH / 2 + (art ? 8 : 12);
  const text = headlineBlock(
    { ...stage, copy: { ...stage.copy, subhead: art ? null : stage.copy.subhead } },
    { width: W - safe.x * 2, height: H - bar - 12 - top, max: look.style === "quiet" ? 34 : 44, min: 15, lines: 4, sub: 13.5 },
  );
  return {
    layout: `rectangle-${look.style}`,
    truncated: text.truncated,
    size: text.size,
    body: [
      picture ? picture(0, 0, W, art) : "",
      brandLine(stage, safe.x, brandY, brandH, W - safe.x * 2, look.fg, look.bg),
      text.draw(safe.x, top + (art ? 0 : 2), look.fg),
      ctaBar(stage, 0, H - bar, W, bar),
    ].join(""),
  };
}

/** A button the full width of a small ad, its label where the headline starts. */
function ctaBar(stage: Stage, x: number, y: number, width: number, height: number): string {
  const { look, copy, faces, sheet } = stage;
  const pad = width < 200 ? 12 : 16;
  const fit = fitText(copy.cta, faces.body, width - pad * 2, 18, 10, 1);
  const middle = y + height / 2;
  return `${rect(x, y, width, height, look.block)}${setLine(fit.lines[0], fit.size, faces.body, sheet).draw(x + pad, centred(middle, fit.size), look.onBlock)}`;
}

/** 160 by 600: name, the headline down the column, then the line under them on the brand colour. */
function skyscraper(stage: Stage): Drawn {
  const { spec, look, mark, picture, faces, sheet } = stage;
  const { width: W, height: H, safe } = spec;
  const inner = W - safe.x * 2;
  const bar = 52;
  const art = picture ? 160 : mark ? 130 : 0;
  const quiet = look.style === "quiet";
  const [ground, on] = quiet ? [look.bg, look.fg] : [look.block, look.onBlock];
  const { lines: sub, size: subSize } = support(stage, 15, inner, 6);
  const lowest = H - bar - (sub.length ? sub.length * subSize * 1.32 + 40 : 0);
  const start = art ? art + 54 : safe.y + 56;
  const text = column(stage, inner, lowest - start - 24, quiet ? 34 : 46, 15);
  // The solid area comes up to meet a short headline, so the space is colour and not a hole.
  const cut = quiet && !sub.length ? lowest : Math.min(lowest, start + text.height + 32);
  return {
    layout: `skyscraper-${look.style}`,
    truncated: text.truncated,
    size: text.size,
    body: [
      picture ? picture(0, 0, W, art) : mark ? `${rect(0, 0, W, art, look.block)}${markPanel(stage, 0, 0, W, art, look.onBlock, look.block)}` : "",
      brandLine(art ? { ...stage, mark: null } : stage, safe.x, art ? art + 25 : safe.y + 11, 22, inner, look.fg, look.bg),
      text.draw(safe.x, start, look.fg),
      quiet ? "" : rect(0, cut, W, H - cut, ground),
      quiet && sub.length ? rect(safe.x, cut, inner, 1, look.fg) : "",
      ...sub.map((line, index) => setLine(line, subSize, faces.body, sheet).draw(safe.x, cut + 28 + index * subSize * 1.32, on)),
      quiet ? ctaBar(stage, 0, H - bar, W, bar) : button(stage, safe.x, H - safe.x - 40, 40, on, ground, { width: inner }).svg,
    ].join(""),
  };
}

const LAYOUTS: Partial<Record<CreativeFormat, (stage: Stage) => Drawn>> = {
  instagram_square: square,
  instagram_story: story,
  display_mrec: mrec,
  display_leaderboard: leaderboard,
  display_skyscraper: skyscraper,
};

const FOCUS = { center: "xMidYMid", top: "xMidYMin", bottom: "xMidYMax", left: "xMinYMid", right: "xMaxYMid" } as const;

function render(format: CreativeFormat, input: Input, brand: Brand, mark: Mark, look: Look, copy: Copy, alt: string): { svg: string; layout: string; truncated: boolean; size: number; branded: boolean; brandDetail: string } {
  const spec = FORMAT_SPECS[format];
  const { width: W, height: H } = spec;
  const sheet = new GlyphSheet(`g${hashString(`${format}${input.product}${copy.headline}`).toString(36).slice(0, 4)}-`);
  const image = input.image;
  const seen = { name: false, mark: false };
  const stage: Stage = {
    seen,
    spec,
    product: input.product,
    mark,
    look,
    copy,
    sheet,
    faces: {
      heading: { family: brand.font.headingFamily, stack: brand.font.heading, role: "heading", weight: 700 },
      body: { family: brand.font.bodyFamily, stack: brand.font.body, role: "body", weight: 500 },
    },
    picture: image
      ? (x, y, width, height) => `<image href="${escapeXml(image.url)}" x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${n(height)}" preserveAspectRatio="${FOCUS[image.focus]} slice"/>`
      : null,
  };
  const drawn = (LAYOUTS[format] ?? wide)(stage);
  // Display networks require a visible edge when an ad's background matches the page.
  const border = W < 800 && H < 700 ? `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" fill="none" stroke="${look.fg}" stroke-opacity="0.35"/>` : "";
  return {
    layout: drawn.layout,
    truncated: drawn.truncated,
    size: drawn.size,
    branded: seen.name || seen.mark,
    brandDetail: seen.name && seen.mark ? "Name and mark are both on it." : seen.name ? "The name is on it." : seen.mark ? "The mark is on it; the name is too long for this size." : "Neither the name nor a mark fits. Send a shorter product name.",
    // The type is outlines, so the words live in <desc> for screen readers and search.
    svg: svgDoc(W, H, `<desc>${escapeXml(alt)}</desc>${sheet.defs()}${rect(0, 0, W, H, look.bg)}${drawn.body}${border}`, `${input.product}: ${copy.headline}`),
  };
}

/* -------------------------------------------------------------- headline */

/**
 * Complete headlines in the user's own words, best first: theirs whole, then its
 * first sentence when it holds more than one, then the benefit whole. A sentence
 * is never cut at a comma or a "before": what is left says something else.
 */
function headlineOptions(headline: string, input: Input): string[] {
  const first = /^(.+?[.!?])\s+\S/.exec(headline)?.[1];
  return [...new Set([headline, ...(first && first.split(/\s+/).length > 2 ? [first] : []), ...(input.benefit ? [sentence(input.benefit)] : [])])];
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "creative";
}

/** About fifteen thousand tokens of drawing. Past this an agent cannot read the answer it asked for. */
const MAX_SVG_CHARS = 60_000;

export function makeCreatives(input: Input): Output {
  const brand = brandFor(input);
  const variants = headlineVariants(input);
  const headline = variants[0];
  const subhead = input.headline && input.benefit ? sentence(input.benefit) : null;
  const look = lookFor(input, brand);
  const { mark, note: markNote } = readMark(input, brand);
  const textContrast = Math.round(contrastRatio(look.fg, look.bg) * 100) / 100;
  const buttonContrast = Math.round(contrastRatio(look.onBlock, look.block) * 100) / 100;

  const creatives: Creative[] = [];
  const leftOut: CreativeFormat[] = [];
  const tooLong: CreativeFormat[] = [];
  let used = 0;
  for (const format of new Set(input.formats)) {
    const spec = FORMAT_SPECS[format];
    const draw = (text: string) => {
      const copy: Copy = {
        headline: text,
        // A shortened headline may have borrowed the benefit; do not say it twice.
        subhead: subhead && subhead.toLowerCase() !== text.toLowerCase() ? subhead : null,
        cta: input.cta,
        proof: input.proof?.trim() || null,
        url: input.url?.trim() || null,
      };
      const alt = [`${input.product}: ${text}`, copy.subhead, copy.proof, `Button: ${input.cta}`, copy.url].filter(Boolean).join(". ");
      return render(format, input, brand, mark, look, copy, alt);
    };
    const options = headlineOptions(headline, input).map((text) => ({ text, drawn: draw(text) }));
    const chosen = options.find((option) => !option.drawn.truncated);
    if (!chosen) {
      tooLong.push(format);
      continue;
    }
    const { text, drawn } = chosen;
    if (creatives.length > 0 && used + drawn.svg.length > MAX_SVG_CHARS) {
      leftOut.push(format);
      continue;
    }
    used += drawn.svg.length;
    creatives.push({
      format,
      platform: spec.platform,
      width: spec.width,
      height: spec.height,
      layout: drawn.layout,
      file_name: `${slug(input.product)}-${format}-${spec.width}x${spec.height}.svg`,
      svg: drawn.svg,
      safe_zone: spec.safeNote,
      headline: text,
      checks: [
        { rule: "Text contrast ≥ 7:1", ok: textContrast >= 7, detail: `${textContrast}:1 headline on background` },
        { rule: "Button contrast ≥ 4.5:1", ok: buttonContrast >= 4.5, detail: `${buttonContrast}:1 label on button` },
        {
          rule: "Your headline, whole",
          ok: text === headline,
          detail: text === headline ? "As sent." : `Needs your review. "${headline}" does not fit here, so this says "${text}" instead.`,
        },
        {
          rule: `Headline ≤ ${spec.headlineLimit} characters`,
          ok: text.length <= spec.headlineLimit,
          detail: `${text.length} characters${text.length > spec.headlineLimit ? `. It is set whole and fits, but under ${spec.headlineLimit} reads faster in this placement.` : ""}`,
        },
        { rule: "Headline fits without truncation", ok: true, detail: `Set at ${Math.round(drawn.size)}px.` },
        { rule: "Brand is visible", ok: drawn.branded, detail: drawn.brandDetail },
      ],
    });
  }

  const live = [brand.font.headingFamily, brand.font.bodyFamily].filter((family) => !hasOutlines(family, "heading") && !hasOutlines(family, "body"));
  const shortened = creatives.filter((creative) => creative.headline !== headline);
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
    left_out: leftOut,
    needs_headline: tooLong,
    notes: [
      live.length
        ? `Tact has no outlines for ${[...new Set(live)].join(" or ")}, so that text is live: rasterise each SVG in a browser with the font loaded from \`brand.font.google_fonts_url\`.`
        : "Ad platforms take PNG or JPG: rasterise each SVG at its width and height (resvg, Sharp or a headless browser). The type is already outlines, so no fonts need to be installed.",
      ...(tooLong.length ? [`${tooLong.join(", ")} ${tooLong.length === 1 ? "is" : "are"} not drawn: the headline cannot be set there at a size anyone could read. Ask the user for a shorter headline, or shorter words, and call again with only ${tooLong.length === 1 ? "that" : "those"} in \`formats\`. Tact will not cut their sentence.`] : []),
      ...(leftOut.length ? [`${leftOut.join(", ")} ${leftOut.length === 1 ? "was" : "were"} left out to keep this answer short enough to read. Call again with only ${leftOut.length === 1 ? "that" : "those"} in \`formats\` and everything else the same.`] : []),
      ...(shortened.length
        ? [`The whole headline does not fit ${shortened.map((creative) => creative.format).join(", ")}, so each uses another complete sentence of yours, in its \`headline\`. Show the user, and send a shorter \`headline\` for those sizes if they would say it differently.`]
        : []),
      ...(input.image ? ["The picture is linked, not embedded. Rasterise in a browser, or replace the link with a base64 copy first: resvg and ad platforms will not fetch it."] : []),
      ...(input.palette && brand.palette.text !== hex(input.palette.text) ? [`Your text colour was changed to ${brand.palette.text}: the one sent is under 7:1 on that background.`] : []),
      input.proof?.trim()
        ? "The proof line is printed exactly as supplied; keep it truthful and current."
        : "No proof line was supplied, so none is printed. Never add numbers, logos or quotes the user did not give you.",
      "Headline variants are built only from the supplied headline, benefit and audience. Test two at a time; keep the image and CTA fixed while you do.",
      markNote,
    ],
    next: [
      ...(input.palette && input.fonts ? [] : ["If the brand has a site, call again with its own `palette` and `fonts`: these were chosen from the vibe, so they will not match it."]),
      "Show the user the creatives and the headline variants before uploading anything.",
      "Write each `svg` to `file_name`, rasterise to PNG, and upload with `copy.alt_text` as the alt text.",
      mark
        ? "Keep sending the same `mark_svg` with every make_creatives call, so each new size carries the same mark."
        : "To put the brand's mark on these, draw it from design_logo's brief, get it through the review, then call make_creatives again with it in `mark_svg`.",
    ],
  };
}
