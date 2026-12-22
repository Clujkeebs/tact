import type { PaletteRoles } from "../../data/palettes";
import {
  adjustForContrast,
  contrastRatio,
  ensureUiContrast,
  hexToHsl,
  hslToHex,
  wcagLevel,
} from "../wcag";
import { deriveColors, directionById, rankDirections } from "./design-direction";
import { rankPalettes, type RankedPalette, type Scheme } from "./design-looks";
import { readSubject, type SubjectReading } from "./design-subject";
import type { z } from "zod";
import type { PickColorsInput, PickColorsOutput } from "./schemas";

type Input = z.infer<typeof PickColorsInput>;
type Output = z.infer<typeof PickColorsOutput>;
type Roles = PaletteRoles;
type RoleKey = keyof PaletteRoles;
type Palette = Output["palettes"][number];
type Support = Palette["support"];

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
  { pair: "textMuted on elevated", fg: "textMuted", bg: "elevated", target: 4.5 },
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

  // The accent as text: links, labels and figures. The accent itself may be too
  // light to read on the page, so the usable shade is returned beside it.
  const accentInk = deriveColors(roles).accentInk;

  const border = ensureUiContrast(roles.border, roles.background);
  if (border.color !== roles.border.toUpperCase()) adjusted = true;
  roles.border = border.color.toUpperCase();

  const measured = [
    ...TEXT_PAIRS.map((spec) => ({ pair: spec.pair, fg: roles[spec.fg], bg: roles[spec.bg] })),
    { pair: "accent ink on background", fg: accentInk, bg: roles.background },
    { pair: "accent ink on surface", fg: accentInk, bg: roles.surface },
  ];
  const contrast = measured.map((spec) => {
    const ratio = contrastRatio(spec.fg, spec.bg);
    return {
      pair: spec.pair,
      foreground: spec.fg,
      background: spec.bg,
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

function cssBlock(roles: Roles, support: Support, selector = ":root"): string {
  const lines = ROLE_ORDER.map((role) => {
    const kebab = role.replace(/[A-Z]/g, (char: string) => `-${char.toLowerCase()}`);
    return `  --color-${kebab}: ${roles[role]};`;
  });
  lines.push(`  --color-hairline: ${support.hairline};`, `  --color-accent-ink: ${support.accent_ink};`);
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

/** Why this palette, tied to the subject and the direction, or an honest "nothing matched". */
function rationaleFor(entry: RankedPalette, subject: SubjectReading, directionName: string): string {
  const { seed, moods, fits } = entry;
  const why =
    fits && subject.id
      ? `chosen for ${subject.label}${moods.length > 0 ? `, matching ${moods.join(", ")}` : ""}`
      : moods.length > 0
        ? `matches ${moods.join(", ")}`
        : `a wider option for the ${directionName} direction; no mood word matched it`;
  return `${seed.name}: ${why}.`;
}

function build(source: Roles, meta: Pick<Palette, "id" | "name" | "scheme" | "origin" | "rationale">): Palette {
  const { roles, contrast, wcag } = harmonizeRoles(source);
  const { hairline, accentInk } = deriveColors(roles);
  const support = { hairline, accent_ink: accentInk };
  return { ...meta, roles, support, contrast, wcag, css: cssBlock(roles, support), tailwind: tailwindConfig(roles) };
}

/** One ranked palette as pick_colors returns it; design_page uses the same function. */
export function paletteOut(entry: RankedPalette, subject: SubjectReading, directionName: string): Palette {
  return build((entry.scheme === "light" ? entry.seed.light : entry.seed.dark)!, {
    id: `${entry.seed.id}-${entry.scheme}`,
    name: entry.seed.name,
    scheme: entry.scheme,
    origin: entry.seed.origin,
    rationale: rationaleFor(entry, subject, directionName),
  });
}

/** A palette derived from the owner's colour. */
export function derivedPalette(baseColor: string, scheme: Scheme, brand?: string): Palette {
  const base = (baseColor.startsWith("#") ? baseColor : `#${baseColor}`).toUpperCase();
  return build(deriveRoles(base, scheme), {
    id: `derived-${base.slice(1).toLowerCase()}`,
    name: brand ? `${brand} palette` : `Derived from ${base}`,
    scheme,
    origin: `Derived from ${base}`,
    rationale: `Derived from ${base}: one accent hue on quiet surfaces, every text pair measured.`,
  });
}

export function pickColors(input: Input): Output {
  const schemes: Scheme[] = input.scheme === "both" ? ["light", "dark"] : [input.scheme];
  const subject = readSubject({ brief: input.brief, industry: input.industry });
  const mood = input.mood ?? "";
  const direction = (input.direction && directionById(input.direction)) || rankDirections(subject, mood)[0]!.direction;

  const palettes: Palette[] = [];
  if (input.base_color) palettes.push(derivedPalette(input.base_color, schemes[0]!, input.brand));

  const ranked = rankPalettes({ vibe: mood, industry: input.industry, subject, direction }, schemes);
  for (const entry of ranked) {
    if (palettes.length >= input.count) break;
    palettes.push(paletteOut(entry, subject, direction.name));
  }

  const top = palettes[0]!;
  const accentReads = top.support.accent_ink === top.roles.accent.toUpperCase();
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
      why: `${top.rationale} The ${top.contrast.length} listed text pairs measure ${top.wcag.worst_ratio}:1 or better. ${
        accentReads
          ? "The accent also reads as text on the page."
          : `The accent is for fills only: use ${top.support.accent_ink} (--color-accent-ink) for links and small text.`
      }${subject.id ? "" : " The subject was not recognised, so this rests on the mood alone: pass industry or brief for a closer match."}`,
    },
    next: [
      "Apply roles to semantic tokens: background for page, surface for cards, elevated for menus, hairline for quiet rules, border for controls",
      `pick_fonts with the same mood and direction "${direction.id}" so type and colour share a point of view`,
      "audit_page after implementing, to verify hierarchy and colour usage in context",
    ],
  };
}
