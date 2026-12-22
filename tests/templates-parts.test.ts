import { describe, expect, it } from "vitest";
import { allTemplateRefs, buildTemplate, parseTemplateSlug, STYLE_IDS } from "../src/lib/templates/catalog";
import { missingParts } from "../src/lib/templates/completeness";
import { PACK_EXTRAS } from "../src/lib/templates/pack-extras";
import { packPalette } from "../src/lib/templates/pack-palettes";
import { PACKS } from "../src/lib/templates/packs";
import { photoFrame } from "../src/lib/templates/photo-frames";
import { renderPage } from "../src/lib/templates/render";
import { contrastRatio } from "../src/lib/wcag";

const page = (slug: string) => renderPage(buildTemplate(parseTemplateSlug(slug)!));

/** A tier's lines with every "Everything in X" followed back. */
function has(tiers: { name: string; features: string[] }[], name: string): string[] {
  const tier = tiers.find((item) => item.name === name)!;
  return tier.features.flatMap((line) => {
    const parent = line.match(/^Everything in (.+)$/)?.[1];
    if (!parent) return [line];
    expect(tiers.some((item) => item.name === parent), `${name} inherits from ${parent}`).toBe(true);
    return has(tiers, parent);
  });
}

describe("template parts", () => {
  it("gives every page the parts its kind needs", () => {
    const seen = allTemplateRefs().filter((ref) => ref.style === "product" || ref.style === "poster");
    for (const ref of seen) expect(missingParts(ref.kind, renderPage(buildTemplate(ref))), ref.slug).toEqual([]);
  });

  it("can tell when a checkout cannot take payment", () => {
    const html = page("checkout--coffee--product");
    expect(missingParts("checkout", html.replace("cc-exp", "off"))).toHaveLength(1);
  });

  it("keeps every 'every plan includes' claim true of the table under it", () => {
    let checked = 0;
    for (const pack of PACKS) {
      const said = [...PACK_EXTRAS[pack.id].heads.pricing, ...pack.content.faqs.map((item) => item.a)].join(" ");
      for (const claim of said.matchAll(/\b(?:every|all) (?:plans?|options?) includes? ([^.]+)\./gi)) {
        for (const tier of pack.content.tiers) {
          const lines = has(pack.content.tiers, tier.name).join(" | ").toLowerCase();
          for (const item of claim[1].split(/,| and /).map((part) => part.trim().toLowerCase()).filter(Boolean)) {
            const word = item.replace(/^(all|every|a) /, "").split(" ")[0].replace(/s$/, "");
            expect(lines, `${pack.id} ${tier.name}: ${item}`).toContain(word);
            checked += 1;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(10);
  });

  it("follows inheritance lines to a real tier in every pack", () => {
    for (const pack of PACKS) for (const tier of pack.content.tiers) expect(has(pack.content.tiers, tier.name).length).toBeGreaterThan(1);
  });

  it("shares no accent between more than two businesses in one direction", () => {
    for (const style of STYLE_IDS) {
      const used = new Map<string, number>();
      for (const pack of PACKS) {
        const { accent } = buildTemplate(parseTemplateSlug(`saas-landing--${pack.id}--${style}`)!).style.roles;
        used.set(accent, (used.get(accent) ?? 0) + 1);
      }
      expect(Math.max(...used.values()), style).toBeLessThanOrEqual(2);
    }
  });

  it("keeps every hand-picked palette readable", () => {
    for (const pack of PACKS) {
      for (const scheme of ["light", "dark"] as const) {
        for (const pick of [0, 1, 2]) {
          const { roles, paletteName } = packPalette(pack.id, scheme, pick);
          const at = `${pack.id} ${paletteName}`;
          for (const ground of [roles.background, roles.surface]) {
            expect(contrastRatio(roles.text, ground), at).toBeGreaterThanOrEqual(7);
            expect(contrastRatio(roles.textMuted, ground), at).toBeGreaterThanOrEqual(4.5);
          }
          expect(contrastRatio(roles.accentText, roles.accent), at).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it("opens a business with a list on that list, once, and others on the photograph", () => {
    const menu = page("saas-landing--restaurant--editorial");
    expect(menu).toContain('class="lo-hero');
    expect(menu.split('<ul class="of-menu').length).toBe(2);
    expect(page("saas-landing--fashion--editorial")).not.toContain('class="lo-hero');
  });

  it("puts one day under another on a phone", () => {
    expect(page("saas-landing--fitness--product")).toMatch(/@media\(max-width:560px\)\{\.of-week\{grid-template-columns:minmax\(0,1fr\)\}/);
  });

  it("lays a title over a photograph only where the photograph is empty", () => {
    expect(photoFrame("/photos/clinic.webp").clear).toBeUndefined();
    expect(page("ai-landing--clinic--cinematic")).toContain("data-below>");
    expect(page("ai-landing--accounting--cinematic")).not.toContain("data-below>");
  });
});
