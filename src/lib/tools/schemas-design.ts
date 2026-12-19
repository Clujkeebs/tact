import { CanonicalUrl, DiscoveryPlan } from "./discovery";
import { z } from "zod";
import { AUDIT_GOALS, FontFamilySchema, PaletteRolesSchema, TypeStepSchema } from "./schemas";

/**
 * design_page contract.
 *
 * Kept in its own module so the shared tool contracts do not keep growing past
 * the 300-line rule. REST, MCP, OpenAPI, docs and the CLI still read it through
 * the single registry.
 */

export const DesignPageShape = {
  canonical_url: CanonicalUrl.optional().describe("Final public URL, when known. Omit for private pages."),
  brief: z
    .string()
    .min(2)
    .max(300)
    .describe("What the page is for, in plain words, e.g. 'Tact, an API that gives coding agents design taste'"),
  page_type: z
    .string()
    .min(2)
    .max(80)
    .default("saas_landing")
    .describe("Page archetype or alias: saas_landing, pricing, ecommerce_pdp, docs, blog_post, portfolio, dashboard, waitlist, about, features, integrations, changelog, careers, checkout, thank_you"),
  industry: z.string().min(2).max(80).optional().describe("e.g. 'developer tools', 'fintech'"),
  audience: z.string().min(2).max(160).optional().describe("Who the page is written for"),
  vibe: z.string().min(2).max(160).describe("Brand mood, e.g. 'technical, editorial, confident'"),
  goal: z.enum(AUDIT_GOALS).default("signup").describe("What the page is trying to make happen"),
  scheme: z.enum(["light", "dark"]).default("light"),
  brand: z
    .string()
    .max(80)
    .optional()
    .describe("Brand name, used to name a palette derived from base_color"),
  base_color: z
    .string()
    .regex(/^#?[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/)
    .optional()
    .describe("Optional brand hex; the palette is derived from it"),
  max_sections: z.number().int().min(1).max(16).optional().describe("Trim the layout pattern to this many sections"),
  variation: z
    .number()
    .int()
    .min(0)
    .max(23)
    .default(0)
    .describe(
      "Which of the ranked looks to use for this brief. 0 is the best match; each step picks the next font pairing and palette, so the same brief gives a different, still deterministic, look per variation.",
    ),
};

export const DesignPageInput = z.object(DesignPageShape);

export const SectionForm = z.object({
  form: z.string(),
  label: z.string(),
  input: z.string(),
  button: z.string(),
  note: z.string(),
});

const SectionClasses = z.object({
  section: z.string(),
  container: z.string(),
  grid: z.string(),
  heading: z.string(),
  body: z.string(),
  cta: z.string().nullable(),
  card: z.string().nullable(),
  form: SectionForm.nullable(),
});

const DesignImagery = z.object({
  section: z.string(),
  direction: z.object({
    style: z.string(),
    composition: z.string(),
    subject: z.string(),
    lighting: z.string(),
    color_treatment: z.string(),
    avoid: z.array(z.string()),
  }),
  alt_text: z.string(),
  searches: z.array(
    z.object({
      source: z.enum(["unsplash", "pexels"]),
      query: z.string(),
      url: z.string(),
    }),
  ),
  generation_prompt: z.string(),
  notes: z.array(z.string()),
});

export const DesignPageOutput = z.object({
  discovery: DiscoveryPlan,
  brief: z.object({
    text: z.string(),
    page_type: z.string(),
    resolved_page_type: z.string(),
    goal: z.string(),
    industry: z.string().nullable(),
    audience: z.string().nullable(),
    vibe: z.string(),
    scheme: z.enum(["light", "dark"]),
  }),
  direction: z.object({
    summary: z.string(),
    principles: z.array(z.string()),
    rationale: z.array(z.string()),
  }),
  tokens: z.object({
    palette: z.object({
      id: z.string(),
      name: z.string(),
      scheme: z.enum(["light", "dark"]),
      origin: z.string(),
    }),
    colors: PaletteRolesSchema,
    contrast: z.object({
      worst_ratio: z.number(),
      aa_text: z.boolean(),
      aaa_text: z.boolean(),
      adjusted: z.boolean(),
    }),
    typography: z.object({
      pair_id: z.string(),
      heading: FontFamilySchema,
      body: FontFamilySchema,
      scale: z.array(TypeStepSchema),
    }),
    spacing: z.object({
      base_px: z.number().int(),
      steps: z.array(
        z.object({
          name: z.string(),
          px: z.number().int(),
          rem: z.string(),
          usage: z.string(),
        }),
      ),
      container_px: z.number().int(),
      prose_px: z.number().int(),
      radius: z.object({
        sm: z.number().int(),
        md: z.number().int(),
        lg: z.number().int(),
        pill: z.number().int(),
      }),
    }),
    css: z.string(),
    tailwind: z.object({
      theme: z.object({
        extend: z.object({
          colors: z.record(z.string(), z.string()),
          fontFamily: z.record(z.string(), z.array(z.string())),
        }),
      }),
    }),
  }),
  page: z.object({
    layout: z.enum(["single_column", "docs", "dashboard", "checkout", "pdp"]),
    wrapper: z.string(),
    grid: z.string(),
    regions: z.array(
      z.object({
        id: z.enum(["header", "nav", "main", "aside", "footer"]),
        label: z.string(),
        section_orders: z.array(z.number().int()),
      }),
    ),
  }),
  layout: z.object({
    pattern_id: z.string(),
    page_type: z.string(),
    name: z.string(),
    summary: z.string(),
    goal: z.string(),
    requested_page_type: z.string(),
    confidence: z.enum(["exact", "alias", "fuzzy", "none"]),
    truncated: z.boolean(),
  }),
  sections: z.array(
    z.object({
      order: z.number().int(),
      name: z.string(),
      purpose: z.string(),
      components: z.array(z.string()),
      copy_notes: z.string(),
      conversion_tip: z.string(),
      surface: z.enum(["background", "surface", "elevated"]),
      layout: z.string(),
      region: z.enum(["header", "nav", "main", "aside", "footer"]),
      placement: z.string().nullable(),
      classes: SectionClasses,
      imagery: DesignImagery.nullable(),
    }),
  ),
  checklist: z.array(z.string()),
  notes: z.array(z.string()),
  next: z.array(z.string()),
});
