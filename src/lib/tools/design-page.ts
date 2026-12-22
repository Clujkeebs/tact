import { discoveryPlan } from "./discovery";
import type { DesignDirectionId } from "../../data/design-directions";
import type { SectionStructure } from "../../data/design-layouts";
import { imagesFor, searchUrl } from "./choose-images";
import { curatedLayout, landingLayout, layoutById, planLooks, type Look, type PlannedLayout, type PlannedSection } from "./design-choice";
import { deriveColors, directionReason, directionSpacing, REDUCED_MOTION_CSS, systemCss } from "./design-direction";
import { kitById, namedCss, type Kit } from "./design-kit";
import { rankFonts, rankPalettes, vibeUnderstood, type LookBrief } from "./design-looks";
import { composePage, placementFor } from "./design-page-layout";
import { FRAMED_LATER, heroRecipe, recipeFor, sectionRecipe, SURFACE_CLASSES, type Recipe, type SectionSurface } from "./design-recipes";
import { contentShell } from "./design-shells-content";
import { shellRecipe } from "./design-shells";
import { actionFor, copyBrief, openingFor } from "./design-story";
import { plainSubject, readSubject, type SubjectReading } from "./design-subject";
import { curatedPatternFor, landingArchetype, patternPageType, resolvePageType } from "./layout-patterns";
import { derivedPalette, paletteOut } from "./pick-colors";
import { fontPairOut } from "./pick-fonts";
import type { z } from "zod";
import type { DesignPageInput, DesignPageOutput } from "./schemas-design";

type Input = z.infer<typeof DesignPageInput>;
type Output = z.infer<typeof DesignPageOutput>;

/**
 * design_page: deterministic composition.
 *
 * The brief is read for its subject, the subject and vibe choose an art
 * direction, and the direction decides everything a visitor would notice:
 * spacing, corners, type scale, layout, hero, palette and the one signature
 * move. The rankings and builders are the ones pick_fonts, pick_colors,
 * get_layout_patterns and choose_images use, so a spec never contradicts them,
 * and the same brief always returns the same spec.
 */

const USE_CASE_BY_PAGE_TYPE: Record<string, string> = {
  pricing: "pricing",
  shop_home: "ecommerce",
  ecommerce_pdp: "ecommerce",
  docs: "docs",
  blog_post: "blog",
  portfolio: "portfolio",
  dashboard: "dashboard",
  changelog: "docs",
  checkout: "pricing",
};

/** Businesses people ring before they do anything else. */
const ASKS_BY_PHONE = new Set<string>(["professional", "trade", "general"]);

/** Screens people work in, where a poster or a full-bleed photograph would be in the way. */
const APP_PAGES = new Set(["dashboard", "docs", "checkout", "changelog", "integrations"]);

/** Structures that show a photograph of the real thing when the hero does not. */
const PHOTO_SECTIONS: SectionStructure[] = ["products", "gallery", "people", "tiles", "split"];
const photoRank = (structure: SectionStructure | null) => (structure === "hero" || structure === null ? -1 : (PHOTO_SECTIONS.indexOf(structure) + 10) % 10);

/**
 * Type and colour for variation n. Each look takes the best pairing and palette
 * its direction ranks first that no earlier look has used, so a later variation
 * is a different design rather than the same one with a new accent.
 */
function chooseLook(input: Input, subject: SubjectReading, looks: Look[], useCase: string, notes: string[]) {
  const used = { pairs: new Set<string>(), headings: new Set<string>(), palettes: new Set<string>() };
  const pinned = (id: string) => (entry: { seed: { id: string }; scheme: string }) => id === entry.seed.id || id === `${entry.seed.id}-${entry.scheme}`;
  const last = looks.length - 1;
  for (let index = 0; ; index += 1) {
    const { direction } = looks[index]!.direction;
    const brief: LookBrief = { vibe: input.vibe, industry: input.industry, useCase, subject, direction };
    const fonts = rankFonts(brief);
    const palettes = rankPalettes(brief, [input.scheme]);
    const font =
      fonts.find(({ pair }) => !used.pairs.has(pair.id) && !used.headings.has(pair.heading)) ??
      fonts.find(({ pair }) => !used.pairs.has(pair.id)) ??
      fonts[0]!;
    const palette = palettes.find(({ seed }) => !used.palettes.has(seed.id)) ?? palettes[0]!;
    if (index < last) {
      used.pairs.add(font.pair.id);
      used.headings.add(font.pair.heading);
      used.palettes.add(palette.seed.id);
      continue;
    }
    const pinnedFont = input.font_pair ? fonts.find(({ pair }) => pair.id === input.font_pair) : undefined;
    const pinnedPalette = input.palette ? palettes.find(pinned(input.palette)) : undefined;
    if (input.font_pair && !pinnedFont) notes.push(`No font pair has the id "${input.font_pair}"; the ranked choice was used.`);
    if (input.palette && !pinnedPalette) notes.push(`No ${input.scheme} palette has the id "${input.palette}"; the ranked choice was used.`);
    const chosenFont = pinnedFont ?? font;
    return {
      seed: chosenFont.pair,
      pair: fontPairOut(chosenFont, { subject, direction, useCase }),
      palette:
        input.base_color && !pinnedPalette
          ? derivedPalette(input.base_color, input.scheme, input.brand)
          : paletteOut(pinnedPalette ?? palette, subject, direction.name),
    };
  }
}

/** Rows between rules are one voice: two sections of them on a page, and never two in a row. */
const RULED_SECTIONS = 2;

function recipesFor(layout: PlannedLayout, pageType: string, kit: Kit): Recipe[] {
  // A headline that opens the page alone hands the signature move to the first screen after it.
  const stage = layout.hero === "headline" && FRAMED_LATER.has(kit.direction.id) ? layout.sections.findIndex(({ structure }) => structure === "figure") : -1;
  const plain = layout.sections.map((section, index): Recipe => {
    if (section.structure === "hero" && layout.hero) return heroRecipe(layout.hero, kit, { stage: stage >= 0 });
    if (section.structure) return sectionRecipe(section.structure, kit, { stage: index === stage });
    return (section.name === "Pricing hero" ? recipeFor(section.name, kit) : null) ?? shellRecipe(pageType, section.name, kit) ?? contentShell(pageType, section.name, kit) ?? recipeFor(section.name, kit);
  });
  // Rows that have to be rows (a menu, a timetable) are counted first; the rest take what is left.
  const open = layout.sections.map(({ structure }, index) => (structure && structure !== "hero" && plain[index]!.rows ? sectionRecipe(structure, kit, { relief: true }) : null));
  const free = open.map((recipe) => Boolean(recipe && !recipe.rows));
  let left = RULED_SECTIONS - plain.filter((recipe, index) => recipe.rows && !free[index]).length;
  const out = [...plain];
  plain.forEach((recipe, index) => {
    if (!free[index]) return;
    const beside = out[index - 1]?.rows || (plain[index + 1]?.rows && !free[index + 1]);
    if (left > 0 && !beside) left -= 1;
    else out[index] = open[index]!;
  });
  return out;
}

/** The proportions of the picture a recipe leaves room for, as they are on a wide screen. */
function aspectOf(recipe: Recipe): string {
  const slot = Object.entries(recipe.parts ?? {}).find(([name]) => ["media", "figure", "focus", "stage"].includes(name))?.[1] ?? recipe.card ?? "";
  return (/lg:aspect-\[(\d+\/\d+)\]/.exec(slot) ?? /aspect-\[(\d+\/\d+)\]/.exec(slot) ?? /aspect-(square)/.exec(slot))?.[1]?.replace("square", "1/1") ?? "4/3";
}

/** A page is one shoot: a lead picture and at most three more. */
const PICTURES = 4;

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

export function designPage(input: Input): Output {
  const notes: string[] = [];
  const pin = input.layout ? layoutById(input.layout) : null;
  if (input.layout && !pin) notes.push(`No layout has the id "${input.layout}"; the best match was used.`);

  const resolved = resolvePageType(input.page_type);
  const pinnedPattern = pin && "pattern" in pin ? pin.pattern : null;
  const pageType = pin
    ? pinnedPattern
      ? patternPageType(pinnedPattern)
      : resolved.type === "shop_home"
        ? "shop_home"
        : "saas_landing"
    : (resolved.type ?? "saas_landing");

  const subject = readSubject({
    brief: input.brief,
    industry: input.industry,
    audience: input.audience,
    brand: input.brand,
    fallback: pageType === "shop_home" ? "shop" : undefined,
  });
  const variation = input.variation ?? 0;
  const goal = input.goal ?? (pageType === "saas_landing" && ASKS_BY_PHONE.has(subject.archetype) ? "contact" : "signup");
  const archetype = pin && "variant" in pin ? pin.archetype : pinnedPattern ? null : landingArchetype(pageType, subject.archetype);
  const looks = planLooks({
    subject,
    vibe: input.vibe,
    goal,
    archetype,
    app: APP_PAGES.has(pageType),
    direction: input.direction,
    variation,
  });
  const look = looks[variation]!;
  const variant = pin && "variant" in pin ? pin.variant : look.variant;
  const layout = variant
    ? landingLayout(variant, subject, goal, input.max_sections)
    : curatedLayout(pinnedPattern ?? curatedPatternFor(pageType, input.vibe).id, input.max_sections)!;

  const { direction } = look.direction;
  const kit: Kit = { ...kitById(direction.id as DesignDirectionId), screen: subject.screen, reach: subject.reach, longAction: actionFor(subject, goal).length > 14 };
  const useCase = USE_CASE_BY_PAGE_TYPE[pageType] ?? "landing";
  const { seed, pair, palette } = chooseLook(input, subject, looks, useCase, notes);
  const opening = openingFor(pageType, layout, subject, direction);

  const spacing = {
    base_px: 4,
    steps: directionSpacing(direction),
    container_px: direction.container,
    prose_px: direction.prose,
    radius: { sm: direction.radius[0], md: direction.radius[1], lg: direction.radius[2], pill: 9999 },
  };
  const recipes = recipesFor(layout, pageType, kit);
  // Every section with room for a photograph gets one, the ones only the business can supply first.
  const wanted = layout.sections
    .map(({ structure }, index) => ({ index, structure }))
    .filter(({ index, structure }) => recipes[index]!.imagery || (kit.screen === "photo" && subject.seed.photo && structure !== null && PHOTO_SECTIONS.includes(structure)))
    .sort((a, b) => photoRank(a.structure) - photoRank(b.structure) || a.index - b.index)
    .slice(0, PICTURES)
    .map(({ index }) => index)
    .sort((a, b) => a - b);
  let contentIndex = 0;

  const sections: Output["sections"] = layout.sections.map((section, index) => {
    const recipe = recipes[index]!;
    const twin = recipes.slice(0, index).findIndex((earlier) => earlier.layout === recipe.layout);
    let surface: SectionSurface;
    if (recipe.surface === "alternate") {
      surface = contentIndex % 2 === 0 ? "background" : "surface";
      contentIndex += 1;
    } else {
      surface = recipe.surface;
    }
    // A card in the surface tint needs plain ground under it, or it is not there.
    if (surface === "surface" && /(^| )bg-\[var\(--color-surface\)\]/.test(recipe.card ?? "")) surface = "background";
    return {
      order: section.order,
      name: section.name,
      purpose: section.purpose,
      components: section.components,
      copy_notes: section.copy_notes,
      conversion_tip: section.conversion_tip,
      surface,
      layout: twin >= 0 ? `Same structure as "${layout.sections[twin]!.name}", section ${twin + 1}.` : recipe.layout,
      ...placementFor(pageType, section.name, layout.sections.length),
      classes: {
        section: `${recipe.padding} ${SURFACE_CLASSES[surface]}`,
        container: recipe.container ?? kit.container,
        grid: recipe.grid,
        heading: recipe.heading,
        body: recipe.body,
        cta: recipe.cta,
        card: recipe.card,
        form: recipe.form ?? null,
        ...(recipe.parts ? { parts: recipe.parts } : {}),
      },
      imagery: wanted.includes(index) ? imageryFor(input, subject, section, aspectOf(recipe), wanted.indexOf(index), layout.sections[wanted[0]!]!.name) : null,
    };
  });

  const css = [
    palette.css,
    "",
    ":root {",
    `  ${pair.css.heading}`,
    `  ${pair.css.body}`,
    ...pair.scale.flatMap((step) => [
      `  --text-${step.name}: ${step.size};`,
      `  --leading-${step.name}: ${step.line_height};`,
      `  --tracking-${step.name}: ${step.letter_spacing};`,
    ]),
    ...spacing.steps.map((step) => `  --space-${step.name}: ${step.rem};`),
    `  --container-page: ${spacing.container_px}px;`,
    `  --container-prose: ${spacing.prose_px}px;`,
    `  --radius-sm: ${spacing.radius.sm}px;`,
    `  --radius-md: ${spacing.radius.md}px;`,
    `  --radius-lg: ${spacing.radius.lg}px;`,
    `  --radius-pill: ${spacing.radius.pill}px;`,
    ...systemCss(direction, seed, pair.scale, deriveColors(palette.roles)),
    "}",
    "",
    REDUCED_MOTION_CSS,
    "",
    ...namedCss(direction, JSON.stringify(sections.map((section) => section.classes))),
  ].join("\n");

  notes.push(
    "This is a design specification, not rendered HTML. Paste `tokens.css` first: it defines the `ds-` classes; every other class is a Tailwind 3 or 4 utility.",
    "Apply `page.wrapper` and `page.grid` to the same parent, then render the sections as its children; each section's `placement` positions it at `lg`.",
    "`classes.parts` names the pieces inside a section; its `layout` says where each goes.",
    "Text pairs are measured for contrast; hover, focus, disabled and placeholder states still need a manual check.",
    "Imagery is art direction plus search queries; Tact does not supply or license the asset.",
  );
  if (!vibeUnderstood(input.vibe)) {
    notes.unshift("No word in `vibe` is one the tables know, so the subject alone chose the design. Words such as calm, bold, plain, warm or precise will move it.");
  }
  if (!subject.id && archetype && subject.confidence === "low") {
    notes.unshift(`No subject was recognised by name; the shape of the words says this is ${subject.label}, so it is laid out as one. Pass \`industry\` if that is wrong.`);
  } else if (!subject.id && archetype) {
    notes.unshift(
      "The subject was not recognised, so this is a neutral design. Pass `industry` (what kind of business or product this is) or a more specific vibe, and call again.",
    );
  }
  if (resolved.confidence !== "exact") {
    notes.push(`Requested page type "${input.page_type}" matched ${pageType} with confidence "${resolved.confidence}"; check that the section order fits.`);
  }
  if (layout.truncated) {
    notes.push(`The layout was trimmed to ${layout.sections.length} sections by \`max_sections\`; the omitted sections are still worth considering.`);
  }
  if (palette.wcag.adjusted) {
    notes.push("Some palette roles were nudged to reach WCAG AA.");
  }
  if (!variant && layout.goal !== goal) {
    notes.push(`The pattern is tuned for "${layout.goal}" while the brief goal is "${goal}"; \`goal\` does not reorder the curated sections.`);
  }

  return {
    discovery: discoveryPlan(pageType, input.canonical_url),
    brief: {
      text: input.brief,
      page_type: input.page_type,
      resolved_page_type: pageType,
      goal,
      industry: input.industry ?? null,
      audience: input.audience ?? null,
      vibe: input.vibe,
      scheme: input.scheme,
    },
    subject: { id: subject.id, label: subject.label, confidence: subject.confidence, matched: subject.matched, ...(subject.topic ? { topic: subject.topic.label } : {}), ...(subject.modifiers.length > 0 ? { modifiers: subject.modifiers } : {}) },
    direction: {
      id: direction.id,
      name: direction.name,
      summary: `${direction.name}: ${lowerFirst(direction.idea)} Brief: ${input.brief}`,
      signature: opening.signature,
      principles: [
        `Space: ${direction.density}. Sections pad ${direction.space[direction.section[0] - 1]}px on small screens and ${direction.space[direction.section[1] - 1]}px above 640px; running text stops at ${direction.measure} characters.`,
        `Type: ${pair.heading.family}${pair.heading.family === pair.body.family ? " in every role" : ` for headings, ${pair.body.family} for everything else`}, on a ${direction.id === "neutral" ? "fixed" : direction.type.ratio} scale. Contrast comes from size and weight, not a third family.`,
        `Borders: ${lowerFirst(direction.border.use)} Shadows: ${lowerFirst(direction.shadow.use)}`,
        `Motion: ${lowerFirst(direction.motion.use)} All of it stops under prefers-reduced-motion.`,
        `Colour: ${lowerFirst(direction.accent)}`,
      ],
      rationale: [
        input.direction ? `${direction.name} was requested.` : directionReason(look.direction, subject),
        pair.rationale,
        palette.rationale,
        ...(input.audience ? [`Written for ${input.audience}.`] : []),
      ],
      avoid: [...new Set([...direction.avoid.slice(0, 3), ...subject.seed.avoid])].slice(0, 5),
    },
    hero: { form: opening.form, concept: opening.concept },
    copy: copyBrief({ ...input, goal }, subject, opening.form),
    tokens: {
      palette: { id: palette.id, name: palette.name, scheme: palette.scheme, origin: palette.origin },
      colors: palette.roles,
      contrast: {
        worst_ratio: palette.wcag.worst_ratio,
        aa_text: palette.wcag.aa_text,
        aaa_text: palette.wcag.aaa_text,
        adjusted: palette.wcag.adjusted,
      },
      typography: { pair_id: pair.id, heading: pair.heading, body: pair.body, scale: pair.scale },
      spacing,
      css,
      tailwind: {
        theme: {
          extend: {
            colors: Object.fromEntries(
              Object.entries(palette.roles).map(([role, value]) => [role.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`), value]),
            ),
            fontFamily: pair.tailwind.fontFamily,
          },
        },
      },
    },
    page: composePage(pageType, sections),
    layout: {
      pattern_id: layout.id,
      page_type: pageType,
      name: layout.name,
      summary: layout.summary,
      goal: layout.goal,
      requested_page_type: input.page_type,
      confidence: resolved.confidence,
      truncated: layout.truncated,
    },
    sections,
    checklist: [
      ...new Set([
        ...layout.checklist,
        "Paste `tokens.css` into the global stylesheet and load the two font URLs.",
        "Every fact comes from the owner: ask for `copy.facts_needed`, and leave a section out rather than invent a name, number or quotation.",
        "The signature move appears once. If a second thing on the page competes with it, take that one out.",
        "Run `audit_page` on the built page, apply the top three fixes, then `verify_fix` to prove the score moved.",
      ]),
    ],
    notes,
    next: [
      `optimize_copy for the hero headline and primary CTA${input.audience ? `, written for ${input.audience}` : ""}`,
      "choose_images for the remaining sections that need photography",
      "audit_page on the built page to score hierarchy, CTA and trust",
      `The same brief with variation ${(variation + 1) % 4} for a different direction, layout, type and palette`,
    ],
  };
}

/**
 * One picture. The first carries the full direction; the others are from the
 * same shoot, so they say only what is different about them.
 */
function imageryFor(input: Input, subject: SubjectReading, section: PlannedSection, aspect: string, nth: number, lead: string): Output["sections"][number]["imagery"] {
  const { structure } = section;
  const isHero = structure === "hero" || structure === null;
  const kind = isHero ? "hero" : structure === "people" ? "team" : structure === "products" ? "product" : "feature";
  const [width, height] = aspect.split("/").map(Number) as [number, number];
  const images = imagesFor(
    {
      niche: input.industry ?? (subject.id ? subject.label.replace(/^an? /, "") : plainSubject(input.brief)),
      section: kind,
      style: input.vibe,
      orientation: width > height ? "landscape" : width < height ? "portrait" : "square",
      count: 4,
    },
    subject,
  );
  const queries = [...new Set(images.searches.map(({ query }) => query))];
  const query = queries[nth];
  const lens = structure === "people" ? "portrait at work" : structure === "products" ? "plain background" : structure === "gallery" ? "wide view" : "close up";
  // More pictures than searches: ask for the same subject from another distance.
  const further = `${queries[0]!.split(" ").slice(0, 3).join(" ")} ${lens}`;
  const searches = query
    ? images.searches.filter((entry) => entry.query === query).map(({ source, query: text, url }) => ({ source, query: text, url }))
    : [{ source: "unsplash" as const, query: further, url: searchUrl("unsplash", further, "landscape") }];
  if (nth === 0) {
    return { section: kind, aspect, direction: images.direction, alt_text: images.alt_text[0] ?? "", searches, generation_prompt: images.generation_prompt, notes: images.notes.slice(1, 3) };
  }
  const what =
    structure === "people"
      ? "Each person who works there, by name, in the place they work"
      : structure === "products"
        ? "One product to a picture, whole, all at the same scale on the same ground"
        : structure === "gallery"
          ? `Real pictures of different things, not four of one: a wide view, the work, a detail${subject.world.length > 1 ? `; look for ${subject.world.slice(0, 3).join(", ")}` : ""}`
          : `${section.name}: a closer view than the first picture, of one thing the text beside it names`;
  return {
    section: kind,
    aspect,
    direction: { style: `Same shoot as "${lead}"`, composition: images.direction.composition, subject: what, lighting: "The same light", color_treatment: "The same grade", avoid: [] },
    alt_text: "Say who or what is in the picture you use, in one plain sentence.",
    searches: searches.slice(0, 1),
    generation_prompt: "",
    notes: [structure === "people" ? "Real staff only. With no portraits yet, set names and roles as text and leave the pictures out." : `Crop to ${width}:${height}. Stock is a stand-in until the real picture exists.`],
  };
}
