import { FONT_PAIRS, TYPE_SCALES, type FontPairSeed, type TypeScaleKey } from "../../data/font-pairs";
import { fontStack, googleFontsUrl, normalize, seededUnit, titleCase, tokenize } from "../text";
import type { z } from "zod";
import type { PickFontsInput, PickFontsOutput } from "./schemas";

type Input = z.infer<typeof PickFontsInput>;
type Output = z.infer<typeof PickFontsOutput>;

/**
 * pick_fonts — deterministic ranking over 49 curated Google Fonts pairings.
 *
 * No LLM: the value is a curated dataset plus a consistent, explainable score, so
 * the same brief always returns the same pairings (and the cache actually hits).
 */

const PAIRING_HINTS: Record<string, FontPairSeed["pairing"][]> = {
  bold: ["bold", "contrast"],
  loud: ["bold"],
  editorial: ["editorial", "contrast"],
  premium: ["editorial", "contrast"],
  luxury: ["contrast", "editorial"],
  technical: ["technical", "contrast"],
  developer: ["technical"],
  warm: ["warm", "harmony"],
  friendly: ["warm", "harmony"],
  playful: ["warm", "bold"],
  minimal: ["harmony", "contrast"],
  clean: ["harmony", "contrast"],
  modern: ["contrast", "harmony", "technical"],
  elegant: ["editorial", "contrast"],
};

const USE_CASE_LABELS: Record<string, string> = {
  landing: "marketing landing page",
  dashboard: "product dashboard",
  ecommerce: "storefront",
  blog: "editorial content",
  docs: "documentation",
  pricing: "pricing page",
  portfolio: "portfolio",
  mobile: "mobile app",
};

function scorePair(pair: FontPairSeed, input: Input, tokens: string[]): number {
  const vibe = normalize(input.vibe);
  let score = 0;

  for (const tag of pair.vibes) {
    if (vibe.includes(tag)) score += 3;
    else if (tag.split(" ").some((part) => tokens.includes(part))) score += 2;
  }

  if (input.industry) {
    const industry = normalize(input.industry);
    const industryTokens = tokenize(input.industry);
    if (pair.industries.some((entry) => entry === industry || industry.includes(entry) || entry.includes(industry))) {
      score += 6;
    } else if (
      pair.industries.some((entry) => tokenize(entry).some((token) => industryTokens.includes(token)))
    ) {
      score += 2.5;
    }
  }

  if (input.use_case && pair.useCases.includes(input.use_case)) score += 4;

  for (const [hint, pairings] of Object.entries(PAIRING_HINTS)) {
    if (vibe.includes(hint) && pairings.includes(pair.pairing)) score += 2;
  }

  // Slight preference for pairs that suit the requested surface.
  if (input.use_case === "docs" && pair.bodyCategory === "mono") score += 2;

  return score;
}

function scaleKeyFor(pair: FontPairSeed, useCase: string | undefined): TypeScaleKey {
  if (useCase === "dashboard" || useCase === "docs") return "compact";
  if (useCase === "blog") return "editorial";
  if (pair.headingCategory === "serif" || pair.headingCategory === "display") return "editorial";
  return "product";
}

function nearestWeight(weights: number[], desired: number): number {
  if (weights.length === 0) return desired;
  return weights.reduce((best, weight) =>
    Math.abs(weight - desired) < Math.abs(best - desired) ? weight : best,
  );
}

function buildScale(pair: FontPairSeed, key: TypeScaleKey) {
  const scale = TYPE_SCALES[key];
  const steps: { name: keyof typeof scale; usage: string }[] = [
    { name: "display", usage: "hero headline only" },
    { name: "h1", usage: "page title" },
    { name: "h2", usage: "section headline" },
    { name: "h3", usage: "card / sub-section title" },
    { name: "body", usage: "paragraph copy" },
    { name: "small", usage: "captions, labels, table cells" },
    { name: "caption", usage: "eyebrow / overline, uppercase" },
  ];
  return steps.map(({ name, usage }) => {
    const step = scale[name];
    const isHeading = name === "display" || name === "h1" || name === "h2" || name === "h3";
    const weight = nearestWeight(isHeading ? pair.headingWeights : pair.bodyWeights, step.weight);
    return {
      name,
      size: step.size,
      line_height: step.lineHeight,
      letter_spacing: step.letterSpacing,
      weight,
      usage,
    };
  });
}

function familyOut(family: string, category: string, weights: number[]) {
  return {
    family,
    category,
    weights,
    google_fonts_url: googleFontsUrl([{ family, weights }]),
    stack: fontStack(family, category),
  };
}

function avoidList(pair: FontPairSeed): string[] {
  if (pair.avoid && pair.avoid.length > 0) return pair.avoid;
  const generic: string[] = [];
  if (pair.headingCategory === "display") generic.push("long headlines", "dense UI");
  if (pair.headingCategory === "mono") generic.push("long-form marketing copy");
  if (pair.bodyCategory === "serif") generic.push("small UI labels");
  if (generic.length === 0) generic.push("brands with no clear point of view");
  return generic;
}

export function pickFonts(input: Input): Output {
  const tokens = tokenize([input.vibe, input.industry ?? "", input.use_case ?? "", input.tone ?? ""].join(" "));
  const excluded = new Set((input.exclude ?? []).map((value) => normalize(value)));

  const ranked = FONT_PAIRS.filter((pair) => {
    const families = [pair.id, pair.heading, pair.body].map(normalize);
    return !families.some((name) => excluded.has(name));
  })
    .map((pair) => ({
      pair,
      score: scorePair(pair, input, tokens),
      tiebreak: seededUnit(`${pair.id}:${normalize(input.vibe)}:${normalize(input.industry ?? "")}`),
    }))
    .sort((a, b) => b.score - a.score || a.tiebreak - b.tiebreak || (a.pair.id < b.pair.id ? -1 : 1));

  // Diversity: do not return three pairs that share the same body family.
  const chosen: { pair: FontPairSeed; score: number }[] = [];
  for (const candidate of ranked) {
    if (chosen.length >= input.count) break;
    const clashes = chosen.some(
      (picked) =>
        picked.pair.body === candidate.pair.body || picked.pair.heading === candidate.pair.heading,
    );
    if (clashes && ranked.length > input.count + 2) continue;
    chosen.push(candidate);
  }
  if (chosen.length === 0) chosen.push({ pair: ranked[0] ? ranked[0].pair : FONT_PAIRS[0], score: 0 });

  const scaleKey = scaleKeyFor(chosen[0].pair, input.use_case);
  const pairs = chosen.map(({ pair }) => {
    const scale = buildScale(pair, scaleKey);
    const heading = familyOut(pair.heading, pair.headingCategory, pair.headingWeights);
    const body = familyOut(pair.body, pair.bodyCategory, pair.bodyWeights);
    return {
      id: pair.id,
      heading,
      body,
      scale,
      rationale: pair.rationale,
      best_for: [...pair.useCases.slice(0, 4).map((use) => USE_CASE_LABELS[use] ?? use), ...pair.industries.slice(0, 2)],
      avoid_when: avoidList(pair),
      contrast: `${pair.headingCategory} display + ${pair.bodyCategory} body (${pair.pairing})`,
      css: {
        heading: `--font-heading: ${heading.stack};`,
        body: `--font-body: ${body.stack};`,
      },
      tailwind: {
        fontFamily: {
          heading: [pair.heading, ...fontStack(pair.heading, pair.headingCategory).split(", ").slice(1).map((s) => s.replace(/^"|"$/g, ""))],
          body: [pair.body, ...fontStack(pair.body, pair.bodyCategory).split(", ").slice(1).map((s) => s.replace(/^"|"$/g, ""))],
        },
      },
    };
  });

  const top = pairs[0];
  const matchedVibes = chosen[0].pair.vibes.filter((tag) => normalize(input.vibe).includes(tag));
  const why = [
    `Best fit for "${input.vibe}"${input.industry ? ` in ${input.industry}` : ""}.`,
    matchedVibes.length > 0 ? `Matched on ${matchedVibes.join(", ")}.` : "",
    chosen[0].pair.rationale,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    query: {
      vibe: input.vibe,
      industry: input.industry ?? null,
      use_case: input.use_case ?? "landing",
      tone: input.tone ?? "light",
    },
    pairs,
    recommendation: { pair_id: top.id, why },
    next: [
      `pick_colors with mood "${input.vibe}"${input.industry ? ` and industry "${input.industry}"` : ""}`,
      `get_layout_patterns with page_type "${input.use_case === "pricing" ? "pricing" : input.use_case === "ecommerce" ? "ecommerce_pdp" : "saas_landing"}"`,
      `optimize_copy for the hero headline, using the ${titleCase(top.heading.family)} / ${titleCase(top.body.family)} pairing`,
    ],
  };
}
