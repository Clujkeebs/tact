import {
  GENERIC_IMAGE_DIRECTION,
  IMAGE_DIRECTIONS,
  SECTION_ADJUSTMENTS,
  type ImageDirectionSeed,
} from "../../data/image-directions";
import { cleanText, plainSubject, readSubject, type SubjectReading } from "./design-subject";
import type { z } from "zod";
import type { ChooseImagesInput, ChooseImagesOutput } from "./schemas";

type Input = z.infer<typeof ChooseImagesInput>;
type Output = z.infer<typeof ChooseImagesOutput>;

/**
 * choose_images: art direction plus stock search queries.
 *
 * Returns queries rather than image URLs: stock URLs rot, and licensing belongs to
 * the caller. Every query is a plain search on Unsplash or Pexels, so an agent can
 * fetch results with either provider's API or hand the query to a human.
 */

interface Match {
  direction: ImageDirectionSeed;
  /** What matched, for the note. Empty when nothing did. */
  matched: string[];
}

const wholeWord = (text: string, key: string) => text.includes(` ${key} `) || text.includes(` ${key}s `);

/** The subject's own kind of picture wins, then a named keyword, then the picture usual for this kind of business. */
function matchDirection(niche: string, subject: SubjectReading): Match {
  const usual = subject.id ? IMAGE_DIRECTIONS.find(({ id }) => id === subject.image) : undefined;
  if (usual && (subject.topic || subject.image !== subject.seed.image)) return { direction: usual, matched: [subject.topic?.label ?? subject.label] };
  const text = ` ${cleanText(niche)} `;
  let best: Match | null = null;
  let bestScore = 0;
  for (const direction of IMAGE_DIRECTIONS) {
    const matched = direction.keywords.filter((keyword) => wholeWord(text, cleanText(keyword)));
    const score = matched.reduce((sum, keyword) => sum + keyword.length, 0) + (direction === usual ? 4 : 0);
    if (score > bestScore) {
      best = { direction, matched: matched.slice(0, 3) };
      bestScore = score;
    }
  }
  if (best) return best;
  return usual ? { direction: usual, matched: [subject.label] } : { direction: GENERIC_IMAGE_DIRECTION, matched: [] };
}

export function searchUrl(source: "unsplash" | "pexels", query: string, orientation: string): string {
  const slug = encodeURIComponent(query.trim().replace(/\s+/g, "-").toLowerCase());
  if (source === "unsplash") {
    const param = orientation === "landscape" ? "&orientation=landscape" : orientation === "portrait" ? "&orientation=portrait" : "";
    return `https://unsplash.com/s/photos/${slug}?license=free${param}`;
  }
  const param = orientation === "landscape" ? "landscape" : orientation === "portrait" ? "portrait" : "square";
  return `https://www.pexels.com/search/${slug}/?orientation=${param}`;
}

const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function imagesFor(input: Input, subject: SubjectReading): Output {
  const { direction, matched } = matchDirection(input.niche, subject);
  const plain = plainSubject(input.niche);
  const section = SECTION_ADJUSTMENTS[input.section];
  const orientationWord =
    input.orientation === "landscape" ? "wide 16:9 crop" : input.orientation === "portrait" ? "4:5 portrait crop" : "square 1:1 crop";

  const short = input.niche.trim().split(/\s+/).length <= 4 && !/[,.:]/.test(input.niche);
  const site = subject.id && short ? `a website for ${/^an? /i.test(input.niche) ? input.niche : `the ${input.niche} trade`}` : `a website for ${subject.id ? subject.label : plain}`;

  // The subject's own scene and search come first; the shared direction fills in.
  const scene = subject.id ? upperFirst(subject.scene) : direction.subject;
  const own = subject.shot ?? (matched.length === 0 ? plain : null);
  const queries = [...new Set([...(own ? [own] : []), ...direction.queries])];
  if (matched.length === 0) queries.push(...["people", "detail", "place"].map((word) => `${plain.split(" ").slice(0, 3).join(" ")} ${word}`));
  const used = queries.slice(0, Math.max(1, Math.min(input.count, 4)));

  const searches = used.flatMap((query) =>
    (["unsplash", "pexels"] as const).map((source) => ({
      source,
      query,
      url: searchUrl(source, query, input.orientation),
      orientation: input.orientation,
    })),
  );

  const generationPrompt = [
    `Photograph for the ${section.section} section of ${site}.`,
    `Subject: ${scene}.`,
    `Composition: ${section.composition}. ${upperFirst(orientationWord)}.`,
    `Lighting: ${direction.lighting}.`,
    `Colour: ${direction.color_treatment}.`,
    `Style: ${direction.style}${input.style ? `; the page is ${input.style}` : ""}.`,
    `Avoid: ${direction.avoid.join(", ")}.`,
    "No text, no logos, no watermarks.",
  ].join(" ");

  return {
    query: { niche: input.niche, section: input.section, orientation: input.orientation },
    direction: {
      style: input.style ? `${direction.style}; requested style: ${input.style}` : direction.style,
      composition: section.composition,
      subject: scene,
      lighting: direction.lighting,
      color_treatment: direction.color_treatment,
      avoid: direction.avoid,
    },
    searches,
    // Alt text describes the picture that is used, so these are patterns to
    // adapt to it, not captions for the search.
    alt_text: [...new Set([subject.id ? scene : direction.alt_template, direction.alt_template])],
    generation_prompt: generationPrompt,
    notes: [
      section.note,
      `Crop for ${orientationWord}. Write the alt text from the picture you use, not from the search.`,
      "A real photograph or screenshot of the business comes first; use stock only as a stand-in, and never present it as this place or its customers.",
      "Compress to WebP or AVIF, set width and height, and lazy-load everything below the fold.",
      matched.length > 0
        ? `Matched on: ${matched.join(", ")}.`
        : "The subject was not recognised, so the searches use your own words: pass a more specific niche for a real scene.",
    ],
  };
}

export function chooseImages(input: Input): Output {
  return imagesFor(input, readSubject({ industry: input.niche }));
}
