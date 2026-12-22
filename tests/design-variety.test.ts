import { describe, expect, it } from "vitest";
import { ARCHETYPE_IDS, SUBJECTS } from "../src/data/design-subjects";
import { LAYOUT_VARIANTS } from "../src/data/design-layouts";
import * as copyFormulas from "../src/data/copy-formulas";
import * as directions from "../src/data/design-directions";
import * as fontPairs from "../src/data/font-pairs";
import * as images from "../src/data/image-directions";
import * as layouts from "../src/data/design-layouts";
import * as patterns from "../src/data/layout-patterns";
import * as palettes from "../src/data/palettes";
import * as subjects from "../src/data/design-subjects";
import { chooseImages } from "../src/lib/tools/choose-images";
import { designPage } from "../src/lib/tools/design-page";
import { readSubject } from "../src/lib/tools/design-subject";
import { deterministicVariants } from "../src/lib/tools/optimize-copy";
import { DesignPageInput, DesignPageOutput } from "../src/lib/tools/schemas-design";
import { contrastRatio } from "../src/lib/wcag";

type Raw = Record<string, unknown>;
const design = (raw: Raw) => designPage(DesignPageInput.parse({ page_type: "landing page", goal: "signup", ...raw }));

/** Six businesses, one vibe: only the subject can make these different. */
const VIBE = "warm, confident";
const BRIEFS: Record<string, Raw> = {
  yoga: { brief: "A neighbourhood yoga studio with drop-in classes and a new-student offer", industry: "yoga studio" },
  wallet: { brief: "A self-custody crypto wallet app for people new to crypto", industry: "crypto wallet" },
  toys: { brief: "An online shop for wooden toys for children aged 2 to 6", goal: "purchase", industry: "wooden toys" },
  freight: { brief: "Lanewise, logistics analytics that shows where shipments stall", goal: "demo", industry: "logistics" },
  trattoria: { brief: "Trattoria Rosa, a family Italian restaurant with a wood oven and a short seasonal menu", industry: "restaurant" },
  cli: { brief: "ciq, a command line tool that finds why CI is slow", industry: "developer tools" },
};

const pairs = <T,>(items: T[]) => items.flatMap((a, i) => items.slice(i + 1).map((b) => [a, b] as const));
const names = (spec: ReturnType<typeof design>) => spec.sections.map((section) => section.name).join(" | ");

describe("the subject drives the design", () => {
  const specs = Object.values(BRIEFS).map((brief) => design({ ...brief, vibe: VIBE }));

  it("gives six briefs with one vibe six different specs", () => {
    for (const [a, b] of pairs(specs)) {
      expect(a.tokens.colors).not.toEqual(b.tokens.colors);
      expect(a.tokens.css).not.toBe(b.tokens.css);
      expect(a.tokens.typography.pair_id).not.toBe(b.tokens.typography.pair_id);
      expect(a.layout.pattern_id).not.toBe(b.layout.pattern_id);
      expect(names(a)).not.toBe(names(b));
      expect(a.hero.concept).not.toBe(b.hero.concept);
      expect(a.direction.signature).not.toBe(b.direction.signature);
    }
  });

  it("names the subject's own object, words and action", () => {
    const [yoga, wallet, , , trattoria] = specs;
    expect(yoga!.hero.concept).toContain("timetable");
    expect(yoga!.copy.primary_action).toBe("Book a class");
    expect(yoga!.copy.from_brief.join(" ")).toContain("drop-in classes");
    expect(wallet!.hero.concept).toContain("wallet");
    expect(trattoria!.hero.concept).toMatch(/menu/i);
    expect(trattoria!.copy.angle).toContain("Trattoria Rosa");
  });

  it.each(Object.keys(BRIEFS))("gives %s four defensible variations", (key) => {
    const variations = [0, 1, 2, 3].map((variation) => design({ ...BRIEFS[key], vibe: VIBE, variation }));
    for (const [a, b] of pairs(variations)) {
      expect(a.direction.id).not.toBe(b.direction.id);
      expect(a.layout.pattern_id).not.toBe(b.layout.pattern_id);
      expect(a.tokens.typography.pair_id).not.toBe(b.tokens.typography.pair_id);
      expect(a.tokens.palette.id).not.toBe(b.tokens.palette.id);
    }
    for (const spec of variations) {
      expect(spec.tokens.contrast.aa_text).toBe(true);
      expect(spec.direction.rationale.length).toBeGreaterThanOrEqual(3);
      expect(spec.direction.avoid.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("lets the vibe move the same subject to another direction", () => {
    const calm = design({ ...BRIEFS.yoga, vibe: "calm, grounded" });
    const loud = design({ ...BRIEFS.yoga, vibe: "energetic, bold, sweaty" });
    expect(calm.direction.id).not.toBe(loud.direction.id);
    expect(calm.tokens.palette.id).not.toBe(loud.tokens.palette.id);
  });

  it("says so when it cannot read the subject, and stays neutral", () => {
    const spec = design({ brief: "Zorbifex, a thing for the blorp", vibe: "clean" });
    expect(spec.subject.id).toBeNull();
    expect(spec.notes[0]).toContain("not recognised");
    expect(spec.notes[0]).toContain("`industry`");
  });
});

describe("pins and older calls", () => {
  it("is deterministic", () => {
    for (const brief of Object.values(BRIEFS)) expect(design({ ...brief, vibe: VIBE })).toEqual(design({ ...brief, vibe: VIBE }));
  });

  it("still accepts the arguments it always took", () => {
    const raw = {
      brief: "An invoicing tool", page_type: "pricing", goal: "purchase", vibe: "clean", industry: "saas", brand: "Acme",
      audience: "freelancers", scheme: "dark", base_color: "#0F62FE", max_sections: 5, variation: 1, canonical_url: "https://example.com",
    };
    expect(() => DesignPageOutput.parse(design(raw))).not.toThrow();
  });

  it("holds every pin whatever the brief says", () => {
    const spec = design({
      ...BRIEFS.toys, vibe: VIBE, direction: "ledger", layout: "saas-hero-proof-cta", font_pair: "newsreader-inter-tight", palette: "black-coffee",
    });
    expect(spec.direction.id).toBe("ledger");
    expect(spec.layout.pattern_id).toBe("saas-hero-proof-cta");
    expect(spec.tokens.typography.pair_id).toBe("newsreader-inter-tight");
    expect(spec.tokens.palette.id).toContain("black-coffee");
  });
});

describe("every subject and layout", () => {
  it("knows at least sixty subjects, reads each back, and covers every archetype", () => {
    expect(SUBJECTS.length).toBeGreaterThanOrEqual(60);
    for (const subject of SUBJECTS) {
      expect(readSubject({ industry: subject.keys[0]! }).id, subject.id).toBe(subject.id);
    }
    for (const archetype of ARCHETYPE_IDS) expect(LAYOUT_VARIANTS[archetype].length, archetype).toBeGreaterThanOrEqual(3);
  });

  it("defines every variable and every ds- class its layouts use, in every variant", () => {
    for (const variant of Object.values(LAYOUT_VARIANTS).flat()) {
      const spec = design({ brief: "A yoga studio", industry: "yoga studio", vibe: VIBE, layout: variant.id });
      const defined = new Set([...spec.tokens.css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => match[1]));
      const classes = JSON.stringify([spec.page, spec.sections]);
      const used = [...(classes + spec.tokens.css).matchAll(/var\((--[a-z0-9-]+)/g)].map((match) => match[1]);
      expect(used.filter((name) => !defined.has(name)), variant.id).toEqual([]);
      const named = [...classes.matchAll(/(?<![\w-])ds-[a-z0-9-]+/g)].map((match) => match[0]);
      expect(named.filter((name) => !spec.tokens.css.includes(`.${name}`)), variant.id).toEqual([]);
    }
  });

  it("keeps button, link and field colours readable in every direction", () => {
    for (const direction of directions.DESIGN_DIRECTION_IDS) {
      for (const scheme of ["light", "dark"]) {
        const spec = design({ ...BRIEFS.yoga, vibe: VIBE, direction, scheme });
        const value = (name: string) => spec.tokens.css.match(new RegExp(`${name}: (#[0-9A-Fa-f]{6})`))![1]!;
        expect(contrastRatio(value("--color-cta-text"), value("--color-cta")), `${direction} ${scheme} button`).toBeGreaterThanOrEqual(4.5);
        for (const ground of ["--color-background", "--color-surface"]) {
          expect(contrastRatio(value("--color-accent-ink"), value(ground)), `${direction} ${scheme} link on ${ground}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
});

describe("size", () => {
  it("stays inside a fifth of the old average reply", () => {
    // The old tool averaged 21,600 characters over these briefs.
    const sizes = Object.values(BRIEFS).flatMap((brief) => [0, 1, 2, 3].map((variation) => JSON.stringify(design({ ...brief, vibe: VIBE, variation })).length));
    expect(sizes.reduce((sum, size) => sum + size, 0) / sizes.length).toBeLessThan(21_600 * 1.2);
  });
});

describe("house style", () => {
  const BANNED = /[\u2013\u2014\u2192\u00b7]|\b(?:seamless|revolutionary|next-gen|cutting-edge|game-chang\w+|world-class|best-in-class|award-winning|trusted by|lorem)\b/i;
  const strings = (value: unknown): string[] =>
    typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(strings) : [];

  it("holds in every design data file", () => {
    const data = { copyFormulas, directions, fontPairs, images, layouts, patterns, palettes, subjects };
    expect(strings(data).filter((text) => BANNED.test(text))).toEqual([]);
  });

  it("holds in what the tools return", () => {
    const outputs = Object.values(BRIEFS).flatMap((brief) => [0, 1, 2, 3].map((variation) => design({ ...brief, vibe: VIBE, variation })));
    const other = chooseImages({ niche: "wooden toys", section: "hero", style: VIBE, orientation: "landscape", count: 3 });
    expect(strings([outputs, other]).filter((text) => BANNED.test(text))).toEqual([]);
  });

  it("never fills a gap in the brief with a claim", () => {
    const variants = deterministicVariants({ kind: "headline", product: "Yoga classes", count: 10 });
    expect(strings(variants).filter((text) => /\d+[%x]|\d{2,}|\bteams\b/.test(text))).toEqual([]);
  });
});
