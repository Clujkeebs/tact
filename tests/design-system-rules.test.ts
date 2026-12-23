import { describe, expect, it } from "vitest";
import { DESIGN_DIRECTIONS } from "../src/data/design-directions";
import { PALETTES } from "../src/data/palettes";
import { chooseImages } from "../src/lib/tools/choose-images";
import { deriveColors } from "../src/lib/tools/design-direction";
import { kitById, namedCss } from "../src/lib/tools/design-kit";
import { designPage } from "../src/lib/tools/design-page";
import { heroRecipe, sectionRecipe } from "../src/lib/tools/design-recipes";
import { readSubject } from "../src/lib/tools/design-subject";
import { getLayoutPatterns } from "../src/lib/tools/layout-patterns";
import { deterministicVariants } from "../src/lib/tools/optimize-copy";
import { DesignPageInput } from "../src/lib/tools/schemas-design";
import { ChooseImagesInput, GetLayoutPatternsInput, OptimizeCopyInput } from "../src/lib/tools/schemas";
import { contrastRatio } from "../src/lib/wcag";

type Raw = Record<string, unknown>;
const design = (raw: Raw) => designPage(DesignPageInput.parse({ page_type: "landing page", vibe: "warm, honest", ...raw }));
const FOUR = [0, 1, 2, 3];

const BRIEFS: Record<string, Raw> = {
  bike: { brief: "A mobile bike repair service in a mid-sized city" },
  restaurant: { brief: "A family-run restaurant serving regional Italian food" },
  yoga: { brief: "A neighbourhood yoga studio with drop-in classes" },
  wallet: { brief: "A self-custody crypto wallet app for people new to crypto" },
  freight: { brief: "B2B analytics product for logistics teams" },
  cli: { brief: "A command line tool that finds why CI is slow" },
  toys: { brief: "An online shop for wooden toys for children aged 2 to 6" },
  funeral: { brief: "A family funeral director in a small town" },
  choir: { brief: "A community choir open to everyone" },
};
const ALL = Object.entries(BRIEFS).flatMap(([name, raw]) => FOUR.map((variation) => ({ name, variation, spec: design({ ...raw, variation }) })));
const parts = (section: (typeof ALL)[number]["spec"]["sections"][number]) => section.classes.parts ?? {};

describe("the signature move is really on the page", () => {
  it("uses the accent at rest in every direction, in the button at least", () => {
    for (const direction of DESIGN_DIRECTIONS) {
      const rest = namedCss(direction, "ds-cta ds-cta-sm").filter((rule) => !rule.includes(":hover") && !rule.includes(":focus"));
      expect(rest.join(" "), direction.id).toMatch(/--color-(cta|accent|accent-ink)\)/);
    }
  });

  it("puts the frame the direction promises in the hero, or in the showcase that follows it", () => {
    for (const { name, variation, spec } of ALL) {
      const direction = DESIGN_DIRECTIONS.find(({ id }) => id === spec.direction.id)!;
      const frame = kitById(direction.id).focus.split(" ").filter((token) => /shadow-raised|--color-accent\)|color-text\)|color-border\)/.test(token));
      const text = JSON.stringify(spec.sections.map((section) => parts(section)));
      if (spec.hero.form === "photo") continue;
      for (const token of frame) expect(text, `${name} ${variation} ${direction.id}`).toContain(token);
    }
  });
});

describe("colour stays readable where surfaces change", () => {
  it("keeps every button skin at 4.5:1 at rest and on hover, and the chosen tab visible on a painted block", () => {
    for (const seed of PALETTES) {
      for (const roles of [seed.light, seed.dark]) {
        if (!roles) continue;
        const { cta, ctaText, accentInk } = deriveColors(roles);
        expect(contrastRatio(cta, ctaText), seed.id).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(roles.text, roles.background), seed.id).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(accentInk, roles.background), seed.id).toBeGreaterThanOrEqual(4.5);
      }
    }
    const kit = kitById("signage");
    expect(kit.focus).toContain("[--color-background:var(--color-accent)]");
    const hover = namedCss(kit.direction, "ds-cta").find((rule) => rule.includes(":hover"))!;
    expect(hover).toContain("background: var(--color-text)");
    expect(hover).toContain("color: var(--color-background)");
  });
});

describe("page rhythm", () => {
  it("sets at most two sections as ruled rows below the hero, never side by side", () => {
    for (const { name, variation, spec } of ALL) {
      const ruled = spec.sections
        .map((section, index) => ({ index, text: [section.classes.card, parts(section).row, parts(section).item].join(" "), name: section.name }))
        .filter(({ text, name: title }) => text.includes("ds-rule") && text.includes("minmax(0,2fr)") && !/hero/i.test(title));
      const lists = ruled.filter(({ text }) => !text.includes("py-[var(--space-4)]"));
      expect(lists.length, `${name} ${variation}: ${lists.map((entry) => entry.name)}`).toBeLessThanOrEqual(2);
      for (const [at, entry] of lists.entries()) if (at > 0) expect(entry.index - lists[at - 1]!.index, `${name} ${variation}`).toBeGreaterThan(1);
    }
  });

  it("keeps a long action out of the top row on a phone", () => {
    const nav = design(BRIEFS.choir!).sections[0]!;
    expect(design(BRIEFS.choir!).copy.primary_action.length).toBeGreaterThan(14);
    expect(parts(nav).action).toContain("hidden sm:block");
  });

  it("keeps links in the nav whole: a comma never splits one label into two", () => {
    for (const { spec } of ALL) {
      const links = spec.sections[0]!.components.find((entry) => entry.startsWith("links: "));
      if (!links) continue; // A focused page carries no links.
      const names = spec.sections.map((section) => section.name.split(",")[0]);
      for (const link of links.slice(7).split(", ")) expect(names).toContain(link);
    }
  });
});

describe("a picture box has the shape of what goes in it", () => {
  it("never puts a phone screen in a landscape box", () => {
    const kit = { ...kitById("product"), screen: "phone" as const };
    for (const recipe of [heroRecipe("product", kit), sectionRecipe("figure", kit), sectionRecipe("figure", kit, { stage: true })]) {
      const text = JSON.stringify(recipe.parts);
      expect(text).toContain("aspect-[9/19]");
      expect(text).not.toContain("aspect-[16/10]");
    }
    for (const { name, spec } of ALL) if (name === "wallet") expect(JSON.stringify(spec.sections)).not.toContain("aspect-[16/10]");
  });

  it("sets terminal output as text", () => {
    const output = design({ ...BRIEFS.cli, layout: undefined }).sections.find((section) => /finds something/i.test(section.name))!;
    expect(parts(output).code).toContain("whitespace-pre");
    expect(JSON.stringify(output.classes)).not.toContain("aspect-");
  });
});

describe("a pricing page has one usual plan", () => {
  const page = design({ page_type: "pricing", ...BRIEFS.freight });
  it("frames it once, and gives the other plans a link", () => {
    const tiers = page.sections.filter((section) => parts(section).usual && !parts(section).table);
    expect(tiers).toHaveLength(1);
    expect(parts(tiers[0]!).price).toContain("ds-display");
    expect(parts(tiers[0]!).link).toContain("ds-link");
    expect(page.direction.signature).toMatch(/usual plan/i);
  });
  it("compares plans in a table with row and column headers", () => {
    const table = page.sections.find((section) => parts(section).table)!;
    expect(Object.keys(parts(table))).toEqual(expect.arrayContaining(["th", "td", "label", "group", "usual"]));
  });
});

describe("reading a brief", () => {
  it("lets the format decide the page and the topic colour it", () => {
    const kinds: [string, string][] = [
      ["A newsletter about personal finance for nurses", "editorial"],
      ["A podcast about football", "editorial"],
      ["A budgeting app for restaurants", "consumer_app"],
    ];
    for (const [brief, archetype] of kinds) expect(readSubject({ brief }).archetype, brief).toBe(archetype);
    const freight = readSubject({ brief: "B2B analytics product for logistics teams" });
    expect(freight.world.join(" ")).toMatch(/lane|dock|load|carrier|shipment/i);
  });

  it("knows an online shop has no door", () => {
    expect(readSubject({ brief: "An online shop for wooden toys" }).reach).toBe("links");
    expect(readSubject({ brief: "A toy shop on the high street" }).reach).toBe("address");
  });

  it("takes contact and visit as goals", () => {
    expect(design({ ...BRIEFS.funeral, goal: "contact" }).copy.primary_action).toMatch(/call|ring|speak|talk/i);
    expect(design({ ...BRIEFS.restaurant, goal: "visit" }).copy.primary_action.length).toBeGreaterThan(3);
  });

  it("says when no word of the vibe moved the design", () => {
    expect(design({ ...BRIEFS.yoga, vibe: "zorp, blim" }).notes.join(" ")).toMatch(/vibe/i);
  });

  it("reads a subject put in the layout tool's style field", () => {
    const reply = getLayoutPatterns(GetLayoutPatternsInput.parse({ page_type: "landing", style: "a yoga and sauna studio" }));
    expect(reply.pattern.id).toMatch(/^classes-/);
  });
});

describe("copy that can be read aloud", () => {
  const CASES = [
    { product: "Harrow & Daughters, a family funeral director in Leeds", audience: "families arranging a funeral", outcome: "a funeral that sounds like them", problem: "a rushed service" },
    { product: "A community choir in Bristol", audience: "people who have never sung in a choir", benefit: "sing without an audition", problem: "auditions" },
    { product: "A dental clinic for nervous patients", audience: "nervous patients", benefit: "stop at any time", problem: "fear of the drill" },
  ];
  it("never sells to a clinic, a club or a bereaved family", () => {
    for (const input of CASES) {
      const lines = (["headline", "subheadline", "value_prop"] as const).flatMap((kind) => deterministicVariants(OptimizeCopyInput.parse({ ...input, kind, count: 8 })).map(({ text }) => text));
      expect(lines.length).toBeGreaterThan(3);
      for (const line of lines) {
        expect(line).not.toMatch(/^(meet|introducing|no more|say goodbye)\b/i);
        expect(line).not.toMatch(/\b(\w+) \1\b/i);
        expect(line).not.toMatch(/\{|\}|undefined|\s{2,}/);
      }
    }
  });
});

describe("pictures", () => {
  const images = (niche: string) => chooseImages(ChooseImagesInput.parse({ niche }));
  it("finds the right world for a phrase, not only for a keyword", () => {
    expect(images("fintech app").searches[0]!.query).toMatch(/payment|card|bank/i);
    expect(images("wellness").direction.avoid.join(" ")).toMatch(/clinic/);
    expect(images("logistics analytics for freight teams").searches[0]!.query).toMatch(/freight|dock|yard|container/i);
    expect(images("family funeral director").direction.avoid.join(" ")).toMatch(/coffins/);
  });
  it("searches for an unknown trade by its nouns, in four words or fewer", () => {
    const { query } = images("a small business that does antique clock restoration for collectors").searches[0]!;
    expect(query.split(" ").length).toBeLessThanOrEqual(4);
    expect(query).toMatch(/clock/);
  });
});
