/**
 * Every tool panel opens on a real result, not on an empty box.
 *
 * The demo form starts on one example brief (DEMO_DEFAULTS in
 * src/lib/demo-tools.ts: Northwind, a made-up invoicing app). This script
 * sends that brief through the four tools the form can call, the same way the
 * keyless endpoint does: the request the form would post, parsed by the tool's
 * input schema, run by the tool, checked against its output schema.
 *
 * The result is written to src/data/demo-tools.generated.json: for each tool,
 * the request and the `data` the API returns for it. The font pairing also
 * carries a specimen: two lines set in the pair's real glyph outlines, so the
 * saved panel shows the faces without asking Google Fonts for anything. The
 * privacy page says the demo loads those fonts only when a visitor runs it.
 *
 * No model is called and the clock is fixed, so unchanged code produces an
 * unchanged file. `tests/demo-saved.test.ts` runs the same builder and fails
 * on any drift.
 *
 * Run `npx tsx scripts/demo-tools.ts` after changing a tool or the example
 * brief.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import outlines from "../src/data/logo-fonts.generated.json";
import {
  BRIEF_DEMO_TOOLS,
  DEMO_DEFAULTS,
  demoRequest,
  type FontSpecimen,
  type SavedDemos,
  type SpecimenLine,
} from "../src/lib/demo-tools";
import { TOOLS } from "../src/lib/tools";
import { outlineText } from "../src/lib/tools/logo-type";

const CONTEXT = { appUrl: "https://www.tactmcp.com", now: new Date("2026-12-01T00:00:00.000Z"), allowLlm: false };

/** The words the specimen sets. The heading line is the one a live result shows. */
export const SPECIMEN_HEADING = "Design that ships.";
export const specimenBody = (family: string) => `Labels and buttons in ${family}`;

const WEIGHTS = outlines as unknown as Record<"heading" | "body", Record<string, { weight: number } | undefined>>;

function line(text: string, family: string, role: "heading" | "body"): SpecimenLine | null {
  const outline = outlineText(text, family, 0, role);
  const weight = WEIGHTS[role][family]?.weight;
  if (!outline || !weight) return null;
  return { text, family, weight, width: Math.round(outline.width), glyphs: outline.glyphs };
}

/** Null when either face has no outlines: the panel then names the pair and says how to see it. */
function specimenFor(data: unknown): FontSpecimen | null {
  const pair = (data as { pairs?: { heading: { family: string }; body: { family: string } }[] }).pairs?.[0];
  if (!pair) return null;
  const heading = line(SPECIMEN_HEADING, pair.heading.family, "heading");
  const body = line(specimenBody(pair.body.family), pair.body.family, "body");
  return heading && body ? { heading, body } : null;
}

export async function buildDemoTools(): Promise<SavedDemos> {
  const saved = {} as SavedDemos;
  for (const tool of BRIEF_DEMO_TOOLS) {
    const definition = TOOLS[tool];
    const request = demoRequest(tool, DEMO_DEFAULTS);
    const result = await definition.run(definition.inputSchema.parse(request), CONTEXT);
    const data: unknown = definition.outputSchema.parse(result.output);
    saved[tool] = tool === "pick_fonts" ? { request, data, specimen: specimenFor(data) } : { request, data };
  }
  return saved;
}

export const DEMO_TOOLS_FILE = "src/data/demo-tools.generated.json";

async function main() {
  const demo = await buildDemoTools();
  const file = path.join(process.cwd(), DEMO_TOOLS_FILE);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(demo, null, 2)}\n`, "utf8");
  console.log(`Wrote ${DEMO_TOOLS_FILE}`);
  for (const tool of BRIEF_DEMO_TOOLS) {
    console.log(`  ${tool}: ${Math.round(JSON.stringify(demo[tool]).length / 1024)} KB`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
