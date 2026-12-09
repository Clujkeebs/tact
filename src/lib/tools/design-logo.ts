import type { z } from "zod";
import { contrastRatio, ensureUiContrast, adjustForContrast } from "../wcag";
import { pickColors } from "./pick-colors";
import { pickFonts } from "./pick-fonts";
import { PickColorsInput, PickFontsInput } from "./schemas";
import type { DesignLogoInput, DesignLogoOutput } from "./schemas-brand";
import { drawMonogram, drawSymbol, SYMBOLS, type SymbolName } from "./logo-symbols";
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

function rankSymbols(input: Input): SymbolName[] {
  const text = `${input.industry ?? ""} ${input.vibe ?? ""}`.toLowerCase();
  return SYMBOLS.map((symbol) => ({
    name: symbol.name,
    score: symbol.keywords.filter((word) => text.includes(word)).length,
    tiebreak: hashString(`${symbol.name}:${input.brand.toLowerCase()}`),
  }))
    .sort((a, b) => b.score - a.score || a.tiebreak - b.tiebreak)
    .map((entry) => entry.name);
}

interface Plan {
  kind: Concept["kind"];
  symbol: Concept["symbol"];
}

function planConcepts(input: Input): Plan[] {
  const ranked = rankSymbols(input);
  const symbols: Plan[] = ranked.map((symbol) => ({ kind: "symbol", symbol }));
  const monogram: Plan = { kind: "monogram", symbol: "monogram" };
  const wordmark: Plan = { kind: "wordmark", symbol: "wordmark" };
  // `style` chooses which kind leads; the rest of the set stays varied so the
  // user still has real alternatives to compare.
  const order =
    input.style === "symbol"
      ? symbols
      : input.style === "monogram"
        ? [monogram, ...symbols]
        : input.style === "wordmark"
          ? [wordmark, ...symbols]
          : [symbols[0], monogram, symbols[1], wordmark, symbols[2]];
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

function markBody(plan: Plan, brand: string, primary: string, secondary: string, paper: string, fontStack: string): string {
  if (plan.symbol === "monogram") return drawMonogram(initials(brand), primary, paper, fontStack);
  if (plan.symbol === "wordmark") return drawMonogram(initials(brand).slice(0, 1), primary, paper, fontStack);
  return drawSymbol(plan.symbol as SymbolName, primary, secondary);
}

function wordText(brand: string, x: number, y: number, size: number, font: ReturnType<typeof fontFor>, fill: string, anchor = "start") {
  return `<text x="${n(x)}" y="${n(y)}" text-anchor="${anchor}" font-family="${escapeXml(font.stack)}" font-size="${n(size)}" font-weight="${font.weight}" letter-spacing="${n(font.letter_spacing_em * size)}" fill="${fill}">${escapeXml(brand)}</text>`;
}

function buildSvgs(input: Input, plan: Plan, colors: ReturnType<typeof colorsFor>, font: ReturnType<typeof fontFor>) {
  const { primary, secondary, ink, paper } = colors;
  const brand = input.brand;
  const mark = markBody(plan, brand, primary, secondary, paper, font.stack);
  const knockout = markBody(plan, brand, paper, paper, primary, font.stack);
  const monoMark = markBody(plan, brand, ink, ink, paper, font.stack);

  // Horizontal lockup: 64px mark, 16px gap, wordmark at cap height ~ mark.
  const size = 40;
  const wordWidth = textWidth(brand, size, font.letter_spacing_em);
  const pad = 16;
  const wordmarkOnly = plan.kind === "wordmark";
  const horizontalWidth = wordmarkOnly ? wordWidth + pad * 2 : 64 + 18 + wordWidth + pad * 2;
  const horizontal = svgDoc(
    horizontalWidth,
    64 + pad * 2,
    wordmarkOnly
      ? `${wordText(brand, pad, pad + 46, size + 4, font, ink)}<rect x="${n(pad)}" y="${n(pad + 54)}" width="${n(Math.min(wordWidth, 48))}" height="5" rx="2.5" fill="${primary}"/>`
      : `<g transform="translate(${pad} ${pad})">${mark}</g>${wordText(brand, pad + 64 + 18, pad + 46, size, font, ink)}`,
    `${brand} logo`,
  );

  const tagline = input.tagline?.trim();
  const stackedWidth = Math.max(160, wordWidth * 1.1 + pad * 2, tagline ? textWidth(tagline, 14) + pad * 2 : 0);
  const stackedHeight = 64 + 24 + 44 + (tagline ? 26 : 0) + pad * 2;
  const stacked = svgDoc(
    stackedWidth,
    stackedHeight,
    [
      `<g transform="translate(${n(stackedWidth / 2 - 32)} ${pad})">${mark}</g>`,
      wordText(brand, stackedWidth / 2, pad + 64 + 24 + 34, size, font, ink, "middle"),
      tagline
        ? `<text x="${n(stackedWidth / 2)}" y="${n(pad + 64 + 24 + 34 + 28)}" text-anchor="middle" font-family="${escapeXml(font.stack)}" font-size="14" fill="${ink}" opacity="0.72">${escapeXml(tagline)}</text>`
        : "",
    ].join(""),
    `${brand} logo, stacked`,
  );

  const markSvg = svgDoc(64, 64, mark, `${brand} mark`);
  // App icon and favicon: the mark knocked out of a primary tile, which keeps a
  // light-on-dark silhouette legible in browser tabs and on home screens.
  const tile = (size: number, radius: number, inset: number) =>
    svgDoc(
      size,
      size,
      `<rect width="${size}" height="${size}" rx="${radius}" fill="${primary}"/><g transform="translate(${n(inset)} ${n(inset)}) scale(${n((size - inset * 2) / 64)})">${
        plan.symbol === "monogram" || plan.symbol === "wordmark"
          ? `<text x="32" y="${n(32 + (initials(brand).length > 1 ? 26 : 34) * 0.36)}" text-anchor="middle" font-family="${escapeXml(font.stack)}" font-size="${initials(brand).length > 1 ? 26 : 34}" font-weight="700" fill="${paper}">${escapeXml(plan.symbol === "wordmark" ? initials(brand).slice(0, 1) : initials(brand))}</text>`
          : knockout
      }</g>`,
      `${brand} app icon`,
    );
  return {
    mark: markSvg,
    horizontal,
    stacked,
    app_icon: tile(512, 112, 96),
    favicon: tile(32, 7, 5),
    mono: svgDoc(64, 64, monoMark, `${brand} mark, one colour`),
  };
}

function conceptName(plan: Plan, brand: string): string {
  if (plan.kind === "monogram") return `${initials(brand)} monogram`;
  if (plan.kind === "wordmark") return `${brand} wordmark`;
  const symbol = plan.symbol;
  return `${symbol[0].toUpperCase()}${symbol.slice(1)} mark`;
}

function rationaleFor(plan: Plan, input: Input, colors: ReturnType<typeof colorsFor>, font: ReturnType<typeof fontFor>): string {
  const type = `${font.family} ${font.weight}`;
  if (plan.kind === "monogram") {
    return `Initials in a tile: the most compact option, strong as an app icon and avatar. Set in ${type} on ${colors.paletteName}.`;
  }
  if (plan.kind === "wordmark") {
    return `The name carries the brand, underlined by an accent rule — best when "${input.brand}" is short and distinctive. ${type}.`;
  }
  const spec = SYMBOLS.find((symbol) => symbol.name === plan.symbol);
  const matched = spec?.keywords.filter((word) => `${input.industry ?? ""} ${input.vibe ?? ""}`.toLowerCase().includes(word)) ?? [];
  return `${spec ? `${spec.meaning[0].toUpperCase()}${spec.meaning.slice(1)}` : "A geometric mark"}${
    matched.length > 0 ? `, chosen for ${matched.slice(0, 3).join(", ")}` : ""
  }. Paired with ${type} on ${colors.paletteName}.`;
}

export function designLogo(input: Input): Output {
  const colors = colorsFor(input);
  const font = fontFor(input);
  const markContrast = Math.round(contrastRatio(colors.primary, colors.paper) * 100) / 100;
  const inkContrast = Math.round(contrastRatio(colors.ink, colors.paper) * 100) / 100;

  const concepts: Concept[] = planConcepts(input).map((plan, index) => ({
    id: `${plan.kind}-${plan.symbol}-${index + 1}`,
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
        `Load ${font.family} (or convert the wordmark to outlines) so the name renders in the intended face.`,
      ],
      dont: [
        "Don't stretch, rotate or recolour the mark outside the palette.",
        "Don't place the full-colour mark on a background below 3:1 contrast.",
        "Don't add effects (shadows, gradients, outlines) to the mark.",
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
