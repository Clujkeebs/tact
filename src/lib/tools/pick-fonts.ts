import type { FontPairSeed } from "../../data/font-pairs";
import { fontStack, googleFontsUrl, titleCase } from "../text";
import { directionById, directionScale, legacyScale, rankDirections, scaleKeyFor, type DesignDirection } from "./design-direction";
import { rankFonts, voiceLabel, type RankedPair } from "./design-looks";
import { readSubject, type SubjectReading } from "./design-subject";
import type { z } from "zod";
import type { PickFontsInput, PickFontsOutput } from "./schemas";

type Input = z.infer<typeof PickFontsInput>;
type Output = z.infer<typeof PickFontsOutput>;

/**
 * pick_fonts: deterministic ranking over a curated set of Google Fonts pairings.
 *
 * No model call. The industry or brief says what the page is about, that and the
 * vibe choose an art direction, and the direction asks for a kind of voice. The
 * same input always returns the same pairings.
 */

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

/** Why this pairing, tied to the subject and the direction, or an honest "nothing matched". */
function fitReason(entry: RankedPair, subject: SubjectReading, directionName: string): string {
  const voice = voiceLabel(entry.voice);
  if (entry.fits && subject.id) {
    return `For ${subject.label}, the ${directionName} direction asks for ${voice}${entry.vibes.length > 0 ? `; matches ${entry.vibes.join(", ")}` : ""}.`;
  }
  if (entry.vibes.length > 0 || entry.fits) {
    return `${voice.charAt(0).toUpperCase()}${voice.slice(1)} for the ${directionName} direction${entry.vibes.length > 0 ? `; matches ${entry.vibes.join(", ")}` : ""}.`;
  }
  return `A wider option: ${voice}. No vibe word matched it, so choose it for contrast, not by default.`;
}

/** One ranked pairing as pick_fonts returns it. design_page uses the same function, so the two never disagree. */
export function fontPairOut(
  entry: RankedPair,
  context: { subject: SubjectReading; direction: DesignDirection; useCase: string },
): Output["pairs"][number] {
  const { subject, direction, useCase } = context;
  const { pair } = entry;
  const compact = useCase === "docs" || useCase === "dashboard";
  const scale = compact || direction.id === "neutral" ? legacyScale(pair, scaleKeyFor(pair, useCase)) : directionScale(pair, direction);
  const heading = familyOut(pair.heading, pair.headingCategory, pair.headingWeights);
  const body = familyOut(pair.body, pair.bodyCategory, pair.bodyWeights);
  const family = (name: string, category: string) => [
    name,
    ...fontStack(name, category).split(", ").slice(1).map((part) => part.replace(/^"|"$/g, "")),
  ];
  return {
    id: pair.id,
    heading,
    body,
    scale,
    rationale: `${fitReason(entry, subject, direction.name)} ${pair.rationale}`,
    direction: direction.id,
    best_for: [...pair.useCases.slice(0, 4).map((use) => USE_CASE_LABELS[use] ?? use), ...pair.industries.slice(0, 2)],
    avoid_when: avoidList(pair),
    contrast: `${pair.headingCategory} display + ${pair.bodyCategory} body (${pair.pairing})`,
    css: {
      heading: `--font-heading: ${heading.stack};`,
      body: `--font-body: ${body.stack};`,
    },
    tailwind: {
      fontFamily: { heading: family(pair.heading, pair.headingCategory), body: family(pair.body, pair.bodyCategory) },
    },
  };
}

export function pickFonts(input: Input): Output {
  const subject = readSubject({ brief: input.brief, industry: input.industry });
  const direction = (input.direction && directionById(input.direction)) || rankDirections(subject, input.vibe)[0]!.direction;
  const useCase = input.use_case ?? "landing";
  const brief = { vibe: input.vibe, industry: input.industry, useCase, subject, direction };
  let ranked = rankFonts(brief, input.exclude);
  // Excluding everything still has to answer with something.
  if (ranked.length === 0) ranked = rankFonts(brief);
  const chosen = ranked.slice(0, input.count);

  const pairs = chosen.map((entry) => fontPairOut(entry, { subject, direction, useCase }));

  const top = pairs[0]!;
  const unread = subject.id ? "" : " The subject was not recognised, so this rests on the vibe alone: pass industry or brief for a closer match.";
  return {
    query: {
      vibe: input.vibe,
      industry: input.industry ?? null,
      use_case: useCase,
      tone: input.tone ?? "light",
    },
    pairs,
    recommendation: { pair_id: top.id, why: `${top.rationale}${unread}` },
    next: [
      `pick_colors with mood "${input.vibe}"${input.industry ? `, industry "${input.industry}"` : ""} and direction "${direction.id}"`,
      `get_layout_patterns with page_type "${useCase === "pricing" ? "pricing" : useCase === "ecommerce" ? "shop_home" : "saas_landing"}"${input.industry ? ` and industry "${input.industry}"` : ""}`,
      `optimize_copy for the hero headline, using the ${titleCase(top.heading.family)} / ${titleCase(top.body.family)} pairing`,
    ],
  };
}
