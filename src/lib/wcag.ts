/**
 * WCAG 2.2 contrast maths.
 *
 * Pure functions so they can be unit-tested and used by the colour tool without
 * pulling in any runtime dependencies.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function parseHex(input: string): Rgb | null {
  const hex = input.trim().replace(/^#/, "");
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return null;
  const full =
    hex.length === 3
      ? hex
          .split("")
          .map((c) => c + c)
          .join("")
      : hex;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

export function toHex({ r, g, b }: Rgb): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[r, g, b].map((n) => clamp(n).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

function channelLuminance(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(color: Rgb | string): number {
  const rgb = typeof color === "string" ? parseHex(color) : color;
  if (!rgb) throw new Error(`Invalid colour: ${String(color)}`);
  return (
    0.2126 * channelLuminance(rgb.r) + 0.7152 * channelLuminance(rgb.g) + 0.0722 * channelLuminance(rgb.b)
  );
}

/** WCAG contrast ratio, 1..21. Rounded to 2 decimals so responses are stable. */
export function contrastRatio(a: Rgb | string, b: Rgb | string): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

export type WcagLevel = "AAA" | "AA" | "AA-large" | "fail";

export function wcagLevel(ratio: number, opts: { large?: boolean; bold?: boolean } = {}): WcagLevel {
  const large = opts.large ?? false;
  if (ratio >= 7) return "AAA";
  if (ratio >= 4.5) return "AA";
  if (large && ratio >= 3) return "AA-large";
  return "fail";
}

/** Does this pair pass AA for normal text? */
export function passesAA(foreground: string, background: string): boolean {
  return contrastRatio(foreground, background) >= 4.5;
}

/** Does this pair pass AA for large text / UI components? */
export function passesAALarge(foreground: string, background: string): boolean {
  return contrastRatio(foreground, background) >= 3;
}

/* ------------------------------------------------------------------ *
 * HSL helpers used to nudge colours until they pass.
 * ------------------------------------------------------------------ */

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

export function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  let h = 0;
  if (delta !== 0) {
    if (max === rn) h = ((gn - bn) / delta) % 6;
    else if (max === gn) h = (bn - rn) / delta + 2;
    else h = (rn - gn) / delta + 4;
  }
  h = Math.round(h * 60);
  if (h < 0) h += 360;
  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  return { h, s: Math.round(s * 100), l: Math.round(l * 100) };
}

export function hslToRgb({ h, s, l }: Hsl): Rgb {
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const [r1, g1, b1] =
    hp < 1
      ? [c, x, 0]
      : hp < 2
        ? [x, c, 0]
        : hp < 3
          ? [0, c, x]
          : hp < 4
            ? [0, x, c]
            : hp < 5
              ? [x, 0, c]
              : [c, 0, x];
  const m = ln - c / 2;
  return { r: (r1 + m) * 255, g: (g1 + m) * 255, b: (b1 + m) * 255 };
}

export function hexToHsl(hex: string): Hsl | null {
  const rgb = parseHex(hex);
  return rgb ? rgbToHsl(rgb) : null;
}

export function hslToHex(hsl: Hsl): string {
  return toHex(hslToRgb(hsl));
}

/**
 * Move `foreground` toward black or white (whichever is further from the
 * background) until it reaches `target` contrast. Returns the adjusted hex and
 * the ratio achieved. If the target is unreachable, returns pure black/white.
 */
export function adjustForContrast(
  foreground: string,
  background: string,
  target = 4.5,
): { color: string; ratio: number; adjusted: boolean } {
  const bgLum = relativeLuminance(background);
  const goDark = bgLum > 0.35;
  const hsl = hexToHsl(foreground) ?? { h: 0, s: 0, l: 50 };
  let ratio = contrastRatio(foreground, background);
  if (ratio >= target) return { color: foreground.toUpperCase(), ratio, adjusted: false };

  let best = foreground;
  for (let step = 1; step <= 100; step += 1) {
    const l = goDark ? Math.max(0, hsl.l - step) : Math.min(100, hsl.l + step);
    const candidate = hslToHex({ h: hsl.h, s: hsl.s, l });
    const candidateRatio = contrastRatio(candidate, background);
    if (candidateRatio >= target) {
      return { color: candidate, ratio: candidateRatio, adjusted: true };
    }
    if (candidateRatio > ratio) {
      ratio = candidateRatio;
      best = candidate;
    }
  }
  const fallback = goDark ? "#000000" : "#FFFFFF";
  return { color: fallback, ratio: contrastRatio(fallback, background), adjusted: true };
}

/**
 * Withdraw saturation/lightness until a border is distinguishable but still
 * quiet. Used for `border` roles where 3:1 is the AA target for UI components.
 */
export function ensureUiContrast(color: string, background: string): { color: string; ratio: number } {
  const result = adjustForContrast(color, background, 3);
  return { color: result.color, ratio: result.ratio };
}
