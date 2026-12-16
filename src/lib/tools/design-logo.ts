import type { z } from "zod";
import { contrastRatio, ensureUiContrast, adjustForContrast } from "../wcag";
import { pickColors } from "./pick-colors";
import { pickFonts } from "./pick-fonts";
import { PickColorsInput, PickFontsInput } from "./schemas";
import type { DesignLogoInput, DesignLogoOutput } from "./schemas-brand";
import { logoBrief } from "./logo-brief";
import { starterMarks } from "./logo-starters";
import { reviewMark, type ReviewedMark } from "./logo-review";
import { outlineSvg, outlineText } from "./logo-type";
import { escapeXml, n, svgDoc, textWidth } from "./svg";

type Input = z.infer<typeof DesignLogoInput>;
type Output = z.infer<typeof DesignLogoOutput>;
type Kit = NonNullable<Output["kit"]>;

/**
 * design_logo: starter logos, a brief, a review, and the files.
 *
 * The first call returns `starters`: three finished marks built from the brand
 * (a signed initial, a tile, a geometric mark), each passing every gate and
 * shown with the name beside it, so the user sees logos straight away. It also
 * returns `brief`: what is particular about the name, three directions, the
 * clichés to avoid, the construction rules and the gates, for an agent that
 * draws its own. The agent sends the chosen or redrawn mark as `mark_svg`; Tact checks it
 * (`review`) and packages it (`kit`): lockups with the name typeset and
 * outlined in the real typeface, an app icon, a favicon and a one-colour
 * version, all built around the agent's own mark.
 *
 * When no mark can be read from what was sent, the response is the brief and
 * the review with its fixes.
 *
 * Deterministic throughout: the same engines as pick_fonts and pick_colors
 * choose the typeface and colours, so the kit matches a design_page spec for
 * the same brief.
 */

const DEFAULT_VIBE = "modern, clear, confident";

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
  return { primary, secondary, ink, paper };
}

function fontFor(input: Input) {
  const pair = pickFonts(PickFontsInput.parse({ vibe: input.vibe ?? DEFAULT_VIBE, industry: input.industry, count: 1 })).pairs[0];
  const heading = pair.heading;
  const weight = heading.weights.includes(700) ? 700 : heading.weights.includes(600) ? 600 : Math.max(...heading.weights);
  // Display serifs read best tight; sans and mono names need a little air.
  const letterSpacing = heading.category === "serif" ? -0.02 : heading.category === "mono" ? 0 : -0.01;
  return { family: heading.family, stack: heading.stack, weight, letter_spacing_em: letterSpacing, google_fonts_url: heading.google_fonts_url };
}

type Colors = ReturnType<typeof colorsFor>;
type Font = ReturnType<typeof fontFor>;

interface Word {
  width: number;
  /** Cap height in px at this size, for centring the name on the mark. */
  cap: number;
  draw: (x: number, baseline: number, fill: string, anchor?: "start" | "middle") => string;
}

/** The name at `size` px: outlines when the typeface has them, live text otherwise. Typesetting only, no styling of Tact's own. */
function word(text: string, size: number, font: Font): Word {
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

/** The six files, every one of them the agent's mark plus (where a lockup needs it) the typeset name. */
function buildSvgs(input: Input, mark: ReviewedMark, colors: Colors, font: Font): Kit["svg"] {
  const { primary, ink, paper } = colors;
  const brand = input.brand;
  const own = mark.body(undefined, paper);
  const mono = mark.body(ink, paper);

  // Horizontal lockup: 64px mark, then the name with its capitals centred on the mark.
  const pad = 16;
  const name = word(brand, 40, font);
  const baseline = pad + 32 + name.cap / 2;
  const horizontal = svgDoc(
    64 + 18 + name.width + pad * 2,
    64 + pad * 2,
    `<g transform="translate(${pad} ${pad})">${own}</g>${name.draw(pad + 64 + 18, baseline, ink)}`,
    `${brand} logo`,
  );

  const tagline = input.tagline?.trim();
  const stackedWidth = Math.max(160, name.width + pad * 4, tagline ? textWidth(tagline, 14) + pad * 2 : 0);
  const stackedHeight = 64 + 24 + 44 + (tagline ? 26 : 0) + pad * 2;
  const stacked = svgDoc(
    stackedWidth,
    stackedHeight,
    [
      `<g transform="translate(${n(stackedWidth / 2 - 32)} ${pad})">${own}</g>`,
      name.draw(stackedWidth / 2, pad + 64 + 24 + 34, ink, "middle"),
      tagline
        ? `<text x="${n(stackedWidth / 2)}" y="${n(pad + 64 + 24 + 34 + 28)}" text-anchor="middle" font-family="${escapeXml(font.stack)}" font-size="14" fill="${ink}" opacity="0.72">${escapeXml(tagline)}</text>`
        : "",
    ].join(""),
    `${brand} logo, stacked`,
  );

  // App icon and favicon: the mark in the background colour on a tile of its
  // own colour, which keeps the silhouette legible in tabs and on home screens.
  const onTile = mark.body(paper, primary);
  const tile = (size: number, radius: number, inset: number) =>
    svgDoc(
      size,
      size,
      `<rect width="${size}" height="${size}" rx="${radius}" fill="${primary}"/><g transform="translate(${n(inset)} ${n(inset)}) scale(${n((size - inset * 2) / 64)})">${onTile}</g>`,
      `${brand} app icon`,
    );
  return {
    mark: svgDoc(64, 64, own, `${brand} mark`),
    horizontal,
    stacked,
    app_icon: tile(512, 116, 112),
    favicon: tile(32, 7, 6),
    mono: svgDoc(64, 64, mono, `${brand} mark, one colour`),
  };
}

function buildKit(input: Input, mark: ReviewedMark, base: Colors, font: Font): Kit {
  const ratio = (color: string) => Math.round(contrastRatio(color, base.paper) * 100) / 100;
  // The mark keeps its own lead colour for the icons when that colour is legible on the background.
  const own = mark.colors.find((color) => ratio(color) >= 3);
  const colors = own ? { ...base, primary: own } : base;
  const markContrast = ratio(colors.primary);
  const inkContrast = ratio(colors.ink);
  return {
    colors: { primary: colors.primary, secondary: colors.secondary, ink: colors.ink, paper: colors.paper },
    font: { family: font.family, weight: font.weight, letter_spacing_em: font.letter_spacing_em, google_fonts_url: font.google_fonts_url },
    contrast: { mark_on_paper: markContrast, ink_on_paper: inkContrast, passes: markContrast >= 3 && inkContrast >= 4.5 },
    svg: buildSvgs(input, mark, colors, font),
    usage: {
      min_size_px: { mark: 16, horizontal: 96 },
      clear_space: "Keep space equal to half the mark's height on every side.",
      do: [
        "Use the horizontal lockup in headers and the mark alone where space is square (avatars, favicons).",
        `Use the one-colour version on photos or busy backgrounds, in ${colors.ink} or white.`,
        `The name is already converted to outlines in ${font.family}, so the files look the same with or without the font installed.`,
      ],
      dont: [
        "Don't stretch, rotate or recolour the mark outside the palette.",
        "Don't place the full-colour mark on a background below 3:1 contrast.",
        "Don't add effects (shadows, gradients, outlines) to the mark, and don't swap its tints for a second colour.",
      ],
    },
  };
}

const INSTALL: NonNullable<Output["install"]> = {
  files: [
    { path: "public/logo.svg", from: "kit.svg.horizontal" },
    { path: "public/logo-mark.svg", from: "kit.svg.mark" },
    { path: "public/favicon.svg", from: "kit.svg.favicon" },
    { path: "public/icon-512.svg", from: "kit.svg.app_icon" },
  ],
  head: '<link rel="icon" href="/favicon.svg" type="image/svg+xml" />\n<link rel="apple-touch-icon" href="/icon-512.png" />',
};

const PLAIN_TYPE = "Until a mark passes, show the brand name in plain type.";

export function designLogo(input: Input): Output {
  const colors = colorsFor(input);
  const font = fontFor(input);
  const brief = logoBrief({
    brand: input.brand,
    industry: input.industry,
    vibe: input.vibe ?? DEFAULT_VIBE,
    paper: colors.paper,
    primary: colors.primary,
    ink: colors.ink,
    fontFamily: font.family,
  });

  // The loop, in every state: pick or draw, send mark_svg, fix what review says, send again, use the files.
  if (!input.mark_svg) {
    const starters = starterMarks(input.brand, font.family, colors).map((mark) => {
      const reviewed = reviewMark(mark.svg, colors).mark;
      const svg = reviewed ? buildSvgs(input, reviewed, colors, font) : null;
      return { id: mark.id, title: mark.title, why: mark.why, mark_svg: mark.svg, horizontal: svg?.horizontal ?? mark.svg, favicon: svg?.favicon ?? mark.svg };
    });
    return {
      starters,
      brief,
      review: null,
      kit: null,
      install: null,
      next: [
        `Show the user the ${starters.length} marks in \`starters\` (render each \`horizontal\`) and ask which one they want, or whether you should draw one of your own.`,
        "Picked one: call design_logo again with the same inputs and that starter's `mark_svg` to get the full kit (lockups, app icon, favicon, one-colour).",
        "Drawing your own: read `brief.name_notes` and `brief.directions`, draw on the 64 grid in `brief.construction`, and send it as `mark_svg`. Apply `review.fixes` until `review.passes` is true.",
        "Use the files: write `kit.svg` to the paths in `install.files` and add `install.head` to the document head.",
      ],
    };
  }

  const reviewed = reviewMark(input.mark_svg, colors);
  const review = { passes: reviewed.passes, score: reviewed.score, checks: reviewed.checks, fixes: reviewed.fixes };

  if (!reviewed.mark) {
    return {
      starters: [],
      brief,
      review,
      kit: null,
      install: null,
      next: [
        "No mark could be read from that SVG, so there are no files yet. Apply `review.fixes`: send one complete SVG element with plain shapes and paths on the 64 grid in `brief.construction`.",
        "Send the corrected drawing again as `mark_svg`. Repeat until `review.passes` is true, then use the files in `kit`.",
        PLAIN_TYPE,
      ],
    };
  }

  const kit = buildKit(input, reviewed.mark, colors, font);
  if (!review.passes) {
    const passed = review.checks.filter((check) => check.ok).length;
    return {
      starters: [],
      brief,
      review,
      kit,
      install: INSTALL,
      next: [
        `Your mark passes ${passed} of ${review.checks.length} gates. Apply every item in \`review.fixes\` to your SVG and call design_logo again with the corrected \`mark_svg\`.`,
        "If the idea itself fails the simplicity gate, go back to `brief.directions` and draw a different one instead of trimming detail.",
        "`kit` shows this draft in the lockups so you can judge it. Do not show the user or ship a mark that fails a gate.",
        "When `review.passes` is true, use the files: write `kit.svg` to the paths in `install.files` and add `install.head` to the document head.",
      ],
    };
  }

  return {
    starters: [],
    brief,
    review,
    kit,
    install: INSTALL,
    next: [
      `Your mark passes all ${review.checks.length} gates. Show the user the mark and the lockups in \`kit.svg\`, and let them decide before you write files.`,
      "Use the files: write `kit.svg` to the paths in `install.files` and add `install.head` to the document head.",
      "Rasterise icon-512.svg to PNG for apple-touch-icon and app stores (resvg, Sharp or a headless browser).",
      "Call make_creatives with the same brand, vibe and scheme, and pass this mark as `mark_svg`, to put it on social and ad images.",
      "To change the mark, redraw it and send it again: every file is rebuilt around whatever you send.",
    ],
  };
}
