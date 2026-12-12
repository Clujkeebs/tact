/**
 * Download the self-hosted woff2 files for the brand's font families.
 *
 * Reads the same faces as `renderFontsCss`, takes the latin subset from the
 * @fontsource packages (OFL, served from jsdelivr), and writes them to
 * public/fonts with each family's licence in public/fonts/licenses. Existing
 * files are kept, so the step is safe to re-run. Run `npm run brand` first if
 * the brief changed.
 */

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import brand from "../src/data/brand.generated.json";
import { brandFontFaces, brandFontFamilies, ogHeadingFontPath } from "../src/lib/brand-fonts";

const root = process.cwd();
const fontDir = path.join(root, "public/fonts");
const licenseDir = path.join(fontDir, "licenses");
mkdirSync(licenseDir, { recursive: true });

async function download(url: string): Promise<Buffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

async function main() {
  for (const face of brandFontFaces(brand)) {
    if (face.role === "mono") continue;
    const target = path.join(root, "public", face.path);
    if (existsSync(target)) continue;
    const file = path.basename(face.path);
    const url = `https://cdn.jsdelivr.net/npm/@fontsource/${face.id}@5/files/${file}`;
    writeFileSync(target, await download(url));
    console.log(`fetched ${face.path}`);
  }

  // The social card renderer cannot read WOFF2, so the heading also ships as WOFF.
  const ogFont = ogHeadingFontPath(brand);
  const ogTarget = path.join(root, "public", ogFont);
  if (!existsSync(ogTarget)) {
    const id = path.basename(ogFont).replace(/-latin-400-normal\.woff$/, "");
    writeFileSync(ogTarget, await download(`https://cdn.jsdelivr.net/npm/@fontsource/${id}@5/files/${path.basename(ogFont)}`));
    console.log(`fetched ${ogFont}`);
  }

  for (const family of brandFontFamilies(brand)) {
    const target = path.join(licenseDir, `${family.id}-OFL.txt`);
    if (existsSync(target)) continue;
    const licence = await download(`https://cdn.jsdelivr.net/npm/@fontsource/${family.id}@5/LICENSE`);
    writeFileSync(target, licence);
    console.log(`licence ${family.family}`);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
