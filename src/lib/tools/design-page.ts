import { LAYOUT_PATTERNS } from "../../data/layout-patterns";
import { chooseImages } from "./choose-images";
import {
  CONTAINER,
  recipeFor,
  SPACING_STEPS,
  SURFACE_CLASSES,
  type SectionSurface,
} from "./design-recipes";
import { getLayoutPatterns, routeByBrief } from "./layout-patterns";
import { shellRecipe } from "./design-shells";
import { consoleShell } from "./design-shells-console";
import { contentShell } from "./design-shells-content";
import { composePage, placementFor } from "./design-page-layout";
import { pickColors } from "./pick-colors";
import { pickFonts } from "./pick-fonts";
import type { z } from "zod";
import type { DesignPageInput, DesignPageOutput } from "./schemas-design";

type Input = z.infer<typeof DesignPageInput>;
type Output = z.infer<typeof DesignPageOutput>;
type UseCase = "landing" | "dashboard" | "ecommerce" | "blog" | "docs" | "pricing" | "portfolio" | "mobile";

/**
 * design_page — deterministic composition.
 *
 * This tool does not add a second design engine or dataset: it calls the same
 * layout, font, colour and image helpers the individual tools use, with the
 * same brief, then turns their output into one coherent spec. That is why a
 * spec can never contradict pick_fonts or pick_colors, and why the same brief
 * always returns the same tokens.
 */

const USE_CASE_BY_PAGE_TYPE: Record<string, UseCase> = {
  saas_landing: "landing",
  ai_landing: "landing",
  pricing: "pricing",
  ecommerce_pdp: "ecommerce",
  waitlist: "landing",
  docs: "docs",
  blog_post: "blog",
  portfolio: "portfolio",
  dashboard: "dashboard",
  // Touch-first and read at arm's length: the product scale, not the compact one.
  agent_console: "mobile",
  about: "landing",
  features: "landing",
  integrations: "landing",
  changelog: "docs",
  careers: "landing",
  checkout: "pricing",
  thank_you: "landing",
};

const CONSOLE_INDUSTRY = "agent tools";

function buildImagery(input: Input): NonNullable<Output["sections"][number]["imagery"]> {
  const images = chooseImages({
    niche: input.industry ?? input.brief.slice(0, 120),
    section: "hero",
    style: input.vibe,
    orientation: "landscape",
    count: 2,
  });
  return {
    section: "hero",
    direction: images.direction,
    alt_text: images.alt_text[0] ?? "",
    searches: images.searches.map(({ source, query, url }) => ({ source, query, url })),
    generation_prompt: images.generation_prompt,
    notes: images.notes,
  };
}

export function designPage(input: Input): Output {
  const routed = routeByBrief(input.page_type, input.brief);
  const layout = getLayoutPatterns({
    page_type: routed ?? input.page_type,
    goal: input.goal,
    industry: input.industry,
    style: input.vibe,
    include_markup: false,
    max_sections: input.max_sections,
  });

  // An agent console with no industry is ranked for agent tools, so a vibe such as
  // "calm, premium" cannot fall through to a beauty or editorial palette.
  const isConsole = layout.pattern.page_type === "agent_console";
  const rankingIndustry = input.industry ?? (isConsole ? CONSOLE_INDUSTRY : undefined);

  // Variation n takes the (n+1)th ranked pairing and palette. Both rankings are
  // deterministic, so a variation is repeatable, and the default (0) is unchanged.
  const variation = input.variation ?? 0;
  const fonts = pickFonts({
    vibe: input.vibe,
    industry: rankingIndustry,
    use_case: USE_CASE_BY_PAGE_TYPE[layout.pattern.page_type] ?? "landing",
    tone: input.scheme,
    count: variation + 1,
  });
  const colors = pickColors({
    brand: input.brand,
    industry: rankingIndustry,
    mood: input.vibe,
    base_color: input.base_color,
    scheme: input.scheme,
    count: variation + 1,
  });

  const pair = fonts.pairs[variation % fonts.pairs.length]!;
  const palette = colors.palettes[variation % colors.palettes.length]!;
  const SPACING = {
    base_px: 4,
    steps: SPACING_STEPS,
    container_px: 1200,
    prose_px: 680,
    radius: { sm: 8, md: 12, lg: 20, pill: 9999 },
  };

  const typeVars = pair.scale
    .map(
      (step) =>
        `  --text-${step.name}: ${step.size};\n  --leading-${step.name}: ${step.line_height};\n  --tracking-${step.name}: ${step.letter_spacing};`,
    )
    .join("\n");
  const spacingVars = [
    ...SPACING.steps.map((step) => `  --space-${step.name}: ${step.rem};`),
    `  --container-page: ${SPACING.container_px}px;`,
    `  --container-prose: ${SPACING.prose_px}px;`,
    `  --radius-sm: ${SPACING.radius.sm}px;`,
    `  --radius-md: ${SPACING.radius.md}px;`,
    `  --radius-lg: ${SPACING.radius.lg}px;`,
    `  --radius-pill: ${SPACING.radius.pill}px;`,
  ].join("\n");
  const css = `${palette.css}\n\n:root {\n${pair.css.heading}\n${pair.css.body}\n${typeVars}\n${spacingVars}\n}`;

  const tailwindColors = Object.fromEntries(
    Object.entries(palette.roles).map(([role, value]) => [
      role.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`),
      value,
    ]),
  );

  const recipes = layout.pattern.sections.map(
    (section) =>
      consoleShell(layout.pattern.page_type, section.name) ??
      shellRecipe(layout.pattern.page_type, section.name) ??
      contentShell(layout.pattern.page_type, section.name) ??
      recipeFor(section.name),
  );
  const heroImagery = recipes.some((recipe) => recipe.imagery) ? buildImagery(input) : null;
  let contentIndex = 0;

  const sections = layout.pattern.sections.map((section, index) => {
    const recipe = recipes[index]!;
    const { region, placement } = placementFor(layout.pattern.page_type, section.name);
    let surface: SectionSurface;
    if (recipe.surface === "alternate") {
      surface = contentIndex % 2 === 0 ? "background" : "surface";
      contentIndex += 1;
    } else {
      surface = recipe.surface;
    }
    return {
      order: section.order,
      name: section.name,
      purpose: section.purpose,
      components: section.components,
      copy_notes: section.copy_notes,
      conversion_tip: section.conversion_tip,
      surface,
      layout: recipe.layout,
      region,
      placement,
      classes: {
        section: `${recipe.padding} ${SURFACE_CLASSES[surface]}`,
        container: CONTAINER,
        grid: recipe.grid,
        heading: recipe.heading,
        body: recipe.body,
        cta: recipe.cta,
        card: recipe.card,
        form: recipe.form ?? null,
      },
      imagery: recipe.imagery ? heroImagery : null,
    };
  });

  const confidence = routed ? "brief" : layout.resolution.confidence;
  const seed = LAYOUT_PATTERNS.find((pattern) => pattern.id === layout.pattern.id);
  const truncated = Boolean(seed && seed.sections.length > layout.pattern.sections.length);

  const notes = [
    "This is a design specification, not rendered HTML: the classes assume Tailwind with the returned theme merged, and the CSS variables in `tokens.css`. The repository render proof compiles them for the tested docs, dashboard, checkout, PDP and single-column layouts at 1280px and asserts region geometry; it does not judge visual quality.",
    "Apply `page.wrapper` and `page.grid` to the same parent, then render the sections as its children; each section's `placement` positions it at `lg`.",
    "Contrast is measured for the ten text pairs in `tokens.contrast`; hover, focus, disabled and placeholder states still need a manual check.",
    "Imagery is art direction plus search queries; Tact does not supply or license the asset.",
    "The layout pattern is curated for the page type; `audit_page` measures the built page, not this spec.",
  ];
  if (routed) {
    notes.push(
      `The brief describes an agent the owner commands, so page type "${input.page_type}" was routed to ${routed}: a KPI row, chart and table are the wrong archetype for it. A brief about analytics, metrics or usage keeps the dashboard shell.`,
    );
  } else if (confidence !== "exact") {
    notes.push(
      `Requested page type "${input.page_type}" matched ${layout.pattern.page_type} with confidence "${layout.resolution.confidence}"; check that the section order fits.`,
    );
  }
  if (rankingIndustry !== input.industry) {
    notes.push(
      `No industry was given, so type and colour were ranked for "${CONSOLE_INDUSTRY}"; pass \`industry\` to rank for another.`,
    );
  }
  if (truncated) {
    notes.push(
      `The layout was trimmed to ${layout.pattern.sections.length} sections by \`max_sections\`; the omitted sections are still worth considering.`,
    );
  }
  if (palette.wcag.adjusted) {
    notes.push("Some palette roles were nudged to reach WCAG AA; `tokens.contrast.adjusted` is true.");
  }
  // A console has no conversion goal to tune, so the goal mismatch note would be noise.
  if (layout.pattern.goal !== input.goal && !isConsole) {
    notes.push(
      `The pattern is tuned for "${layout.pattern.goal}" while the brief goal is "${input.goal}"; \`goal\` does not reorder the curated sections.`,
    );
  }

  const checklist = [
    ...layout.pattern.checklist,
    "Merge `tokens.tailwind` into tailwind.config and paste `tokens.css` into the global stylesheet.",
    "Replace every placeholder with the real offer; never invent a logo, number or testimonial.",
    "Run `audit_page` on the built page, apply the top three fixes, then `verify_fix` to prove the score moved.",
    "Check keyboard focus and the accent/accentText pair before shipping.",
  ].filter((item, index, all) => all.indexOf(item) === index);

  return {
    brief: {
      text: input.brief,
      page_type: input.page_type,
      resolved_page_type: layout.pattern.page_type,
      goal: input.goal,
      industry: input.industry ?? null,
      audience: input.audience ?? null,
      vibe: input.vibe,
      scheme: input.scheme,
    },
    direction: {
      summary: `${layout.pattern.name} for ${input.brief}, in ${pair.heading.family} / ${pair.body.family} on the ${palette.name} palette.`,
      principles: [
        ...(isConsole
          ? [
              "The command surface is the interface: the mic is the one large accent element, and nothing competes with it.",
              "Motion means work is happening: stream step lines and elapsed time on live jobs; idle screens are still.",
            ]
          : []),
        "One accent colour owns every primary action; surfaces stay neutral.",
        `Type contrast comes from the ${pair.scale.length}-step scale and weight, not extra families.`,
        "Repeating content sections alternate background and surface; fixed bands such as the hero, proof and app shell keep their own.",
        "Every section has one job; if it needs two headlines, split it.",
      ],
      rationale: [
        fonts.recommendation.why,
        palette.rationale,
        layout.pattern.summary,
        ...(input.audience ? [`Written for ${input.audience}.`] : []),
      ],
    },
    tokens: {
      palette: {
        id: palette.id,
        name: palette.name,
        scheme: palette.scheme,
        origin: palette.origin,
      },
      colors: palette.roles,
      contrast: {
        worst_ratio: palette.wcag.worst_ratio,
        aa_text: palette.wcag.aa_text,
        aaa_text: palette.wcag.aaa_text,
        adjusted: palette.wcag.adjusted,
      },
      typography: {
        pair_id: pair.id,
        heading: pair.heading,
        body: pair.body,
        scale: pair.scale,
      },
      spacing: SPACING,
      css,
      tailwind: {
        theme: {
          extend: {
            colors: tailwindColors,
            fontFamily: pair.tailwind.fontFamily,
          },
        },
      },
    },
    page: composePage(layout.pattern.page_type, sections),
    layout: {
      pattern_id: layout.pattern.id,
      page_type: layout.pattern.page_type,
      name: layout.pattern.name,
      summary: layout.pattern.summary,
      goal: layout.pattern.goal,
      requested_page_type: input.page_type,
      confidence,
      truncated,
    },
    sections,
    checklist,
    notes,
    next: [
      ...(isConsole
        ? [
            "Wire the command surface to the agent first: voice and text submit the same command, and live work streams from the agent's real events",
          ]
        : [
            `optimize_copy for the hero headline and primary CTA${input.audience ? `, written for ${input.audience}` : ""}`,
            "choose_images for the remaining sections that need photography",
          ]),
      "audit_page on the built page to score hierarchy, CTA and trust",
      "verify_fix after applying the fixes, with the old page as `before`",
    ],
  };
}
