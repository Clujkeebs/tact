/**
 * Small text utilities shared by the tools. Deterministic, dependency-free.
 */

const STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "for",
  "with",
  "to",
  "of",
  "in",
  "on",
  "at",
  "by",
  "from",
  "that",
  "this",
  "is",
  "are",
  "be",
  "it",
  "we",
  "our",
  "your",
  "you",
  "my",
  "me",
  "i",
  "as",
  "but",
  "so",
  "if",
  "than",
  "then",
  "very",
  "really",
  "just",
  "like",
  "more",
  "most",
  "some",
  "any",
  "all",
  "can",
  "will",
  "should",
  "would",
  "could",
  "have",
  "has",
  "had",
  "do",
  "does",
  "did",
  "not",
  "no",
  "yes",
]);

export const US_STATES = ["AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY"];

export function normalize(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

export function tokenize(value: string): string[] {
  return normalize(value)
    .split(/[^a-z0-9+#.]+/)
    .map((t) => t.replace(/^\.+|\.+$/g, ""))
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

/** Jaccard-ish overlap score between a query and a tag list, 0..1. */
export function tagScore(queryTokens: string[], tags: string[]): number {
  if (queryTokens.length === 0 || tags.length === 0) return 0;
  let hits = 0;
  for (const tag of tags) {
    const tagTokens = tokenize(tag);
    if (tagTokens.length === 0) continue;
    if (tagTokens.every((t) => queryTokens.includes(t))) {
      hits += tagTokens.length > 1 ? 1.5 : 1;
    } else if (tagTokens.some((t) => queryTokens.includes(t))) {
      hits += 0.5;
    }
  }
  return hits / Math.max(3, tags.length * 0.6);
}

export function titleCase(value: string): string {
  return value
    .split(" ")
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

export function slugify(value: string): string {
  return normalize(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export function words(value: string): number {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

/** Deterministic pseudo-random number in [0,1) derived from a seed string (FNV-1a). */
export function seededUnit(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 100000) / 100000;
}

/** Google Fonts CSS2 URL for one or more families. */
export function googleFontsUrl(
  families: { family: string; weights: number[] }[],
): string {
  const parts = families.map(({ family, weights }) => {
    const name = family.trim().replace(/ /g, "+");
    const sorted = [...new Set(weights)].sort((a, b) => a - b);
    if (sorted.length === 1 && sorted[0] === 400) return `family=${name}`;
    return `family=${name}:wght@${sorted.join(";")}`;
  });
  return `https://fonts.googleapis.com/css2?${parts.join("&")}&display=swap`;
}

export function fontStack(family: string, category: string): string {
  const fallbacks: Record<string, string> = {
    serif: "ui-serif, Georgia, 'Times New Roman', serif",
    sans: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
    display: "ui-sans-serif, system-ui, sans-serif",
    mono: "ui-monospace, SFMono-Regular, Menlo, monospace",
    slab: "ui-serif, Georgia, serif",
  };
  return `"${family}", ${fallbacks[category] ?? fallbacks.sans}`;
}

/** Convert a hex colour to "r g b" for Tailwind v4 / CSS space syntax. */
export function hexToRgbChannels(hex: string): string {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)).join(" ");
}
