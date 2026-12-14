/**
 * Builds src/data/logo-fonts.generated.json: glyph outlines for every heading
 * and body typeface pick_fonts can choose, so design_logo and make_creatives
 * can set text as paths
 * that render identically everywhere (an SVG shown as an image cannot load a
 * web font).
 *
 * The font files are not project dependencies. Run it from a folder that has
 * them installed:
 *   npm install opentype.js @fontsource/<family> ...   (one per heading and body family)
 *   node /path/to/tact/scripts/logo-fonts.mjs /path/to/that/folder
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const modules = process.argv[2];
if (!modules) throw new Error("Pass the folder that has opentype.js and the @fontsource packages installed.");
const require = createRequire(join(modules, "package.json"));
const opentype = require("opentype.js");

const source = readFileSync(join(root, "src/data/font-pairs.ts"), "utf8");
const families = [...source.matchAll(/heading: "([^"]+)",\s*headingWeights: \[([^\]]+)\]/g)].map((match) => ({
  family: match[1],
  weights: match[2].split(",").map((value) => Number(value.trim())),
}));

// Basic Latin plus the accented Latin-1 letters, so names like "Orée" outline too.
const CHARS = [
  ...Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index)),
  ...Array.from({ length: 64 }, (_, index) => String.fromCharCode(0xc0 + index)).filter((char) => char !== "×" && char !== "÷"),
];
const LETTERS = CHARS.filter((char) => /[A-Za-z]/.test(char));
const r = (value) => Math.round(value);

const bodies = new Map();
for (const match of source.matchAll(/body: "([^"]+)",\s*bodyWeights: \[([^\]]+)\]/g)) {
  const weights = bodies.get(match[1]) ?? new Set();
  match[2].split(",").forEach((value) => weights.add(Number(value.trim())));
  bodies.set(match[1], weights);
}

function build(family, weight) {
  const slug = family.toLowerCase().replace(/ /g, "-");
  const file = join(modules, "node_modules/@fontsource", slug, "files", `${slug}-latin-${weight}-normal.woff`);
  const buffer = readFileSync(file);
  const font = opentype.parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
  const scale = 1000 / font.unitsPerEm;
  const glyphs = {};
  for (const char of CHARS) {
    const glyph = font.charToGlyph(char);
    if (!glyph || glyph.index === 0) continue;
    const d = glyph
      .getPath(0, 0, 1000)
      .commands.map((c) => {
        if (c.type === "M" || c.type === "L") return `${c.type}${r(c.x)} ${r(c.y)}`;
        if (c.type === "Q") return `Q${r(c.x1)} ${r(c.y1)} ${r(c.x)} ${r(c.y)}`;
        if (c.type === "C") return `C${r(c.x1)} ${r(c.y1)} ${r(c.x2)} ${r(c.y2)} ${r(c.x)} ${r(c.y)}`;
        return "Z";
      })
      .join("");
    glyphs[char] = [r(glyph.advanceWidth * scale), d];
  }
  const kern = {};
  for (const left of LETTERS) {
    for (const right of LETTERS) {
      const value = r(font.getKerningValue(font.charToGlyph(left), font.charToGlyph(right)) * scale);
      if (Math.abs(value) >= 12) kern[left + right] = value;
    }
  }
  const cap = font.tables.os2?.sCapHeight ? r(font.tables.os2.sCapHeight * scale) : 700;
  console.log(family, weight, Object.keys(glyphs).length, "glyphs", Object.keys(kern).length, "kerns");
  return { weight, cap, glyphs, kern };
}

const out = { heading: {}, body: {} };
for (const { family, weights } of families) {
  // The same rule design_logo uses to pick a wordmark weight.
  out.heading[family] = build(family, weights.includes(700) ? 700 : weights.includes(600) ? 600 : Math.max(...weights));
}
for (const [family, weights] of bodies) {
  // One text weight per body face: medium where it exists, for subheads and button labels.
  out.body[family] = build(family, weights.has(500) ? 500 : weights.has(600) ? 600 : 400);
}
const target = join(root, "src/data/logo-fonts.generated.json");
writeFileSync(target, JSON.stringify(out));
console.log("wrote", target, Math.round(readFileSync(target).length / 1024), "KB");
