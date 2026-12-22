import fonts from "@/data/logo-fonts.generated.json";

/**
 * Type as outlines: typesetting, not drawing. An SVG shown as an image (an
 * <img>, a favicon, a file opened in a viewer) cannot load a web font, so live
 * <text> falls back to whatever the machine has. These glyph outlines come from
 * the real font files for every heading typeface pick_fonts can choose (built
 * by scripts/logo-fonts.mjs), so the name set beside a caller's mark, and the
 * text on a creative, looks the same everywhere.
 */

interface FontData {
  weight: number;
  cap: number;
  glyphs: Record<string, [number, string]>;
  kern: Record<string, number>;
}

const FONTS = fonts as unknown as { heading: Record<string, FontData>; body: Record<string, FontData> };

export interface OutlinedText {
  /** Glyph paths in a 1000-unit em, baseline at y = 0, each with its x offset. */
  glyphs: { d: string; x: number }[];
  /** Advance width in the same units. */
  width: number;
  /** Cap height in the same units. */
  cap: number;
}

/** Null when the typeface has no outlines or the text has a character outside basic Latin. */
export function outlineText(text: string, family: string, letterSpacingEm = 0, role: "heading" | "body" = "heading"): OutlinedText | null {
  const font = FONTS[role][family];
  if (!font) return null;
  const glyphs: OutlinedText["glyphs"] = [];
  let x = 0;
  const chars = [...text];
  for (let index = 0; index < chars.length; index += 1) {
    const glyph = font.glyphs[chars[index]];
    if (!glyph) return null;
    if (index > 0) x += (font.kern[chars[index - 1] + chars[index]] ?? 0) + letterSpacingEm * 1000;
    if (glyph[1]) glyphs.push({ d: glyph[1], x: Math.round(x) });
    x += glyph[0];
  }
  return { glyphs, width: x, cap: font.cap };
}

/** The outlines as one SVG group, `size` px tall per em, baseline at (x, y). */
export function outlineSvg(outline: OutlinedText, x: number, y: number, size: number, fill: string): string {
  const scale = Number((size / 1000).toFixed(5));
  const r = (value: number) => Math.round(value * 100) / 100;
  return `<g transform="translate(${r(x)} ${r(y)}) scale(${scale})" fill="${fill}">${outline.glyphs
    .map((glyph) => `<path d="${compactPath(glyph.d)}"${glyph.x ? ` transform="translate(${glyph.x} 0)"` : ""}/>`)
    .join("")}</g>`;
}

/* ------------------------------------------------- compact, shared outlines */

/** An outline with its repeated points dropped and its coordinates made relative: the same shape in about half the characters. */
export function compactPath(d: string): string {
  const tokens = d.match(/[MLHVQCZ]|-?\d+(?:\.\d+)?/g) ?? [];
  const sizes: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, Q: 4, C: 6 };
  let out = "";
  let last = "";
  let [x, y, startX, startY] = [0, 0, 0, 0];
  const push = (command: string, values: number[]) => {
    const text = values.map((value, index) => (value < 0 || index === 0 ? String(value) : ` ${value}`)).join("");
    // A repeated command letter can be left out, except after a move.
    out += command === last && command !== "m" ? (text.startsWith("-") ? text : ` ${text}`) : command + text;
    last = command;
  };
  for (let index = 0; index < tokens.length; ) {
    const command = tokens[index];
    if (command === "Z") {
      out += "z";
      last = "z";
      [x, y] = [startX, startY];
      index += 1;
      continue;
    }
    const size = sizes[command];
    // Anything this does not know is passed through whole rather than drawn wrong.
    if (!size) return d;
    const values = tokens.slice(index + 1, index + 1 + size).map(Number);
    if (values.length < size || values.some(Number.isNaN)) return d;
    index += 1 + size;
    if (command === "H") {
      if (values[0] !== x) push("h", [values[0] - x]);
      x = values[0];
    } else if (command === "V") {
      if (values[0] !== y) push("v", [values[0] - y]);
      y = values[0];
    } else {
      const [endX, endY] = values.slice(-2);
      if (command !== "L" || endX !== x || endY !== y) push(command.toLowerCase(), values.map((value, at) => value - (at % 2 ? y : x)));
      [x, y] = [endX, endY];
      if (command === "M") [startX, startY] = [x, y];
    }
  }
  return out;
}

/**
 * The letters of one SVG, each distinct shape written once in <defs> and placed
 * with <use>. `prefix` keeps the ids apart when several files are pasted into
 * one page.
 */
export class GlyphSheet {
  private readonly ids = new Map<string, string>();

  constructor(private readonly prefix: string) {}

  place(outline: OutlinedText, x: number, y: number, size: number, fill: string, opacity = 1): string {
    const r = (value: number) => Math.round(value * 100) / 100;
    const letters = outline.glyphs.map(({ d, x: at }) => {
      const id = this.ids.get(d) ?? `${this.prefix}${this.ids.size.toString(36)}`;
      this.ids.set(d, id);
      return `<use href="#${id}"${at ? ` x="${at}"` : ""}/>`;
    });
    return `<g transform="translate(${r(x)} ${r(y)}) scale(${Number((size / 1000).toFixed(5))})" fill="${fill}"${opacity < 1 ? ` fill-opacity="${opacity}"` : ""}>${letters.join("")}</g>`;
  }

  defs(): string {
    return this.ids.size ? `<defs>${[...this.ids].map(([d, id]) => `<path id="${id}" d="${compactPath(d)}"/>`).join("")}</defs>` : "";
  }
}

/** Whether Tact has the outlines of a typeface, so text in it can be set as paths. */
export function hasOutlines(family: string, role: "heading" | "body"): boolean {
  return Boolean(FONTS[role][family]);
}
