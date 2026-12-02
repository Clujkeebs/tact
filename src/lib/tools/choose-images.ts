import {
  GENERIC_IMAGE_DIRECTION,
  IMAGE_DIRECTIONS,
  SECTION_ADJUSTMENTS,
  type ImageDirectionSeed,
} from "../../data/image-directions";
import { normalize, tokenize, titleCase } from "../text";
import type { z } from "zod";
import type { ChooseImagesInput, ChooseImagesOutput } from "./schemas";

type Input = z.infer<typeof ChooseImagesInput>;
type Output = z.infer<typeof ChooseImagesOutput>;

/**
 * choose_images — art direction plus stock search queries.
 *
 * Returns queries rather than image URLs: stock URLs rot, and licensing belongs to
 * the caller. Every query is a plain search on Unsplash or Pexels, so an agent can
 * fetch results with either provider's API or hand the query to a human.
 */

function matchDirection(input: Input): { direction: ImageDirectionSeed; matched: string[] } {
  const tokens = tokenize(input.niche);
  const niche = normalize(input.niche);

  const scored = IMAGE_DIRECTIONS.map((direction) => {
    let score = 0;
    const matched: string[] = [];
    if (niche.includes(normalize(direction.label))) score += 5;
    for (const keyword of direction.keywords) {
      if (niche === keyword) score += 6;
      else if (niche.includes(keyword)) {
        score += 4;
        matched.push(keyword);
      } else if (tokenize(keyword).some((token) => tokens.includes(token))) {
        score += 1.5;
        matched.push(keyword);
      }
    }
    return { direction, score, matched };
  }).sort((a, b) => b.score - a.score);

  const best = scored[0];
  if (!best || best.score === 0) return { direction: GENERIC_IMAGE_DIRECTION, matched: [] };
  return { direction: best.direction, matched: best.matched.slice(0, 3) };
}

function searchUrl(source: "unsplash" | "pexels", query: string, orientation: string): string {
  const slug = encodeURIComponent(query.trim().replace(/\s+/g, "-").toLowerCase());
  if (source === "unsplash") {
    const param = orientation === "landscape" ? "&orientation=landscape" : orientation === "portrait" ? "&orientation=portrait" : "";
    return `https://unsplash.com/s/photos/${slug}?license=free${param}`;
  }
  const param = orientation === "landscape" ? "landscape" : orientation === "portrait" ? "portrait" : "square";
  return `https://www.pexels.com/search/${slug}/?orientation=${param}`;
}

export function chooseImages(input: Input): Output {
  const { direction, matched } = matchDirection(input);
  const section = SECTION_ADJUSTMENTS[input.section];
  const orientationWord =
    input.orientation === "landscape" ? "wide 16:9 crop" : input.orientation === "portrait" ? "4:5 portrait crop" : "square 1:1 crop";

  const queries = [...new Set(direction.queries)].slice(0, Math.max(1, Math.min(input.count, 4)));
  if (matched.length > 0 && queries.length < input.count) {
    queries.push(`${input.niche} ${direction.keywords[0]}`);
  }

  const searches = queries.flatMap((query) => [
    {
      source: "unsplash" as const,
      query,
      url: searchUrl("unsplash", query, input.orientation),
      orientation: input.orientation,
    },
    {
      source: "pexels" as const,
      query,
      url: searchUrl("pexels", query, input.orientation),
      orientation: input.orientation,
    },
  ]);

  const altText = [
    direction.alt_template,
    ...queries.slice(0, 2).map((query) => `${titleCase(query)} — ${section.section} imagery for ${input.niche}`),
  ];

  const generationPrompt = [
    `Editorial photograph for a ${input.niche} website ${section.section} section.`,
    `Subject: ${direction.subject}.`,
    `Composition: ${section.composition}. ${orientationWord}.`,
    `Lighting: ${direction.lighting}.`,
    `Colour: ${direction.color_treatment}.`,
    `Style: ${direction.style}.`,
    `Avoid: ${direction.avoid.join(", ")}.`,
    "No text, no logos, no watermarks.",
  ].join(" ");

  return {
    query: { niche: input.niche, section: input.section, orientation: input.orientation },
    direction: {
      style: input.style ? `${direction.style}; requested style: ${input.style}` : direction.style,
      composition: section.composition,
      subject: direction.subject,
      lighting: direction.lighting,
      color_treatment: direction.color_treatment,
      avoid: direction.avoid,
    },
    searches,
    alt_text: altText,
    generation_prompt: generationPrompt,
    notes: [
      section.note,
      `Crop for ${orientationWord}; keep the subject out of the safe area where copy sits.`,
      "Prefer a real screenshot or product photo over stock whenever one exists — it converts better.",
      "Compress to WebP/AVIF, set explicit width and height, and lazy-load everything below the fold.",
      matched.length > 0 ? `Matched direction on: ${matched.join(", ")}.` : "Using the general business direction; pass a more specific niche for sharper queries.",
    ],
  };
}
