import {
  DESIGN_DIRECTIONS,
  DIRECTION_BY_ID,
  type DesignDirection,
  type DesignDirectionId,
  type FontVoice,
} from "../../data/design-directions";
import { HEADING_VOICES } from "../../data/design-font-pairs";
import { HERO_FORMS } from "../../data/design-layouts";
import { VIBE_MEANS } from "../../data/design-modifiers";
import type { HeroForm } from "../../data/design-subjects";
import { TYPE_SCALES, type FontPairSeed, type TypeScaleKey } from "../../data/font-pairs";
import type { PaletteRoles } from "../../data/palettes";
import { adjustForContrast, contrastRatio, parseHex, toHex } from "../wcag";
import type { SubjectReading } from "./design-subject";

/**
 * Turns a subject reading and a vibe into an art direction, and a direction
 * into tokens: spacing, radii, a modular type scale, weights, measure, border,
 * shadow and motion. Everything here is a pure function of its arguments.
 */

/** Vibe words: each comma phrase, hyphenated, plus its single words. */
export function vibeTokens(vibe: string): string[] {
  const out = new Set<string>();
  for (const phrase of vibe.toLowerCase().split(/[,;/|]+|\s+and\s+/)) {
    const clean = phrase.replace(/[^a-z0-9\s-]+/g, " ").trim();
    if (!clean) continue;
    out.add(clean.replace(/\s+/g, "-"));
    for (const word of clean.split(/[\s-]+/)) if (word.length > 2) out.add(word);
  }
  // "Island", "weathered", "sombre": words no table lists, read for what they ask of a page.
  for (const word of [...out]) for (const meaning of VIBE_MEANS[word] ?? []) out.add(meaning);
  return [...out];
}

export interface RankedDirection {
  direction: DesignDirection;
  score: number;
  /** Position in the subject's own list, or -1 when the vibe alone brought it in. */
  rank: number;
  matched: string[];
  clashed: string[];
}

const AFFINITY = [12, 9, 7, 5, 3.5, 2.5, 1.5, 1];
const VIBE_POINTS = 3;
const VIBE_CAP = 4;
const CLASH_POINTS = 5;

/**
 * Rank the art directions for a subject and a vibe. The subject sets the order
 * (a studio is not a terminal), the vibe moves it, and a vibe word a direction
 * cannot carry pushes it down.
 */
export function rankDirections(subject: SubjectReading, vibe: string): RankedDirection[] {
  const tokens = vibeTokens(vibe);
  return DESIGN_DIRECTIONS.filter((direction) => direction.id !== "neutral" || subject.directions.includes("neutral"))
    .map((direction, order) => {
      const rank = subject.directions.indexOf(direction.id);
      const matched = direction.vibes.filter((word) => tokens.includes(word));
      const clashed = direction.clashes.filter((word) => tokens.includes(word));
      const score =
        (rank >= 0 ? (AFFINITY[rank] ?? 1) : 0) +
        Math.min(matched.length, VIBE_CAP) * VIBE_POINTS -
        clashed.length * CLASH_POINTS;
      return { direction, score, rank, matched, clashed, order };
    })
    .sort((a, b) => b.score - a.score || (a.rank < 0 ? 99 : a.rank) - (b.rank < 0 ? 99 : b.rank) || a.order - b.order)
    .map(({ direction, score, rank, matched, clashed }) => ({ direction, score, rank, matched, clashed }));
}

/** Why a direction was chosen, in one sentence tied to the subject and the vibe. */
export function directionReason(entry: RankedDirection, subject: SubjectReading): string {
  const bits: string[] = [];
  if (entry.rank === 0) bits.push(`the first choice for ${subject.label}`);
  else if (entry.rank > 0) bits.push(`a fit for ${subject.label}`);
  if (entry.matched.length > 0) bits.push(`the vibe asks for ${entry.matched.join(", ")}`);
  if (bits.length === 0) bits.push("the nearest fit left once clashing directions were ruled out");
  return `${entry.direction.name}: ${bits.join(" and ")}.`;
}

export function directionById(id: string): DesignDirection | undefined {
  return DIRECTION_BY_ID.get(id);
}

export function voiceOf(pair: FontPairSeed): FontVoice {
  return HEADING_VOICES[pair.heading] ?? (pair.headingCategory === "serif" ? "oldstyle" : pair.headingCategory === "mono" ? "mono" : "grotesk");
}

export function nearestWeight(weights: number[], desired: number): number {
  if (weights.length === 0) return desired;
  return weights.reduce((best, weight) => (Math.abs(weight - desired) < Math.abs(best - desired) ? weight : best));
}

export interface ScaleStep {
  name: string;
  size: string;
  line_height: string;
  letter_spacing: string;
  weight: number;
  usage: string;
}

const STEP_USAGE: Record<string, string> = {
  display: "hero headline only",
  h1: "page title",
  h2: "section headline",
  h3: "card / sub-section title",
  body: "paragraph copy",
  small: "captions, labels, table cells",
  caption: "eyebrow / overline, uppercase",
};
const STEP_NAMES = ["display", "h1", "h2", "h3", "body", "small", "caption"] as const;

export function scaleKeyFor(pair: FontPairSeed, useCase: string | undefined): TypeScaleKey {
  if (useCase === "dashboard" || useCase === "docs") return "compact";
  if (useCase === "blog") return "editorial";
  if (pair.headingCategory === "serif" || pair.headingCategory === "display") return "editorial";
  return "product";
}

/** The three fixed scales pick_fonts has always returned. */
export function legacyScale(pair: FontPairSeed, key: TypeScaleKey): ScaleStep[] {
  const scale = TYPE_SCALES[key];
  return STEP_NAMES.map((name) => {
    const step = scale[name];
    const isHeading = name === "display" || name === "h1" || name === "h2" || name === "h3";
    return {
      name,
      size: step.size,
      line_height: step.lineHeight,
      letter_spacing: step.letterSpacing,
      weight: nearestWeight(isHeading ? pair.headingWeights : pair.bodyWeights, step.weight),
      usage: STEP_USAGE[name]!,
    };
  });
}

const TRACKING: Record<FontVoice, [string, string, string, string]> = {
  condensed: ["0.01em", "0.01em", "0.015em", "0.02em"],
  display: ["-0.02em", "-0.02em", "-0.015em", "-0.01em"],
  grotesk: ["-0.035em", "-0.03em", "-0.02em", "-0.01em"],
  geometric: ["-0.03em", "-0.025em", "-0.02em", "-0.01em"],
  civic: ["-0.025em", "-0.02em", "-0.015em", "-0.005em"],
  humanist: ["-0.025em", "-0.02em", "-0.015em", "-0.005em"],
  rounded: ["-0.015em", "-0.01em", "-0.01em", "0"],
  didone: ["-0.02em", "-0.015em", "-0.01em", "0"],
  oldstyle: ["-0.02em", "-0.015em", "-0.01em", "0"],
  "soft-serif": ["-0.02em", "-0.015em", "-0.01em", "0"],
  slab: ["-0.02em", "-0.015em", "-0.01em", "0"],
  mono: ["-0.04em", "-0.03em", "-0.02em", "-0.01em"],
};

/** Smallest display size in rem at 390px, so one long word still fits the line. */
const MIN_DISPLAY: Partial<Record<FontVoice, number>> = { condensed: 3, display: 2, mono: 1.75 };

const rem = (value: number) => `${Number(value.toFixed(3))}rem`;

/** A size that grows in a straight line from 390px to 1280px wide. */
function fluid(min: number, max: number): string {
  if (min >= max - 0.05) return rem(max);
  const slope = ((max - min) * 16) / (1280 - 390);
  const base = (min * 16 - slope * 390) / 16;
  return `clamp(${rem(min)}, ${rem(base)} + ${Number((slope * 100).toFixed(3))}vw, ${rem(max)})`;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

const MAX_DISPLAY = 7.5;

/** A modular scale from the direction's body size, ratio and display step. */
export function directionScale(pair: FontPairSeed, direction: DesignDirection): ScaleStep[] {
  const { body, ratio, displayStep, displayLeading, bodyLeading, weightDisplay, weightHeading, caps } = direction.type;
  const voice = voiceOf(pair);
  const h1 = body * ratio ** displayStep;
  const display = Math.min(h1 * ratio, MAX_DISPLAY);
  const h2 = body * ratio ** 2.5;
  const h3 = body * ratio;
  const minDisplay = Math.min(clamp(display * 0.52, 1.75, MIN_DISPLAY[voice] ?? 2.25), display * 0.8);
  const minH1 = Math.min(clamp(h1 * 0.6, 1.625, minDisplay), h1);
  const minH2 = Math.min(clamp(h2 * 0.75, 1.375, 1.875), h2);
  const tracking = caps && voice !== "condensed" ? (["0", "0", "0.005em", "0.01em"] as const) : TRACKING[voice];
  const heading = (weight: number) => nearestWeight(pair.headingWeights, weight);
  const text = (weight: number) => nearestWeight(pair.bodyWeights, weight);
  const label = direction.eyebrow === "legacy" || direction.eyebrow === "smallcaps";
  return [
    { name: "display", size: fluid(minDisplay, display), line_height: String(displayLeading), letter_spacing: tracking[0], weight: heading(weightDisplay), usage: "hero headline only" },
    { name: "h1", size: fluid(minH1, h1), line_height: String(Number((displayLeading + 0.04).toFixed(2))), letter_spacing: tracking[1], weight: heading(weightDisplay), usage: "page title" },
    { name: "h2", size: fluid(minH2, h2), line_height: String(Number(Math.min(1.25, displayLeading + 0.1).toFixed(2))), letter_spacing: tracking[2], weight: heading(weightHeading), usage: "section headline" },
    { name: "h3", size: rem(h3), line_height: "1.3", letter_spacing: tracking[3], weight: heading(weightHeading), usage: "item title and the opening sentence" },
    { name: "body", size: rem(body), line_height: String(bodyLeading), letter_spacing: "0", weight: text(400), usage: "paragraph copy" },
    { name: "small", size: rem(Math.max(0.8125, body * 0.875)), line_height: "1.5", letter_spacing: "0", weight: text(400), usage: "captions, table cells, form notes" },
    {
      name: "caption",
      size: rem(Math.max(0.75, body * 0.75)),
      line_height: "1.4",
      letter_spacing: label ? "0.08em" : direction.eyebrow === "mono" ? "0.02em" : "0.01em",
      weight: text(label ? 600 : 500),
      usage: label ? "small capital labels, used sparingly" : "labels and fine print",
    },
  ];
}

export interface SpacingStep {
  name: string;
  px: number;
  rem: string;
  usage: string;
}

const SPACE_USAGE = [
  "icon gaps and hairline offsets",
  "inline gaps and badge padding",
  "input padding and tight stacks",
  "body rhythm and small card padding",
  "card padding and grid gaps",
  "section internals and large gaps",
  "block spacing",
  "large block spacing",
  "wide breathing room",
  "page-level breathing room, rarely",
];

export function directionSpacing(direction: DesignDirection): SpacingStep[] {
  return direction.space.map((px, index) => ({
    name: String(index + 1),
    px,
    rem: `${Number((px / 16).toFixed(4))}rem`,
    usage:
      index + 1 === direction.section[1]
        ? "section padding from 640px"
        : index + 1 === direction.section[0]
          ? "section padding on small screens"
          : SPACE_USAGE[index]!,
  }));
}

function mix(foreground: string, background: string, amount: number): string {
  const fg = parseHex(foreground);
  const bg = parseHex(background);
  if (!fg || !bg) return foreground;
  const channel = (a: number, b: number) => Math.round(a * amount + b * (1 - amount));
  return toHex({ r: channel(fg.r, bg.r), g: channel(fg.g, bg.g), b: channel(fg.b, bg.b) }).toUpperCase();
}

export interface DerivedColors {
  ink: string;
  inkMuted: string;
  paper: string;
  hairline: string;
  accentInk: string;
  cta: string;
  ctaText: string;
}

/**
 * Colours the recipes need that the twelve roles do not name: a quiet rule
 * colour, and the accent darkened or lightened until it reads as text.
 */
export function deriveColors(roles: PaletteRoles): DerivedColors {
  let accentInk = adjustForContrast(roles.accent, roles.background, 4.5).color.toUpperCase();
  if (contrastRatio(accentInk, roles.surface) < 4.5) {
    accentInk = adjustForContrast(accentInk, roles.surface, 4.5).color.toUpperCase();
  }
  return {
    ink: roles.text,
    inkMuted: roles.textMuted,
    paper: roles.background,
    hairline: mix(roles.text, roles.background, 0.16),
    accentInk,
    cta: roles.accent,
    ctaText: roles.accentText,
  };
}

const MONO_STACK = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

/** The `:root` lines a direction adds to the palette and font variables. */
export function systemCss(
  direction: DesignDirection,
  pair: FontPairSeed,
  scale: ScaleStep[],
  derived: DerivedColors,
): string[] {
  const weights = scale.map((step) => `  --weight-${step.name}: ${step.weight};`);
  return [
    `  --font-mono: ${pair.headingCategory === "mono" ? `"${pair.heading}", ` : pair.bodyCategory === "mono" ? `"${pair.body}", ` : ""}${MONO_STACK};`,
    ...weights,
    `  --weight-strong: ${nearestWeight(pair.bodyWeights, 600)};`,
    `  --measure: ${direction.measure}ch;`,
    `  --border-width: ${direction.border.width}px;`,
    `  --shadow-card: ${direction.shadow.card};`,
    `  --shadow-raised: ${direction.shadow.raised};`,
    `  --motion-ms: ${direction.motion.ms}ms;`,
    `  --motion-ease: ${direction.motion.ease};`,
    `  --color-ink: ${derived.ink};`,
    `  --color-ink-muted: ${derived.inkMuted};`,
    `  --color-paper: ${derived.paper};`,
    `  --color-cta: ${derived.cta};`,
    `  --color-cta-text: ${derived.ctaText};`,
  ];
}

export const REDUCED_MOTION_CSS = "@media (prefers-reduced-motion: reduce) {\n  :root {\n    --motion-ms: 0ms;\n  }\n}";

const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const OBJECT_FALLBACK: Partial<Record<HeroForm, string>> = {
  product: "the main screen of the real product",
  demo: "one real task a visitor can try",
  schedule: "the timetable",
  menu: "the menu or price list",
  code: "the command and what it prints",
  catalogue: "real products, each with a photograph and a price",
  form: "ask for what they need",
  index: "the latest pieces",
};

/** What the hero shows for this subject, in the subject's own terms. */
export function heroObject(form: HeroForm, subject: SubjectReading): string {
  const object = subject.heroes[0] === form && subject.id && !(subject.topic && form !== "product") ? subject.focus : (subject.seed.objects[form] ?? OBJECT_FALLBACK[form] ?? HERO_FORMS[form].object);
  // It is dropped into the middle of a sentence, so a trailing clause or list must not break it.
  return object.replace(", with prices", " with prices").replace(/^([^:]+): (.+)$/, "$1 ($2)");
}

/** The hero concept in concrete terms: the form's idea, filled from the subject. */
export function heroConcept(form: HeroForm, subject: SubjectReading): string {
  const object = heroObject(form, subject);
  return HERO_FORMS[form].concept
    .replace("{Object}", upperFirst(object))
    .replace("{object}", object)
    .replace("{scene}", subject.scene)
    .replace("{label}", subject.label);
}

/** The one signature move, aimed at the hero's main object. */
export function signatureMove(direction: DesignDirection, form: HeroForm, focus?: string): string {
  // A page that names its own object (the usual plan, on a pricing page) puts the move on that.
  return (focus ? direction.move : (direction.moves?.[form] ?? direction.move)).replace("{Focus}", upperFirst(focus ?? HERO_FORMS[form].object)).replace("{focus}", focus ?? HERO_FORMS[form].object);
}

export type { DesignDirection, DesignDirectionId };
