import { FONT_PAIRS, type FontPairSeed } from "../../data/font-pairs";
import { PALETTES, type PaletteSeed } from "../../data/palettes";
import { DESIGN_DIRECTIONS, type FontVoice } from "../../data/design-directions";
import { normalize, seededUnit, tokenize } from "../text";
import { hexToHsl } from "../wcag";
import { vibeTokens, voiceOf, type DesignDirection } from "./design-direction";
import type { SubjectReading } from "./design-subject";

/**
 * One ranking for type and one for colour, shared by pick_fonts, pick_colors and
 * design_page. The subject and the art direction carry most of the score, the
 * vibe moves it, and every list is ordered so that neighbours differ. The order
 * never depends on how many results were asked for.
 */

export interface LookBrief {
  vibe: string;
  industry?: string;
  useCase?: string;
  subject: SubjectReading;
  direction: DesignDirection;
}

export interface RankedPair {
  pair: FontPairSeed;
  score: number;
  voice: FontVoice;
  vibes: string[];
  /** True when the pairing's voice is one the subject or the direction asks for. */
  fits: boolean;
}

const DIRECTION_VOICE = [6, 4.5, 3, 2];
const SUBJECT_VOICE = [5, 4, 3, 2, 1];

const VOICE_LABEL: Record<FontVoice, string> = {
  oldstyle: "a bookish old-style serif",
  didone: "a high-contrast display serif",
  "soft-serif": "a soft, warm serif",
  slab: "a sturdy slab serif",
  grotesk: "a plain, direct grotesque",
  geometric: "a clean geometric sans",
  humanist: "an open humanist sans",
  rounded: "a friendly rounded sans",
  condensed: "a tall condensed face",
  display: "a characterful display face",
  mono: "a monospaced face",
  civic: "a plain public-service sans",
};
export const voiceLabel = (voice: FontVoice) => VOICE_LABEL[voice];

function industryPoints(entries: string[], industry: string | undefined): number {
  if (!industry) return 0;
  const wanted = normalize(industry);
  if (entries.some((entry) => entry === wanted || ` ${wanted} `.includes(` ${entry} `))) return 4;
  const tokens = tokenize(industry);
  return entries.some((entry) => tokenize(entry).some((token) => tokens.includes(token))) ? 1.5 : 0;
}

const overlap = (entries: string[], tags: string[]) => entries.filter((entry) => tags.includes(entry)).length;

/** Order by score, but push back a candidate that repeats what is already listed. */
function diversify<T extends { score: number }>(items: T[], repeat: (candidate: T, earlier: T, distance: number) => number): T[] {
  const left = [...items].sort((a, b) => b.score - a.score);
  const out: T[] = [];
  while (left.length > 0) {
    let best = 0;
    let bestScore = -Infinity;
    for (let index = 0; index < left.length; index += 1) {
      let score = left[index]!.score;
      if (score <= bestScore) break;
      // Six back is far enough: nobody compares the first look with the tenth.
      for (let back = 1; back <= Math.min(6, out.length); back += 1) score -= repeat(left[index]!, out[out.length - back]!, back);
      if (score > bestScore) {
        best = index;
        bestScore = score;
      }
    }
    out.push(left.splice(best, 1)[0]!);
  }
  return out;
}

export function rankFonts(brief: LookBrief, exclude: string[] = []): RankedPair[] {
  const { subject, direction, useCase } = brief;
  const tokens = vibeTokens(brief.vibe);
  const excluded = new Set(exclude.map((value) => normalize(value)));
  const seed = `${normalize(brief.vibe)}:${normalize(brief.industry ?? "")}:${subject.id ?? subject.salt}`;
  const interface_ = useCase === "docs" || useCase === "dashboard";

  const ranked = FONT_PAIRS.filter((pair) => ![pair.id, pair.heading, pair.body].some((name) => excluded.has(normalize(name)))).map((pair) => {
    const voice = voiceOf(pair);
    const vibes = pair.vibes.filter((tag) => tokens.includes(tag.replace(/\s+/g, "-")));
    const inDirection = direction.voices.indexOf(voice);
    const inSubject = subject.voices.indexOf(voice);
    let score = Math.min(vibes.length, 3) * 3;
    if (inDirection >= 0) score += DIRECTION_VOICE[inDirection] ?? 1.5;
    if (inSubject >= 0) score += SUBJECT_VOICE[inSubject] ?? 0.5;
    score += Math.min(2, overlap(pair.industries, subject.tags)) * 2 + industryPoints(pair.industries, brief.industry);
    if (useCase && (pair.useCases as string[]).includes(useCase)) score += 2;
    if (interface_) {
      if (pair.headingCategory === "sans" || pair.headingCategory === "mono") score += 4;
      if (pair.headingCategory === "display") score -= 6;
    }
    // Inter suits almost anything, which is why it must win on merit, not by default.
    if (pair.body === "Inter") score -= 1.5;
    score += seededUnit(`${pair.id}:${seed}`) * 1.2;
    return { pair, score, voice, vibes, fits: inDirection >= 0 || inSubject >= 0 };
  });

  return diversify(ranked, (a, b, distance) => {
    const fade = 1 / distance;
    return (
      (a.pair.heading === b.pair.heading ? 9 : 0) +
      (a.pair.body === b.pair.body ? 6 * Math.max(fade, 0.5) : 0) +
      (a.voice === b.voice ? 2 * fade : 0)
    );
  });
}

/* -------------------------------------------------------------------------- */
/* Colour                                                                      */
/* -------------------------------------------------------------------------- */

export type Scheme = "light" | "dark";

export interface RankedPalette {
  seed: PaletteSeed;
  scheme: Scheme;
  score: number;
  moods: string[];
  fits: boolean;
}

interface Tone {
  ground: string;
  accent: number;
  /** Cream paper with a rust accent, or near-black with an acid one. */
  stock: boolean;
}

function toneOf(seed: PaletteSeed, scheme: Scheme): Tone {
  const roles = scheme === "light" ? seed.light! : seed.dark!;
  const ground = hexToHsl(roles.background) ?? { h: 0, s: 0, l: 100 };
  const accent = hexToHsl(roles.accent) ?? { h: 0, s: 0, l: 50 };
  const warm = ground.h >= 20 && ground.h <= 62;
  const tinted = ground.s > 12;
  return {
    ground: ground.l > 97 || !tinted ? "plain" : warm ? "cream" : `tint-${Math.floor(ground.h / 60)}`,
    accent: accent.s < 12 ? -1 : Math.round(accent.h / 30) % 12,
    stock:
      (scheme === "light" && tinted && warm && (accent.h <= 32 || accent.h >= 350) && accent.s > 30) ||
      (scheme === "dark" && ground.l < 9 && accent.h > 55 && accent.h < 165 && accent.s > 65),
  };
}

const TONES = new Map<string, Tone>();
function tone(entry: { seed: PaletteSeed; scheme: Scheme }): Tone {
  const key = `${entry.seed.id}-${entry.scheme}`;
  let value = TONES.get(key);
  if (!value) TONES.set(key, (value = toneOf(entry.seed, entry.scheme)));
  return value;
}

const KNOWN_WORDS = new Set([
  ...FONT_PAIRS.flatMap((pair) => pair.vibes),
  ...PALETTES.flatMap((seed) => seed.mood),
  ...DESIGN_DIRECTIONS.flatMap((direction) => [...direction.vibes, ...direction.clashes]),
].map((word) => word.toLowerCase().replace(/\s+/g, "-")));

/** False when no word of the vibe moved the design, so the reply can say so. */
export const vibeUnderstood = (vibe: string) => vibeTokens(vibe).some((token) => KNOWN_WORDS.has(token));

/** Words that ask for the earthy cream look, or the acid terminal look, by name. */
const ASKS_FOR_STOCK = ["terracotta", "rust", "earthy", "cream", "clay", "acid", "neon", "terminal"];

export function rankPalettes(brief: LookBrief, schemes: Scheme[]): RankedPalette[] {
  const { subject, direction } = brief;
  const tokens = vibeTokens(brief.vibe);
  const seedKey = `${normalize(brief.vibe)}:${normalize(brief.industry ?? "")}:${subject.id ?? subject.salt}`;
  const asked = tokens.some((token) => ASKS_FOR_STOCK.includes(token));

  const heard = vibeUnderstood(brief.vibe);

  const ranked: RankedPalette[] = [];
  for (const seed of PALETTES) {
    const moods = seed.mood.filter((tag) => tokens.includes(tag.replace(/\s+/g, "-")));
    const family = seed.mood.reduce((best, tag) => {
      const at = subject.families.indexOf(tag);
      return at >= 0 ? Math.max(best, 5 - at * 0.7) : best;
    }, 0);
    const families = overlap(seed.mood, subject.families);
    const inDirection = overlap(seed.mood, direction.moods);
    const trade = overlap(seed.industries, subject.tags);
    // A palette made for this very trade beats one that only shares its mood.
    const named = subject.id !== null && seed.industries.includes(subject.tags[0]!);
    const barred = subject.bar.length > 0 && (subject.bar.includes(seed.id) || overlap(seed.mood, subject.bar) > 0);
    for (const scheme of schemes) {
      if (!(scheme === "light" ? seed.light : seed.dark)) continue;
      let score = Math.min(moods.length, 3) * 2.5;
      score += Math.max(0, family) + Math.min(2, families) * 0.75;
      score += Math.min(2, inDirection) * 2.5;
      score += Math.min(2, trade) * 2 + industryPoints(seed.industries, brief.industry);
      if (named) score += 2;
      // Made for this exact subject, as long as the vibe allows it: a loud studio is not dressed as a calm one.
      if ((moods.length > 0 || !heard) && subject.id !== null && seed.industries.includes(subject.id)) score += 1.5;
      if (barred) score -= 20;
      if (!asked && tone({ seed, scheme }).stock) score -= 4;
      score += seededUnit(`${seed.id}:${seedKey}`) * 1.2;
      ranked.push({ seed, scheme, score, moods, fits: families > 0 || trade > 0 });
    }
  }

  return diversify(ranked, (a, b, distance) => {
    const one = tone(a);
    const two = tone(b);
    const fade = 1 / distance;
    return (
      (a.seed.id === b.seed.id ? 6 : 0) +
      (one.accent === two.accent ? 3.5 * Math.max(fade, 0.4) : 0) +
      (one.ground === two.ground && one.ground !== "plain" ? 2 * Math.max(fade, 0.4) : 0) +
      (one.stock && two.stock ? 3 : 0)
    );
  });
}
