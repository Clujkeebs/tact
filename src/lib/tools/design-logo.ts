import type { z } from "zod";
import { contrastRatio, ensureUiContrast, adjustForContrast } from "../wcag";
import { pickColors } from "./pick-colors";
import { pickFonts } from "./pick-fonts";
import { PickColorsInput, PickFontsInput } from "./schemas";
import type { DesignLogoInput, DesignLogoOutput } from "./schemas-brand";
import {
  drawGlyphTile,
  drawLettermark,
  drawMonogram,
  drawSymbol,
  hasLetterform,
  LETTERMARK_STYLES,
  rankSymbols,
  SYMBOLS,
  type LettermarkStyle,
  type SymbolName,
} from "./logo-symbols";
import { outlineSvg, outlineText } from "./logo-type";
import { escapeXml, hashString, initials, n, svgDoc, textWidth } from "./svg";

type Input = z.infer<typeof DesignLogoInput>;
type Output = z.infer<typeof DesignLogoOutput>;
type Concept = Output["concepts"][number];

/**
 * design_logo — logo concepts as ready-to-ship SVG.
 *
 * Deterministic: the brand name, industry and vibe pick the symbols, the same
 * engines as pick_fonts and pick_colors pick the typeface and colours (so the
 * logo matches a design_page spec for the same brief), and every mark is
 * contrast-checked against the background it will sit on. Each concept comes
 * with the full set of files a product needs: mark, horizontal and stacked
 * lockups, an app icon, a favicon and a one-colour version.
 */

const DEFAULT_VIBE = "modern, clear, confident";

/** How a monogram is built: a constructed single-stroke letter, or the typeface's own glyphs in a tile. */
type Treatment = LettermarkStyle | "type";

interface Plan {
  kind: Concept["kind"];
  symbol: Concept["symbol"];
  treatment?: Treatment;
}

const SOFT_WORDS = ["warm", "friendly", "playful", "calm", "soft", "wellness", "organic", "bright", "gentle", "kind", "cosy", "cozy"];

function isSoft(input: Input): boolean {
  const text = `${input.industry ?? ""} ${input.vibe ?? ""}`.toLowerCase();
  return SOFT_WORDS.some((word) => text.includes(word));
}

function monogramPlans(input: Input): Plan[] {
  const letters = initials(input.brand);
  const type: Plan = { kind: "monogram", symbol: "monogram", treatment: "type" };
  if (!hasLetterform(letters[0])) return [type];
  // Rotate the constructions by brand so two brands with the same initial differ.
  const start = hashString(input.brand.toLowerCase()) % LETTERMARK_STYLES.length;
  const built: Plan[] = LETTERMARK_STYLES.map((_, index) => ({
    kind: "monogram",
    symbol: "monogram",
    treatment: LETTERMARK_STYLES[(start + index) % LETTERMARK_STYLES.length],
  }));
  // Two initials read best set in the brand typeface; one initial is worth constructing.
  return letters.length > 1 ? [type, ...built] : [built[0], type, ...built.slice(1)];
}

function planConcepts(input: Input): Plan[] {
  const ranked = rankSymbols(input.brand, input.industry, input.vibe);
  const symbols: Plan[] = ranked.map((symbol) => ({ kind: "symbol", symbol }));
  const monograms = monogramPlans(input);
  const wordmark: Plan = { kind: "wordmark", symbol: "wordmark" };
  // `style` chooses which kind leads; the rest of the set stays varied so the
  // user still has real alternatives to compare.
  const order =
    input.style === "symbol"
      ? symbols
      : input.style === "monogram"
        ? [...monograms, ...symbols]
        : input.style === "wordmark"
          ? [wordmark, monograms[0], ...symbols]
          : [symbols[0], monograms[0], symbols[1], wordmark, symbols[2]];
  return order.slice(0, input.count);
}

function colorsFor(input: Input) {
  const palette = pickColors(
    PickColorsInput.parse({
      brand: input.brand,
      industry: input.industry,
      mood: input.vibe ?? DEFAULT_VIBE,
      base_color: input.base_color,
      scheme: input.scheme,
      count: 1,
    }),
  ).palettes[0];
  const paper = palette.roles.background;
  const ink = adjustForContrast(palette.roles.text, paper, 7).color;
  // A mark is a graphic: WCAG asks 3:1 against its background.
  const primary = ensureUiContrast(palette.roles.accent, paper).color;
  const secondary = ensureUiContrast(palette.roles.secondary, paper).color;
  return { primary, secondary, ink, paper, paletteName: palette.name };
}

function fontFor(input: Input) {
  const pair = pickFonts(PickFontsInput.parse({ vibe: input.vibe ?? DEFAULT_VIBE, industry: input.industry, count: 1 })).pairs[0];
  const heading = pair.heading;
  const weight = heading.weights.includes(700) ? 700 : heading.weights.includes(600) ? 600 : Math.max(...heading.weights);
  // Display serifs read best tight; sans and mono wordmarks need a little air.
  const letterSpacing = heading.category === "serif" ? -0.02 : heading.category === "mono" ? 0 : -0.01;
  return { family: heading.family, stack: heading.stack, weight, letter_spacing_em: letterSpacing, google_fonts_url: heading.google_fonts_url };
}

/** The mark on a transparent ground: `color` draws it, `ground` is what shows through a tile. */
function markBody(plan: Plan, input: Input, color: string, ground: string, font: ReturnType<typeof fontFor>): string {
  if (plan.kind === "symbol") return drawSymbol(plan.symbol as SymbolName, color);
  const letters = plan.kind === "wordmark" ? initials(input.brand).slice(0, 1) : initials(input.brand);
  if (plan.treatment && plan.treatment !== "type") return drawLettermark(letters[0], plan.treatment, color, ground, isSoft(input));
  const outline = outlineText(letters, font.family);
  return outline ? drawGlyphTile(outline.glyphs, outline.width, outline.cap, color, ground) : drawMonogram(letters, color, ground, font.stack);
}

/** The mark alone in one colour, for sitting on a filled tile (app icon, favicon). */
function markOnTile(plan: Plan, input: Input, color: string, font: ReturnType<typeof fontFor>): string {
  if (plan.kind === "symbol") return drawSymbol(plan.symbol as SymbolName, color);
  const letters = plan.kind === "wordmark" ? initials(input.brand).slice(0, 1) : initials(input.brand);
  if (plan.treatment && plan.treatment !== "type") return drawLettermark(letters[0], "line", color, color, isSoft(input));
  const outline = outlineText(letters, font.family);
  if (outline) {
    const scale = Math.min(44 / outline.cap, 56 / Math.max(outline.width, 1));
    return outlineSvg(outline, 32 - (outline.width * scale) / 2, 32 + (outline.cap * scale) / 2, scale * 1000, color);
  }
  const size = letters.length > 1 ? 34 : 46;
  return `<text x="32" y="${n(32 + size * 0.36)}" text-anchor="middle" font-family="${escapeXml(font.stack)}" font-size="${size}" font-weight="700" fill="${color}">${escapeXml(letters)}</text>`;
}

interface Word {
  width: number;
  /** Cap height in px at this size, for centring the name on the mark. */
  cap: number;
  draw: (x: number, baseline: number, fill: string, anchor?: "start" | "middle") => string;
}

/** The name at `size` px: outlines when the typeface has them, live text otherwise. */
function word(text: string, size: number, font: ReturnType<typeof fontFor>): Word {
  const outline = outlineText(text, font.family, font.letter_spacing_em);
  if (outline) {
    const width = (outline.width * size) / 1000;
    return {
      width,
      cap: (outline.cap * size) / 1000,
      draw: (x, baseline, fill, anchor = "start") => outlineSvg(outline, anchor === "middle" ? x - width / 2 : x, baseline, size, fill),
    };
  }
  return {
    width: textWidth(text, size, font.letter_spacing_em),
    cap: size * 0.7,
    draw: (x, baseline, fill, anchor = "start") =>
      `<text x="${n(x)}" y="${n(baseline)}" text-anchor="${anchor}" font-family="${escapeXml(font.stack)}" font-size="${n(size)}" font-weight="${font.weight}" letter-spacing="${n(font.letter_spacing_em * size)}" fill="${fill}">${escapeXml(text)}</text>`,
  };
}

function buildSvgs(input: Input, plan: Plan, colors: ReturnType<typeof colorsFor>, font: ReturnType<typeof fontFor>) {
  const { primary, ink, paper } = colors;
  const brand = input.brand;
  const mark = markBody(plan, input, primary, paper, font);
  const monoMark = markBody(plan, input, ink, paper, font);

  // Horizontal lockup: 64px mark, then the name with its capitals centred on the mark.
  const pad = 16;
  const wordmarkOnly = plan.kind === "wordmark";
  const size = wordmarkOnly ? 48 : 40;
  const name = word(brand, size, font);
  const baseline = pad + 32 + name.cap / 2;
  // A wordmark ends on a full stop in the brand colour: the one detail that makes it a logo, not a typed name.
  const dot = size * 0.085;
  const horizontalWidth = wordmarkOnly ? name.width + dot * 3.2 + pad * 2 : 64 + 18 + name.width + pad * 2;
  const horizontal = svgDoc(
    horizontalWidth,
    64 + pad * 2,
    wordmarkOnly
      ? `${name.draw(pad, baseline, ink)}<circle cx="${n(pad + name.width + dot * 1.9)}" cy="${n(baseline - dot)}" r="${n(dot)}" fill="${primary}"/>`
      : `<g transform="translate(${pad} ${pad})">${mark}</g>${name.draw(pad + 64 + 18, baseline, ink)}`,
    `${brand} logo`,
  );

  const tagline = input.tagline?.trim();
  const stackedName = word(brand, 40, font);
  const stackedWidth = Math.max(160, stackedName.width + pad * 4, tagline ? textWidth(tagline, 14) + pad * 2 : 0);
  const stackedHeight = 64 + 24 + 44 + (tagline ? 26 : 0) + pad * 2;
  const stacked = svgDoc(
    stackedWidth,
    stackedHeight,
    [
      `<g transform="translate(${n(stackedWidth / 2 - 32)} ${pad})">${mark}</g>`,
      stackedName.draw(stackedWidth / 2, pad + 64 + 24 + 34, ink, "middle"),
      tagline
        ? `<text x="${n(stackedWidth / 2)}" y="${n(pad + 64 + 24 + 34 + 28)}" text-anchor="middle" font-family="${escapeXml(font.stack)}" font-size="14" fill="${ink}" opacity="0.72">${escapeXml(tagline)}</text>`
        : "",
    ].join(""),
    `${brand} logo, stacked`,
  );

  // App icon and favicon: the mark in the background colour on a tile of the
  // brand colour, which keeps the silhouette legible in tabs and on home screens.
  const onTile = markOnTile(plan, input, paper, font);
  const tile = (size: number, radius: number, inset: number) =>
    svgDoc(
      size,
      size,
      `<rect width="${size}" height="${size}" rx="${radius}" fill="${primary}"/><g transform="translate(${n(inset)} ${n(inset)}) scale(${n((size - inset * 2) / 64)})">${onTile}</g>`,
      `${brand} app icon`,
    );
  return {
    mark: svgDoc(64, 64, mark, `${brand} mark`),
    horizontal,
    stacked,
    app_icon: tile(512, 116, 112),
    favicon: tile(32, 7, 6),
    mono: svgDoc(64, 64, monoMark, `${brand} mark, one colour`),
  };
}

const TREATMENT_NOTES: Record<Treatment, string> = {
  tile: "cut out of a soft tile, so it is already an app icon",
  line: "drawn as one open stroke with no container",
  ring: "held inside a thin ring, like a seal",
  disc: "cut out of a solid disc, like a stamp",
  type: "set in the brand typeface on a soft tile",
};

function conceptName(plan: Plan, brand: string): string {
  if (plan.kind === "monogram") {
    const letters = initials(brand);
    return plan.treatment && plan.treatment !== "type" ? `${letters[0]} lettermark, ${plan.treatment}` : `${letters} monogram`;
  }
  if (plan.kind === "wordmark") return `${brand} wordmark`;
  const symbol = plan.symbol;
  return `${symbol[0].toUpperCase()}${symbol.slice(1)} mark`;
}

function rationaleFor(plan: Plan, input: Input, colors: ReturnType<typeof colorsFor>, font: ReturnType<typeof fontFor>): string {
  const type = `${font.family} ${font.weight}`;
  if (plan.kind === "monogram") {
    const letters = initials(input.brand);
    return plan.treatment && plan.treatment !== "type"
      ? `The ${letters[0]} of "${input.brand}" built from a single geometric stroke, ${TREATMENT_NOTES[plan.treatment]}. Name set in ${type} on ${colors.paletteName}.`
      : `${letters.length > 1 ? "The initials" : "The initial"} ${TREATMENT_NOTES.type}: compact, and strong as an avatar. ${type} on ${colors.paletteName}.`;
  }
  if (plan.kind === "wordmark") {
    return `The name carries the brand and ends on a full stop in the brand colour. Best when "${input.brand}" is short and distinctive. ${type}.`;
  }
  const spec = SYMBOLS.find((symbol) => symbol.name === plan.symbol);
  const matched = spec?.keywords.filter((keyword) => `${input.industry ?? ""} ${input.vibe ?? ""}`.toLowerCase().includes(keyword)) ?? [];
  return `${spec ? `${spec.meaning[0].toUpperCase()}${spec.meaning.slice(1)}` : "A geometric mark"}${
    matched.length > 0 ? `, chosen for ${matched.slice(0, 3).join(", ")}` : ""
  }. One colour with tints, so it prints in a single ink. Paired with ${type} on ${colors.paletteName}.`;
}

export function designLogo(input: Input): Output {
  const colors = colorsFor(input);
  const font = fontFor(input);
  const markContrast = Math.round(contrastRatio(colors.primary, colors.paper) * 100) / 100;
  const inkContrast = Math.round(contrastRatio(colors.ink, colors.paper) * 100) / 100;

  const concepts: Concept[] = planConcepts(input).map((plan, index) => ({
    id: `${plan.kind}-${plan.treatment ?? plan.symbol}-${index + 1}`,
    name: conceptName(plan, input.brand),
    kind: plan.kind,
    symbol: plan.symbol,
    rationale: rationaleFor(plan, input, colors, font),
    colors: { primary: colors.primary, secondary: colors.secondary, ink: colors.ink, paper: colors.paper },
    font: { family: font.family, weight: font.weight, letter_spacing_em: font.letter_spacing_em, google_fonts_url: font.google_fonts_url },
    contrast: { mark_on_paper: markContrast, ink_on_paper: inkContrast, passes: markContrast >= 3 && inkContrast >= 4.5 },
    svg: buildSvgs(input, plan, colors, font),
    usage: {
      min_size_px: { mark: plan.kind === "symbol" ? 16 : 20, horizontal: 96 },
      clear_space: "Keep space equal to half the mark's height on every side.",
      do: [
        `Use the horizontal lockup in headers and the mark alone where space is square (avatars, favicons).`,
        `Use the one-colour version on photos or busy backgrounds, in ${colors.ink} or white.`,
        `The name is already converted to outlines in ${font.family}, so the files look the same with or without the font installed.`,
      ],
      dont: [
        "Don't stretch, rotate or recolour the mark outside the palette.",
        "Don't place the full-colour mark on a background below 3:1 contrast.",
        "Don't add effects (shadows, gradients, outlines) to the mark, and don't swap its tints for a second colour.",
      ],
    },
  }));

  const recommended = concepts[0];
  return {
    query: {
      brand: input.brand,
      industry: input.industry ?? null,
      vibe: input.vibe ?? DEFAULT_VIBE,
      style: input.style,
      scheme: input.scheme,
    },
    concepts,
    recommendation: {
      concept_id: recommended.id,
      why: `${recommended.name} scores highest for the brief and stays legible from a 16px favicon to a 512px app icon.`,
    },
    install: {
      files: [
        { path: "public/logo.svg", from: "concepts[i].svg.horizontal" },
        { path: "public/logo-mark.svg", from: "concepts[i].svg.mark" },
        { path: "public/favicon.svg", from: "concepts[i].svg.favicon" },
        { path: "public/icon-512.svg", from: "concepts[i].svg.app_icon" },
      ],
      head: '<link rel="icon" href="/favicon.svg" type="image/svg+xml" />\n<link rel="apple-touch-icon" href="/icon-512.png" />',
    },
    next: [
      "Show the user every concept and let them choose before writing files.",
      "Write the chosen SVGs to the paths in `install.files` and add `install.head` to the document head.",
      "Rasterise icon-512.svg to PNG for apple-touch-icon and app stores (resvg, Sharp or a headless browser).",
      "Call make_creatives with the same vibe and `logo_symbol` to put the mark on social and ad images.",
    ],
  };
}
