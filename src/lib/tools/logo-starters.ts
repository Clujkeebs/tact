import { outlineText, type OutlinedText } from "./logo-type";
import { reviewMark } from "./logo-review";
import { hashString, n, svgDoc } from "./svg";

/**
 * Starter marks: three finished logos built from the brand, so the first design_logo call shows
 * real artwork instead of homework. Each is drawn on the 64 grid, passes the same gates as a mark
 * the agent draws, and is a starting point: the agent shows them, the user picks one, and the agent
 * refines it or draws its own and sends it back as `mark_svg`.
 *
 * Deterministic: the same brand gives the same three marks.
 */

export interface StarterMark {
  id: "signed" | "tile" | "geometric";
  title: string;
  why: string;
  svg: string;
}

interface Palette {
  primary: string;
  secondary: string;
  paper: string;
}

/** Heavy faces for the initial when the brand's own typeface is too thin to survive 16px. */
const SOLID_FACES = ["Space Grotesk", "Sora", "Manrope", "Bricolage Grotesque"];
/** Display serifs whose hairlines vanish at favicon size. */
const HAIRLINE = /instrument serif|playfair|dm serif|bodoni|didot/i;

/** hashString with a final mix (murmur3 fmix32), so strings that differ in one character spread over every bit. */
function mixed(value: string): number {
  let h = hashString(value);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

function initialOf(brand: string): string {
  const letter = [...brand.trim()].find((char) => /[A-Za-z0-9]/.test(char)) ?? "A";
  return letter.toUpperCase();
}

function outlineInitial(letter: string, family: string): { outline: OutlinedText; family: string } | null {
  const order = HAIRLINE.test(family) ? SOLID_FACES : [family, ...SOLID_FACES];
  for (const face of order) {
    const outline = outlineText(letter, face);
    if (outline && outline.glyphs.length > 0) return { outline, family: face };
  }
  return null;
}

/** The initial as one group, cap height `cap` units, centred at (cx, cy) on the 64 grid. */
function placedInitial(outline: OutlinedText, cx: number, cy: number, cap: number, fill: string): string {
  const scale = cap / outline.cap;
  const x = cx - (outline.width * scale) / 2;
  const baseline = cy + cap / 2;
  return `<g transform="translate(${n(x)} ${n(baseline)}) scale(${n(scale)})" fill="${fill}">${outline.glyphs
    .map((glyph) => `<path d="${glyph.d}"${glyph.x ? ` transform="translate(${glyph.x} 0)"` : ""}/>`)
    .join("")}</g>`;
}

/** A: the initial with a full stop in the second colour, the way a name signs off. */
function signed(letter: OutlinedText, colors: Palette): string {
  // The letter and the dot together are centred: the letter takes the left, the dot sits on the baseline.
  // Wide letters (M, W) shrink until letter and dot fit the 4 to 60 safe area.
  const dot = 7;
  const gap = 3;
  const cap = Math.min(44, ((56 - gap - dot * 2) * letter.cap) / letter.width);
  const width = (letter.width * cap) / letter.cap;
  const total = width + gap + dot * 2;
  const left = 32 - total / 2;
  const baseline = 32 + cap / 2;
  const body = placedInitial(letter, left + width / 2, 32, cap, colors.primary);
  const period = `<circle cx="${n(left + width + gap + dot)}" cy="${n(baseline - dot)}" r="${dot}" fill="${colors.secondary}"/>`;
  return svgDoc(64, 64, body + period, "Signed initial");
}

/** B: a tile with three round corners and one square one, the initial knocked out of it. */
function tile(letter: OutlinedText, colors: Palette, seed: number): string {
  const r = 16;
  // Which corner stays square turns with the name, so two brands rarely share a tile.
  const square = seed % 4;
  const c = (index: number) => (index === square ? 0 : r);
  const [tl, tr, br, bl] = [c(0), c(1), c(2), c(3)];
  const d = [
    `M${4 + tl} 4`,
    `H${60 - tr}`,
    tr ? `Q60 4 60 ${4 + tr}` : "",
    `V${60 - br}`,
    br ? `Q60 60 ${60 - br} 60` : "",
    `H${4 + bl}`,
    bl ? `Q4 60 4 ${60 - bl}` : "",
    `V${4 + tl}`,
    tl ? `Q4 4 ${4 + tl} 4` : "",
    "Z",
  ].join("");
  const shape = `<path d="${d}" fill="${colors.primary}"/>`;
  return svgDoc(64, 64, shape + placedInitial(letter, 32, 33, 30, colors.paper), "Tile");
}

/** C: four cells on a 2×2 grid, each a quarter circle, half circle, circle or square, picked from the name. */
function geometric(colors: Palette, seed: number): string {
  // Two 26-unit cells and a 4-unit gap each way fill the 4 to 60 safe area exactly.
  const cell = 26;
  const origins: [number, number][] = [
    [4, 4],
    [34, 4],
    [4, 34],
    [34, 34],
  ];
  const shapes = origins.map(([x, y], index) => {
    // Each cell gets its own hash, so two names rarely share a layout.
    const cellSeed = mixed(`${seed}:${index}`);
    const pick = cellSeed % 6;
    const fill = index === seed % 4 ? colors.secondary : colors.primary;
    const s = cell;
    // Every shape fills its cell's square, so the four always balance.
    const [x2, y2] = [x + s, y + s];
    switch (pick) {
      case 0: // quarter circle, corner top-left
        return `<path d="M${x} ${y}H${x2}A${s} ${s} 0 0 1 ${x} ${y2}Z" fill="${fill}"/>`;
      case 1: // quarter circle, corner top-right
        return `<path d="M${x2} ${y}V${y2}A${s} ${s} 0 0 1 ${x} ${y}Z" fill="${fill}"/>`;
      case 2: // quarter circle, corner bottom-right
        return `<path d="M${x2} ${y2}H${x}A${s} ${s} 0 0 1 ${x2} ${y}Z" fill="${fill}"/>`;
      case 3: // quarter circle, corner bottom-left
        return `<path d="M${x} ${y2}V${y}A${s} ${s} 0 0 1 ${x2} ${y2}Z" fill="${fill}"/>`;
      case 4: // circle
        return `<circle cx="${x + s / 2}" cy="${y + s / 2}" r="${s / 2}" fill="${fill}"/>`;
      default: // square with one round corner
        return `<path d="M${x} ${y}H${x2}V${y2}H${x + 10}Q${x} ${y2} ${x} ${y2 - 10}Z" fill="${fill}"/>`;
    }
  });
  return svgDoc(64, 64, shapes.join(""), "Geometric");
}

/**
 * Three starter marks for the brand, each kept only if it passes every gate. `family` is the
 * brand's heading typeface; a hairline display face is swapped for a solid one for the initial.
 */
export function starterMarks(brand: string, family: string, colors: Palette & { ink: string }): StarterMark[] {
  const seed = mixed(brand.trim().toLowerCase());
  const initial = outlineInitial(initialOf(brand), family);
  const candidates: StarterMark[] = [];
  if (initial) {
    candidates.push({
      id: "signed",
      title: "Signed initial",
      why: `${initialOf(brand)} in ${initial.family} with a full stop in the second colour: confident, and the dot carries the brand colour into favicons.`,
      svg: signed(initial.outline, colors),
    });
    candidates.push({
      id: "tile",
      title: "Initial on a tile",
      why: "Reads at 16px as a favicon and app icon; one square corner keeps it from looking like every other rounded tile.",
      svg: tile(initial.outline, colors, seed),
    });
  }
  candidates.push({
    id: "geometric",
    title: "Geometric mark",
    why: "Four shapes on a grid, picked from the name: abstract, ownable, and nothing to do with the clichés of the field.",
    svg: geometric(colors, seed),
  });
  return candidates.filter((mark) => reviewMark(mark.svg, colors).passes);
}
