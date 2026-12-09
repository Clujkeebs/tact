import { escapeXml, n } from "./svg";

/**
 * Geometric logo marks drawn on a 64×64 grid. Each takes a primary and a
 * secondary colour and returns SVG elements, so the same symbol can be placed
 * in a lockup, an app icon or a creative. Shapes are built from few, bold
 * strokes so they still read at 16px.
 */

export type SymbolName = "stack" | "orbit" | "spark" | "wave" | "chevron" | "bracket" | "leaf" | "hex" | "bars";

export interface SymbolSpec {
  name: SymbolName;
  meaning: string;
  /** Words in an industry or vibe that make this symbol a good fit. */
  keywords: string[];
}

export const SYMBOLS: SymbolSpec[] = [
  { name: "stack", meaning: "four tiles — modular parts that fit together", keywords: ["developer", "api", "platform", "saas", "tool", "data", "design", "system", "modular", "technical"] },
  { name: "orbit", meaning: "a body and its orbit — a hub with things around it", keywords: ["ai", "network", "community", "space", "health", "calm", "connect", "social", "global"] },
  { name: "spark", meaning: "an eight-point spark — insight and energy", keywords: ["ai", "creative", "idea", "bright", "playful", "magic", "energy", "studio", "marketing"] },
  { name: "wave", meaning: "three waves — flow, rhythm and calm", keywords: ["wellness", "audio", "music", "water", "travel", "calm", "flow", "ocean", "warm"] },
  { name: "chevron", meaning: "nested chevrons — forward motion", keywords: ["logistics", "growth", "fast", "delivery", "fintech", "bold", "sport", "speed", "startup"] },
  { name: "bracket", meaning: "code brackets around a point — software with a centre", keywords: ["developer", "code", "api", "devtools", "engineering", "open source", "technical", "cli"] },
  { name: "leaf", meaning: "two arcs forming a leaf — growth and care", keywords: ["wellness", "health", "food", "sustainable", "green", "organic", "garden", "care", "eco"] },
  { name: "hex", meaning: "a cut hexagon — structure and trust", keywords: ["security", "fintech", "finance", "crypto", "infrastructure", "trust", "insurance", "institutional", "enterprise"] },
  { name: "bars", meaning: "rising bars — measurable progress", keywords: ["analytics", "finance", "data", "dashboard", "growth", "metrics", "invest", "budget", "accounting"] },
];

export function drawSymbol(name: SymbolName, primary: string, secondary: string): string {
  switch (name) {
    case "stack":
      return [
        `<rect x="6" y="6" width="23" height="23" rx="5" fill="${primary}"/>`,
        `<rect x="35" y="6" width="23" height="23" rx="5" fill="${secondary}"/>`,
        `<rect x="6" y="35" width="23" height="23" rx="5" fill="${secondary}"/>`,
        `<rect x="35" y="35" width="23" height="23" rx="5" fill="${primary}"/>`,
      ].join("");
    case "orbit":
      return [
        `<circle cx="32" cy="32" r="24" fill="none" stroke="${secondary}" stroke-width="5"/>`,
        `<circle cx="32" cy="32" r="11" fill="${primary}"/>`,
        `<circle cx="51" cy="17" r="6" fill="${primary}"/>`,
      ].join("");
    case "spark": {
      const points: string[] = [];
      for (let i = 0; i < 16; i += 1) {
        const angle = (Math.PI / 8) * i - Math.PI / 2;
        const radius = i % 2 === 0 ? (i % 4 === 0 ? 28 : 18) : 7;
        points.push(`${n(32 + Math.cos(angle) * radius)},${n(32 + Math.sin(angle) * radius)}`);
      }
      return `<polygon points="${points.join(" ")}" fill="${primary}"/><circle cx="32" cy="32" r="4" fill="${secondary}"/>`;
    }
    case "wave":
      return [0, 1, 2]
        .map(
          (row) =>
            `<path d="M6 ${18 + row * 14} q6.5 -8 13 0 t13 0 t13 0 t13 0" fill="none" stroke="${row === 1 ? primary : secondary}" stroke-width="6" stroke-linecap="round"/>`,
        )
        .join("");
    case "chevron":
      return [
        `<path d="M10 12 L30 32 L10 52" fill="none" stroke="${secondary}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`,
        `<path d="M30 12 L50 32 L30 52" fill="none" stroke="${primary}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`,
      ].join("");
    case "bracket":
      return [
        `<path d="M22 8 Q10 8 10 20 L10 26 Q10 32 4 32 Q10 32 10 38 L10 44 Q10 56 22 56" fill="none" stroke="${secondary}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`,
        `<path d="M42 8 Q54 8 54 20 L54 26 Q54 32 60 32 Q54 32 54 38 L54 44 Q54 56 42 56" fill="none" stroke="${secondary}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`,
        `<circle cx="32" cy="32" r="9" fill="${primary}"/>`,
      ].join("");
    case "leaf":
      return [
        `<path d="M12 52 C12 26 26 12 52 12 C52 38 38 52 12 52 Z" fill="${primary}"/>`,
        `<path d="M14 50 L44 20" fill="none" stroke="${secondary}" stroke-width="4" stroke-linecap="round"/>`,
      ].join("");
    case "hex":
      return [
        `<polygon points="32,4 56,18 56,46 32,60 8,46 8,18" fill="${primary}"/>`,
        `<polygon points="32,20 42,26 42,38 32,44 22,38 22,26" fill="${secondary}"/>`,
      ].join("");
    case "bars":
      return [
        `<rect x="8" y="36" width="12" height="20" rx="3" fill="${secondary}"/>`,
        `<rect x="26" y="24" width="12" height="32" rx="3" fill="${secondary}"/>`,
        `<rect x="44" y="8" width="12" height="48" rx="3" fill="${primary}"/>`,
      ].join("");
  }
}

/** Initials in a rounded square, for monogram concepts. */
export function drawMonogram(letters: string, primary: string, paper: string, fontFamily: string): string {
  const size = letters.length > 1 ? 26 : 34;
  return [
    `<rect x="2" y="2" width="60" height="60" rx="14" fill="${primary}"/>`,
    `<text x="32" y="${n(32 + size * 0.36)}" text-anchor="middle" font-family="${escapeXml(fontFamily)}" font-size="${size}" font-weight="700" fill="${paper}">${escapeXml(letters)}</text>`,
  ].join("");
}
