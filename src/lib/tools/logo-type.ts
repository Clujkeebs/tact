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
    .map((glyph) => `<path d="${glyph.d}"${glyph.x ? ` transform="translate(${glyph.x} 0)"` : ""}/>`)
    .join("")}</g>`;
}
