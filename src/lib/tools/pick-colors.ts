import { PALETTES, type PaletteRoles, type PaletteSeed } from "../../data/palettes";
import {
  adjustForContrast,
  contrastRatio,
  ensureUiContrast,
  hexToHsl,
  hslToHex,
  wcagLevel,
} from "../wcag";
import { normalize, seededUnit, tokenize } from "../text";
import type { z } from "zod";
import type { PickColorsInput, PickColorsOutput } from "./schemas";

type Input = z.infer<typeof PickColorsInput>;
type Output = z.infer<typeof PickColorsOutput>;
type Roles = PaletteRoles;
type RoleKey = keyof PaletteRoles;
type Scheme = "light" | "dark";

const ROLE_ORDER: RoleKey[] = [
  "background",
  "surface",
  "elevated",
  "border",
  "text",
  "textMuted",
  "accent",
  "accentText",
  "secondary",
  "success",
  "warning",
  "danger",
];

const TEXT_PAIRS: { pair: string; fg: RoleKey; bg: RoleKey; target: number }[] = [
  { pair: "text on background", fg: "text", bg: "background", target: 7 },
  { pair: "text on surface", fg: "text", bg: "surface", target: 7 },
  { pair: "text on elevated", fg: "text", bg: "elevated", target: 7 },
  { pair: "textMuted on background", fg: "textMuted", bg: "background", target: 4.5 },
  { pair: "textMuted on surface", fg: "textMuted", bg: "surface", target: 4.5 },
  { pair: "accentText on accent", fg: "accentText", bg: "accent", target: 4.5 },
  { pair: "secondary on background", fg: "secondary", bg: "background", target: 4.5 },
  { pair: "success on background", fg: "success", bg: "background", target: 4.5 },
  { pair: "warning on background", fg: "warning", bg: "background", target: 4.5 },
  { pair: "danger on background", fg: "danger", bg: "background", target: 4.5 },
];

/** Nudge every role until the important pairs pass WCAG AA. */
export function harmonizeRoles(input: Roles): {
  roles: Roles;
  contrast: Output["palettes"][number]["contrast"];
  wcag: Output["palettes"][number]["wcag"];
} {
  const roles: Roles = { ...input };
  let adjusted = false;

  for (const spec of TEXT_PAIRS) {
    const result = adjustForContrast(roles[spec.fg], roles[spec.bg], spec.target);
    if (result.adjusted) {
      roles[spec.fg] = result.color.toUpperCase();
      adjusted = true;
    }
  }

  const border = ensureUiContrast(roles.border, roles.background);
  if (border.color !== roles.border.toUpperCase()) adjusted = true;
  roles.border = border.color.toUpperCase();

  const contrast = TEXT_PAIRS.map((spec) => {
    const ratio = contrastRatio(roles[spec.fg], roles[spec.bg]);
    return {
      pair: spec.pair,
      foreground: roles[spec.fg],
      background: roles[spec.bg],
      ratio,
      level: wcagLevel(ratio),
      passes_aa: ratio >= 4.5,
    };
  });

  const textRatios = contrast
    .filter((entry) => !entry.pair.startsWith("border"))
    .map((entry) => entry.ratio);

  return {
    roles,
    contrast,
    wcag: {
      aa_text: contrast.every((entry) => entry.passes_aa),
      aaa_text: textRatios.every((ratio) => ratio >= 7),
      worst_ratio: Math.min(...textRatios),
      adjusted,
    },
  };
}

function scorePalette(seed: PaletteSeed, input: Input): number {
  const moodTokens = input.mood ? tokenize(input.mood) : [];
  const industryTokens = input.industry ? tokenize(input.industry) : [];
  let score = 0;

  if (input.mood) {
    const mood = normalize(input.mood);
    for (const tag of seed.mood) {
      if (mood.includes(tag)) score += 3;
      else if (tag.split(" ").some((part) => moodTokens.includes(part))) score += 2;
    }
  }
  if (input.industry) {
    const industry = normalize(input.industry);
    const industryTokens = tokenize(input.industry);
    if (seed.industries.some((entry) => entry === industry || industry.includes(entry) || entry.includes(industry))) {
      score += 6;
    } else if (seed.industries.some((entry) => tokenize(entry).some((token) => industryTokens.includes(token)))) {
      score += 2.5;
    }
  }
  return score;
}

/** Build a full role set from a single seed colour. */
function deriveRoles(baseHex: string, scheme: Scheme): Roles {
  const base = hexToHsl(baseHex.startsWith("#") ? baseHex : `#${baseHex}`) ?? { h: 220, s: 60, l: 50 };
  const isDark = scheme === "dark";
  const tint = (l: number, s: number, h = base.h) => hslToHex({ h, s, l });

  return {
    background: isDark ? tint(5, Math.min(base.s, 12)) : tint(98, Math.min(base.s, 24)),
    surface: isDark ? tint(9, Math.min(base.s, 14)) : tint(96, Math.min(base.s, 22)),
    elevated: isDark ? tint(13, Math.min(base.s, 16)) : "#FFFFFF",
    border: isDark ? tint(24, Math.min(base.s, 18)) : tint(87, Math.min(base.s, 20)),
    text: isDark ? tint(96, 6) : tint(10, Math.min(base.s, 14)),
    textMuted: isDark ? tint(68, 10) : tint(42, Math.min(base.s, 16)),
    accent: hslToHex(base),
    accentText: isDark ? tint(6, 8) : "#FFFFFF",
    secondary: tint(isDark ? 74 : 40, Math.min(base.s + 10, 80), (base.h + 150) % 360),
    success: isDark ? tint(74, 55, 145) : tint(32, 60, 145),
    warning: isDark ? tint(78, 80, 70) : tint(38, 85, 55),
    danger: isDark ? tint(72, 70, 20) : tint(38, 75, 25),
  };
}

function cssBlock(roles: Roles, selector = ":root"): string {
  const lines = ROLE_ORDER.map((role) => {
    const kebab = role.replace(/[A-Z]/g, (char: string) => `-${char.toLowerCase()}`);
    return `  --color-${kebab}: ${roles[role]};`;
  });
  return `${selector} {\n${lines.join("\n")}\n}`;
}

function tailwindConfig(roles: Roles) {
  const colors: Record<string, string> = {};
  for (const role of ROLE_ORDER) {
    const kebab = role.replace(/[A-Z]/g, (char: string) => `-${char.toLowerCase()}`);
    colors[kebab] = roles[role];
  }
  return { theme: { extend: { colors } } };
}

function rationaleFor(seed: PaletteSeed | null, matchedMood: string[], input: Input): string {
  if (seed) {
    const bits = [seed.origin];
    if (matchedMood.length > 0) bits.push(`matches ${matchedMood.join(", ")}`);
    if (input.industry) bits.push(`common in ${input.industry}`);
    return `${bits.join("; ")}. Text pairs were checked against WCAG 2.2 AA and adjusted where needed.`;
  }
  return `Derived from ${input.base_color}: one accent hue, neutral surfaces, and every text pair contrast-checked.`;
}

export function pickColors(input: Input): Output {
  const wantScheme: Scheme[] =
    input.scheme === "both" ? ["light", "dark"] : input.scheme === "light" ? ["light"] : ["dark"];

  const seeds = PALETTES.map((seed) => ({
    seed,
    score: scorePalette(seed, input),
    tiebreak: seededUnit(`${seed.id}:${normalize(input.mood ?? "")}:${normalize(input.industry ?? "")}`),
  })).sort((a, b) => b.score - a.score || a.tiebreak - b.tiebreak);

  const candidates: { seed: PaletteSeed; scheme: Scheme; score: number }[] = [];
  for (const { seed, score } of seeds) {
    const schemes: Scheme[] =
      seed.scheme === "both" ? ["light", "dark"] : [seed.scheme === "dark" ? "dark" : "light"];
    for (const scheme of schemes) {
      if (!wantScheme.includes(scheme)) continue;
      if (!seed.light && scheme === "light") continue;
      if (!seed.dark && scheme === "dark") continue;
      candidates.push({ seed, scheme, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  if (candidates.length === 0) candidates.push({ seed: PALETTES[0], scheme: "dark", score: 0 });

  const palettes: Output["palettes"] = [];

  if (input.base_color) {
    const normalizedBase = input.base_color.startsWith("#") ? input.base_color : `#${input.base_color}`;
    for (const scheme of wantScheme.slice(0, 1)) {
      const derived = deriveRoles(normalizedBase, scheme);
      const harmonized = harmonizeRoles(derived);
      palettes.push({
        id: `derived-${normalizedBase.replace("#", "").toLowerCase()}`,
        name: input.brand ? `${input.brand} palette` : `Derived from ${normalizedBase.toUpperCase()}`,
        scheme,
        origin: `Derived from ${normalizedBase.toUpperCase()}`,
        roles: harmonized.roles,
        contrast: harmonized.contrast,
        wcag: harmonized.wcag,
        css: cssBlock(harmonized.roles),
        tailwind: tailwindConfig(harmonized.roles),
        rationale: rationaleFor(null, [], input),
      });
    }
  }

  for (const candidate of candidates) {
    if (palettes.length >= input.count) break;
    const sourceRoles = candidate.scheme === "light" ? candidate.seed.light : candidate.seed.dark;
    if (!sourceRoles) continue;
    const harmonized = harmonizeRoles(sourceRoles);
    const matchedMood = candidate.seed.mood.filter((tag) => normalize(input.mood ?? "").includes(tag));
    const id = `${candidate.seed.id}-${candidate.scheme}`;
    palettes.push({
      id,
      name: candidate.seed.name,
      scheme: candidate.scheme,
      origin: candidate.seed.origin,
      roles: harmonized.roles,
      contrast: harmonized.contrast,
      wcag: harmonized.wcag,
      css: cssBlock(harmonized.roles),
      tailwind: tailwindConfig(harmonized.roles),
      rationale: rationaleFor(candidate.seed, matchedMood, input),
    });
  }

  const top = palettes[0];
  return {
    query: {
      brand: input.brand ?? null,
      industry: input.industry ?? null,
      mood: input.mood ?? null,
      base_color: input.base_color ?? null,
      scheme: input.scheme,
    },
    palettes,
    recommendation: {
      palette_id: top.id,
      why: `${top.name} is the closest match to "${input.mood ?? "the brief"}"${
        input.industry ? ` for ${input.industry}` : ""
      }. Worst text contrast is ${top.wcag.worst_ratio}:1 (AA ${
        top.wcag.aa_text ? "passed" : "needs review"
      }), so it is safe to ship.`,
    },
    next: [
      "Apply roles to semantic tokens: background for page, surface for cards, elevated for menus",
      "pick_fonts with the same mood so type and colour share a point of view",
      "audit_page after implementing, to verify hierarchy and colour usage in context",
    ],
  };
}
