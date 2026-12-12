import { describe, expect, it } from "vitest";
import { applyPatch, ProjectPatch } from "@/lib/projects/patch";
import { allTemplateRefs, buildTemplate, styleFor } from "@/lib/templates/catalog";
import { LOOK_VARIANTS } from "@/lib/templates/types";
import { pickColors } from "@/lib/tools/pick-colors";
import { pickFonts } from "@/lib/tools/pick-fonts";
import { PickColorsInput, PickFontsInput } from "@/lib/tools/schemas";

/**
 * "Next look" in Studio and `restyle.variant` over MCP walk the ranked looks for
 * a mood. The first three must stay exactly what they were (the committed
 * template library is built from them); later ones must be new looks, not a
 * repeat of the last.
 */

const brief = { mood: "warm, editorial, premium", industry: "general", scheme: "dark" as const, radius: "soft" as const };

describe("ranked looks for a mood", () => {
  it("keeps picks 0-2 identical to the original three-look ranking", () => {
    const palettes = pickColors(PickColorsInput.parse({ industry: brief.industry, mood: brief.mood, scheme: brief.scheme, count: 3 })).palettes;
    const pairs = pickFonts(PickFontsInput.parse({ vibe: brief.mood, industry: brief.industry, use_case: "landing", count: 3 })).pairs;
    for (const pick of [0, 1, 2]) {
      const style = styleFor({ ...brief, pick });
      expect(style.paletteName).toBe(palettes[pick].name);
      expect(style.fonts.heading).toBe(pairs[pick].heading.family);
      expect(style.fonts.body).toBe(pairs[pick].body.family);
    }
  });

  it("offers a distinct look for every variant, repeatably", () => {
    const looks = Array.from({ length: LOOK_VARIANTS }, (_, pick) => {
      const style = styleFor({ ...brief, pick });
      return `${style.fonts.heading}/${style.fonts.body}|${style.paletteName}`;
    });
    expect(new Set(looks).size).toBe(LOOK_VARIANTS);
    const again = styleFor({ ...brief, pick: 7 });
    expect(`${again.fonts.heading}/${again.fonts.body}|${again.paletteName}`).toBe(looks[7]);
  });

  it("restyles a project to any variant and keeps its words", () => {
    const doc = buildTemplate(allTemplateRefs()[0]);
    const patch = ProjectPatch.parse({ restyle: { mood: brief.mood, scheme: "dark", variant: LOOK_VARIANTS - 1 } });
    const { doc: next } = applyPatch(doc, patch);
    expect(next.content).toEqual(doc.content);
    expect(next.style.scheme).toBe("dark");
    expect(`${next.style.fonts.heading}|${next.style.paletteName}`).not.toBe(
      `${styleFor({ ...brief, pick: 0 }).fonts.heading}|${styleFor({ ...brief, pick: 0 }).paletteName}`,
    );
  });

  it("rejects a variant past the last look", () => {
    expect(ProjectPatch.safeParse({ restyle: { mood: brief.mood, variant: LOOK_VARIANTS } }).success).toBe(false);
  });
});
