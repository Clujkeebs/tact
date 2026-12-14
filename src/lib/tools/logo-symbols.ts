import { hashString, n } from "./svg";

/**
 * Logo marks drawn on a 64×64 grid. Every mark is one colour: depth comes from
 * tints of that colour (fill-opacity), never a second hue, so a mark stays
 * harmonious on any palette and survives being printed in a single ink. Shapes
 * are few and bold so they still read at 16px.
 */

export type SymbolName =
  | "stack"
  | "orbit"
  | "spark"
  | "wave"
  | "chevron"
  | "bracket"
  | "leaf"
  | "hex"
  | "bars"
  | "loop"
  | "arc"
  | "peak"
  | "bloom"
  | "grid";

export interface SymbolSpec {
  name: SymbolName;
  meaning: string;
  /** Words in an industry or vibe that make this symbol a good fit. */
  keywords: string[];
}

export const SYMBOLS: SymbolSpec[] = [
  { name: "stack", meaning: "a pinwheel of four quarter-turns — parts that lock together and move", keywords: ["developer", "api", "platform", "saas", "tool", "design", "system", "modular", "technical"] },
  { name: "orbit", meaning: "a core with a satellite on an open ring — a hub with things around it", keywords: ["ai", "network", "community", "space", "connect", "social", "global", "agent"] },
  { name: "spark", meaning: "a four-point spark with a smaller echo — insight and energy", keywords: ["ai", "creative", "idea", "bright", "playful", "magic", "energy", "studio", "marketing"] },
  { name: "wave", meaning: "three waves fading out — flow, rhythm and calm", keywords: ["audio", "music", "water", "travel", "calm", "flow", "ocean", "podcast", "sleep"] },
  { name: "chevron", meaning: "two solid chevrons — forward motion", keywords: ["logistics", "fast", "delivery", "bold", "sport", "speed", "startup", "shipping", "freight"] },
  { name: "bracket", meaning: "a prompt and a cursor — software you talk to", keywords: ["developer", "code", "api", "devtools", "engineering", "open source", "technical", "cli", "terminal"] },
  { name: "leaf", meaning: "two leaves from one stem — growth and care", keywords: ["wellness", "health", "food", "sustainable", "green", "organic", "garden", "care", "eco", "warm"] },
  { name: "hex", meaning: "a cube seen from its corner — structure and trust", keywords: ["security", "fintech", "crypto", "infrastructure", "trust", "insurance", "institutional", "enterprise", "storage"] },
  { name: "bars", meaning: "three bars cut along one rising line — measurable progress", keywords: ["analytics", "finance", "dashboard", "growth", "metrics", "invest", "budget", "accounting", "bookkeeping"] },
  { name: "loop", meaning: "two linked rings — a connection that holds", keywords: ["payments", "partner", "sync", "integration", "crm", "marketplace", "link", "exchange", "friendly"] },
  { name: "arc", meaning: "three arcs spreading from one point — a signal reaching out", keywords: ["broadcast", "wireless", "signal", "radio", "outreach", "email", "news", "media", "telecom", "modern"] },
  { name: "peak", meaning: "two peaks, one in front — a climb with a clear summit", keywords: ["outdoor", "fitness", "adventure", "coaching", "goals", "education", "consulting", "confident", "real estate"] },
  { name: "bloom", meaning: "six overlapping petals — many parts, one flower", keywords: ["beauty", "skincare", "luxury", "premium", "florist", "spa", "yoga", "elegant", "boutique", "editorial"] },
  { name: "grid", meaning: "nine dots growing toward a corner — data resolving into a pattern", keywords: ["data", "ai", "machine learning", "research", "science", "database", "clean", "minimal", "lab"] },
];

/** Symbols ordered by how well their keywords match a brief; ties break by brand so two brands differ. */
export function rankSymbols(brand: string, industry?: string, vibe?: string): SymbolName[] {
  const text = `${industry ?? ""} ${vibe ?? ""}`.toLowerCase();
  return SYMBOLS.map((symbol) => ({
    name: symbol.name,
    score: symbol.keywords.filter((word) => text.includes(word)).length,
    tiebreak: hashString(`${symbol.name}:${brand.toLowerCase()}`),
  }))
    .sort((a, b) => b.score - a.score || a.tiebreak - b.tiebreak)
    .map((entry) => entry.name);
}

const f = (opacity: number) => (opacity >= 1 ? "" : ` fill-opacity="${opacity}"`);
const s = (opacity: number) => (opacity >= 1 ? "" : ` stroke-opacity="${opacity}"`);

function point(cx: number, cy: number, radius: number, degrees: number): string {
  const angle = (degrees * Math.PI) / 180;
  return `${n(cx + Math.cos(angle) * radius)} ${n(cy + Math.sin(angle) * radius)}`;
}

/** Clockwise arc from `from` to `to`, in degrees (0 = east, 90 = south). */
function arcPath(cx: number, cy: number, radius: number, from: number, to: number): string {
  const large = (to - from + 360) % 360 > 180 ? 1 : 0;
  return `M${point(cx, cy, radius, from)} A${radius} ${radius} 0 ${large} 1 ${point(cx, cy, radius, to)}`;
}

/** A four-point star whose sides curve in toward the centre. */
function star(cx: number, cy: number, radius: number): string {
  const k = radius * 0.1;
  return `M${n(cx)} ${n(cy - radius)} Q${n(cx + k)} ${n(cy - k)} ${n(cx + radius)} ${n(cy)} Q${n(cx + k)} ${n(cy + k)} ${n(cx)} ${n(cy + radius)} Q${n(cx - k)} ${n(cy + k)} ${n(cx - radius)} ${n(cy)} Q${n(cx - k)} ${n(cy - k)} ${n(cx)} ${n(cy - radius)}Z`;
}

/**
 * `secondary` is accepted for compatibility with older callers and is no longer
 * drawn: a second hue is what made marks clash with their palette.
 */
export function drawSymbol(name: SymbolName, primary: string, _secondary?: string): string {
  const c = primary;
  switch (name) {
    case "stack": {
      const blade = "M5 5H30V30A25 25 0 0 1 5 5Z";
      return [0, 90, 180, 270]
        .map((turn, index) => `<path d="${blade}" transform="rotate(${turn} 32 32)" fill="${c}"${f(index % 2 === 0 ? 1 : 0.5)}/>`)
        .join("");
    }
    case "orbit":
      return [
        `<path d="${arcPath(32, 32, 24, -20, 250)}" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round"${s(0.45)}/>`,
        `<circle cx="32" cy="32" r="11" fill="${c}"/>`,
        `<circle cx="${point(32, 32, 24, -65).split(" ")[0]}" cy="${point(32, 32, 24, -65).split(" ")[1]}" r="6.5" fill="${c}"/>`,
      ].join("");
    case "spark":
      return `<path d="${star(27, 37, 25)}" fill="${c}"/><path d="${star(51, 13, 11)}" fill="${c}"${f(0.5)}/>`;
    case "wave":
      return [1, 0.65, 0.35]
        .map(
          (opacity, row) =>
            `<path d="M6 ${20 + row * 14}q6.5 -9 13 0t13 0t13 0t13 0" fill="none" stroke="${c}" stroke-width="6.5" stroke-linecap="round"${s(opacity)}/>`,
        )
        .join("");
    case "chevron":
      return [
        `<polygon points="4,10 20,10 38,32 20,54 4,54 22,32" fill="${c}"${f(0.45)}/>`,
        `<polygon points="26,10 42,10 60,32 42,54 26,54 44,32" fill="${c}"/>`,
      ].join("");
    case "bracket":
      return [
        `<path d="M10 16L28 31L10 46" fill="none" stroke="${c}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`,
        `<path d="M36 47H55" fill="none" stroke="${c}" stroke-width="9" stroke-linecap="round"${s(0.5)}/>`,
      ].join("");
    case "leaf":
      return [
        `<path d="M30 58C8 50 4 28 12 6C32 12 40 34 30 58Z" fill="${c}"/>`,
        `<path d="M36 58C56 54 62 38 58 20C44 24 34 40 36 58Z" fill="${c}"${f(0.5)}/>`,
      ].join("");
    case "hex":
      return [
        `<polygon points="32,5 55,18.5 32,32 9,18.5" fill="${c}"/>`,
        `<polygon points="8,21 30.5,34 30.5,60 8,47" fill="${c}"${f(0.7)}/>`,
        `<polygon points="56,21 56,47 33.5,60 33.5,34" fill="${c}"${f(0.4)}/>`,
      ].join("");
    case "bars":
      return [
        `<polygon points="7,57 7,42 21,34 21,57" fill="${c}"${f(0.4)}/>`,
        `<polygon points="25,57 25,31.5 39,23.5 39,57" fill="${c}"${f(0.7)}/>`,
        `<polygon points="43,57 43,21 57,13 57,57" fill="${c}"/>`,
      ].join("");
    case "loop":
      return [
        `<circle cx="22.5" cy="32" r="15" fill="none" stroke="${c}" stroke-width="7"/>`,
        `<circle cx="41.5" cy="32" r="15" fill="none" stroke="${c}" stroke-width="7"${s(0.5)}/>`,
      ].join("");
    case "arc":
      return [
        `<circle cx="12" cy="52" r="6" fill="${c}"/>`,
        `<path d="${arcPath(12, 52, 18, -90, 0)}" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round"/>`,
        `<path d="${arcPath(12, 52, 31, -90, 0)}" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round"${s(0.65)}/>`,
        `<path d="${arcPath(12, 52, 44, -90, 0)}" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round"${s(0.35)}/>`,
      ].join("");
    case "peak":
      return [
        `<path d="M3 55L25 13Q27 10 29 13L51 55Z" fill="${c}"${f(0.45)}/>`,
        `<path d="M27 55L43 28Q45 25 47 28L62 55Z" fill="${c}"/>`,
      ].join("");
    case "bloom":
      return [0, 60, 120, 180, 240, 300]
        .map((turn) => `<ellipse cx="32" cy="17" rx="9" ry="14" transform="rotate(${turn} 32 32)" fill="${c}"${f(0.55)}/>`)
        .join("");
    case "grid": {
      const dots: string[] = [];
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 3; col += 1) {
          const weight = col + (2 - row); // 0 at bottom-left, 4 at top-right
          dots.push(`<circle cx="${12 + col * 20}" cy="${12 + row * 20}" r="${n(3.2 + weight * 1.35)}" fill="${c}"${f(Math.min(1, Math.round((0.4 + weight * 0.15) * 100) / 100))}/>`);
        }
      }
      return dots.join("");
    }
  }
}

/* ------------------------------------------------------------ lettermarks */

/** Single-stroke skeletons for A–Z on the 64 grid, drawn between x 12–52, y 12–52. */
const LETTERS: Record<string, string> = {
  A: "M13 52L32 12L51 52M21.5 38H42.5",
  B: "M18 12V52M18 12H33A10 10 0 0 1 33 32H18M33 32H35A10 10 0 0 1 35 52H18",
  C: "M47.3 19.1A20 20 0 1 0 47.3 44.9",
  D: "M17 12V52H28A20 20 0 0 0 28 12H17",
  E: "M46 12H19V52H46M19 32H40",
  F: "M46 12H19V52M19 32H40",
  G: "M47.3 19.1A20 20 0 1 0 52 32H35",
  H: "M16 12V52M48 12V52M16 32H48",
  I: "M32 12V52M22 12H42M22 52H42",
  J: "M42 12V38A13 13 0 0 1 16 38",
  K: "M18 12V52M47 12L18 35M29 27L49 52",
  L: "M20 12V52H47",
  M: "M12 52V12L32 38L52 12V52",
  N: "M16 52V12L48 52V12",
  O: "M52 32A20 20 0 1 1 12 32A20 20 0 1 1 52 32Z",
  P: "M18 52V12H34A11.5 11.5 0 0 1 34 35H18",
  Q: "M52 32A20 20 0 1 1 12 32A20 20 0 1 1 52 32ZM38 38L53 53",
  R: "M18 52V12H34A11.5 11.5 0 0 1 34 35H18M32 35L48 52",
  S: "M46 20C44 8 18 8 18 21C18 34 46 30 46 43C46 56 20 56 17 44",
  T: "M12 12H52M32 12V52",
  U: "M16 12V36A16 16 0 0 0 48 36V12",
  V: "M12 12L32 52L52 12",
  W: "M7 12L19 52L32 22L45 52L57 12",
  X: "M14 12L50 52M50 12L14 52",
  Y: "M12 12L32 34L52 12M32 34V52",
  Z: "M14 12H50L14 52H50",
};

export const LETTERMARK_STYLES = ["tile", "line", "ring", "disc"] as const;
export type LettermarkStyle = (typeof LETTERMARK_STYLES)[number];

export function hasLetterform(letter: string): boolean {
  return letter.toUpperCase() in LETTERS;
}

const SQUIRCLE = "M32 2C54 2 62 10 62 32C62 54 54 62 32 62C10 62 2 54 2 32C2 10 10 2 32 2Z";

/**
 * A constructed lettermark: the brand's initial drawn as one geometric stroke.
 * `soft` rounds the ends and joins; without it they are cut square.
 */
export function drawLettermark(letter: string, style: LettermarkStyle, primary: string, paper: string, soft: boolean): string {
  const d = LETTERS[letter.toUpperCase()];
  if (!d) return "";
  const ends = soft ? `stroke-linecap="round" stroke-linejoin="round"` : `stroke-linecap="butt" stroke-linejoin="miter" stroke-miterlimit="6"`;
  const stroke = (color: string, width: number, extra = "") => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" ${ends}${extra}/>`;
  switch (style) {
    case "tile":
      return `<path d="${SQUIRCLE}" fill="${primary}"/><g transform="translate(32 32) scale(0.66) translate(-32 -32)">${stroke(paper, 9.5)}</g>`;
    case "ring":
      return `<circle cx="32" cy="32" r="29" fill="none" stroke="${primary}" stroke-width="3.5"/><g transform="translate(32 32) scale(0.58) translate(-32 -32)">${stroke(primary, 10)}</g>`;
    case "disc":
      return `<circle cx="32" cy="32" r="30" fill="${primary}"/><g transform="translate(32 32) scale(0.6) translate(-32 -32)">${stroke(paper, 10)}</g>`;
    case "line":
      return `<g transform="translate(32 32) scale(1.12) translate(-32 -32)">${stroke(primary, 8)}</g>`;
  }
}

/** Glyph outlines (in 1000-unit em space, baseline at y=0) set in a squircle tile. */
export function drawGlyphTile(glyphs: { d: string; x: number }[], width: number, cap: number, primary: string, paper: string): string {
  const scale = Math.min(34 / cap, 40 / Math.max(width, 1));
  const x = 32 - (width * scale) / 2;
  const y = 32 + (cap * scale) / 2;
  return `<path d="${SQUIRCLE}" fill="${primary}"/><g transform="translate(${n(x)} ${n(y)}) scale(${Number(scale.toFixed(5))})" fill="${paper}">${glyphs
    .map((glyph) => `<path d="${glyph.d}"${glyph.x ? ` transform="translate(${glyph.x} 0)"` : ""}/>`)
    .join("")}</g>`;
}

/** Fallback when no outlines exist for the typeface: live text in the tile. */
export function drawMonogram(letters: string, primary: string, paper: string, fontFamily: string): string {
  const size = letters.length > 1 ? 26 : 34;
  const safe = letters.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const family = fontFamily.replace(/"/g, "&quot;");
  return [
    `<path d="${SQUIRCLE}" fill="${primary}"/>`,
    `<text x="32" y="${n(32 + size * 0.36)}" text-anchor="middle" font-family="${family}" font-size="${size}" font-weight="700" fill="${paper}">${safe}</text>`,
  ].join("");
}
