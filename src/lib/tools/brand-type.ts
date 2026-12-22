import { hasOutlines } from "./logo-type";
import { pickFonts } from "./pick-fonts";
import { PickFontsInput } from "./schemas";

/**
 * The typefaces for a brand asset: pick_fonts' best match among the faces Tact
 * holds outlines for. A logo or an ad is an image file, and an image file
 * cannot load a web font, so a slightly lower match that can be drawn is worth
 * more than the best match that falls back to whatever the machine has.
 */
export function brandFonts(input: { vibe: string; industry?: string; use_case?: "landing" }) {
  const pairs = pickFonts(PickFontsInput.parse({ ...input, count: 3 })).pairs;
  const drawn = pairs.find((pair) => hasOutlines(pair.heading.family, "heading"));
  const best = pairs.find((pair) => hasOutlines(pair.heading.family, "heading") && hasOutlines(pair.body.family, "body")) ?? drawn ?? pairs[0];
  const relative = hasOutlines(best.heading.family, "heading") ? undefined : RELATIVES[best.heading.family];
  if (!relative) return best;
  const heading700 = `https://fonts.googleapis.com/css2?family=${relative.replace(/ /g, "+")}:wght@700&display=swap`;
  return { ...best, heading: { ...best.heading, family: relative, stack: best.heading.stack.replace(best.heading.family, relative), weights: [700], google_fonts_url: heading700 } };
}

/**
 * For a heading face with no outlines yet, the nearest one in structure that has
 * them. Run scripts/logo-fonts.mjs after adding a pair to pick_fonts and its
 * entry here stops being used.
 */
const RELATIVES: Record<string, string> = {
  "Red Hat Display": "Outfit",
  "Public Sans": "Libre Franklin",
  "Hanken Grotesk": "Schibsted Grotesk",
  "Bebas Neue": "Oswald",
  "Young Serif": "Bitter",
  "Source Serif 4": "Newsreader",
  "Space Mono": "JetBrains Mono",
  "Libre Caslon Text": "Libre Baskerville",
  Fredoka: "Quicksand",
  Geist: "Figtree",
  Lexend: "Outfit",
  Marcellus: "Cormorant Garamond",
  "Baloo 2": "Nunito",
  "Big Shoulders Display": "Barlow Condensed",
  "IBM Plex Mono": "JetBrains Mono",
  Alegreya: "Crimson Pro",
  Literata: "Merriweather",
  Gabarito: "Outfit",
  "Archivo Black": "Archivo",
  "Atkinson Hyperlegible": "Cabin",
  "EB Garamond": "Crimson Pro",
};

/** A body face Tact can always draw, for a pair whose own body face has no outlines. */
export const PLAIN_BODY = "Inter";

/** Colours and materials people name in a brief. A bell founder who says bronze should not be handed violet. */
const NAMED_COLOURS: [RegExp, string][] = [
  [/\bbronzes?\b/, "#8A5A2B"], [/\bcopper\b/, "#A6522B"], [/\bbrass\b/, "#94701C"], [/\b(?:gold|golden|gilt|gilded)\b/, "#94701C"], [/\b(?:steel|pewter|slate|graphite)\b/, "#46586B"],
  [/\b(?:candle-?lit|candlelight|amber|firelit|fireside)\b/, "#A85F12"], [/\bhoney\b/, "#B0730C"], [/\b(?:mustard|ochre)\b/, "#96700F"], [/\bneon pink\b|\bhot pink\b|\bfuchsia\b|\bmagenta\b/, "#D6187F"],
  [/\bneon green\b|\blime\b/, "#4D8A00"], [/\bneon\b/, "#C4168C"], [/\b(?:pink|blush)\b/, "#C93F75"], [/\brose\b/, "#B33A5E"], [/\b(?:burgundy|oxblood|wine red|claret|maroon)\b/, "#7A1F33"], [/\b(?:red|scarlet|crimson)\b/, "#B8232F"],
  [/\bbrick\b/, "#9C3F2B"], [/\b(?:terracotta|rust|rusty)\b/, "#A84A28"], [/\b(?:orange|tangerine)\b/, "#C2500C"], [/\byellow\b/, "#8F6B00"], [/\b(?:forest|moss|mossy|pine|bottle green)\b/, "#2F5D3A"], [/\bsage\b/, "#56704F"], [/\bolive\b/, "#66691F"],
  [/\bemerald\b/, "#0B7A53"], [/\bgreen\b/, "#2C7A3F"], [/\b(?:teal|turquoise|petrol)\b/, "#0F6E73"], [/\b(?:coastal|seaside|sea|ocean|marine|nautical)\b/, "#1B6A87"], [/\bnavy\b|\bmidnight blue\b/, "#1E3A6B"], [/\bcobalt\b/, "#1F47B5"], [/\bblue\b/, "#2459B8"],
  [/\b(?:lavender|lilac)\b/, "#7A5CA8"], [/\b(?:plum|aubergine)\b/, "#6B2E5C"], [/\b(?:purple|violet)\b/, "#6D3BB0"], [/\b(?:chocolate|walnut|brown)\b/, "#6E4427"],
];

/** The first colour the brief names, unless it is named to be avoided ("no blue", "not pink"). */
export function namedColour(text: string): string | undefined {
  const said = text.toLowerCase();
  let first: { at: number; hex: string } | undefined;
  for (const [pattern, hex] of NAMED_COLOURS) {
    const at = said.search(pattern);
    if (at < 0 || /\b(?:no|not|never|without|avoid|avoiding|isn't|less)\s+(?:\w+\s+)?$/.test(said.slice(0, at)) || (first && first.at <= at)) continue;
    first = { at, hex };
  }
  return first?.hex;
}
