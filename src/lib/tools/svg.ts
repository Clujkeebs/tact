/**
 * Small SVG helpers shared by design_logo and make_creatives. Everything a user
 * typed goes through `escapeXml`; nothing else is interpolated into markup.
 */

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Round for compact, stable markup. */
export function n(value: number): string {
  return String(Math.round(value * 100) / 100);
}

export function svgDoc(width: number, height: number, body: string, title: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width)}" height="${n(height)}" viewBox="0 0 ${n(width)} ${n(height)}" role="img" aria-label="${escapeXml(title)}"><title>${escapeXml(title)}</title>${body}</svg>`;
}

/** Stable 32-bit FNV-1a hash, so the same input always gives the same answer. */
export function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Up to two initials, for the brief's notes on the name: "Tact" → "T", "Paper Trail" → "PT", "acme.io" → "A". */
export function initials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/[\s-]+/)
    .filter(Boolean);
  if (words.length === 0) return "?";
  const letters = words.length === 1 ? words[0][0] : `${words[0][0]}${words[1][0]}`;
  return letters.toUpperCase();
}

/**
 * Average advance width of a typeface as a fraction of its size. Close enough
 * to size a lockup's canvas; the exact width depends on the font that renders.
 */
export function textWidth(text: string, size: number, letterSpacingEm = 0): number {
  let units = 0;
  for (const char of text) {
    if (/[ilj.,'!|:;]/.test(char)) units += 0.3;
    else if (/[mwMW@]/.test(char)) units += 0.85;
    else if (/[A-Z0-9]/.test(char)) units += 0.66;
    else if (char === " ") units += 0.28;
    else units += 0.55;
  }
  return units * size + Math.max(0, text.length - 1) * letterSpacingEm * size;
}

/** Greedy word wrap to at most `maxLines` lines of `maxChars`; the last line is ellipsised. */
export function wrap(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxChars || !current) {
      current = next;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = `${kept[maxLines - 1].replace(/[.,;:!?]?$/, "")}…`;
  return kept;
}
