import { CanonicalUrl, DiscoveryPlan } from "./discovery";
import { z } from "zod";
import { AUDIT_GOALS, DirectionInput, FontFamilySchema, PaletteRolesSchema, TypeStepSchema } from "./schemas";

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
    .describe("Page type or alias. A landing page is laid out for the subject, whatever it is. saas_landing (any landing or home page), shop_home, pricing, ecommerce_pdp, docs, blog_post, portfolio, dashboard, waitlist, about, features, integrations, changelog, careers, checkout, thank_you"),
  industry: z.string().min(2).max(80).optional().describe("e.g. 'developer tools', 'fintech'"),
  audience: z.string().min(2).max(160).optional().describe("Who the page is written for"),
  vibe: z.string().min(2).max(160).describe("Brand mood, e.g. 'technical, editorial, confident'"),
  goal: z
    .enum([...AUDIT_GOALS, "contact", "visit"])
    .optional()
    .describe("What the page is trying to make happen. contact: a call or a message. visit: people through the door. Omitted: what this kind of business usually needs"),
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
      "Which design direction to use for this brief. 0 is the best match; 1, 2 and 3 each change the art direction, layout, hero, type and palette together. Same input, same result.",
    ),
  direction: DirectionInput,
  layout: z.string().max(60).optional().describe("Pin a layout id from get_layout_patterns or an earlier spec"),
  font_pair: z.string().max(60).optional().describe("Pin a pair id from pick_fonts"),
  palette: z.string().max(60).optional().describe("Pin a palette id from pick_colors"),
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
  parts: z.record(z.string(), z.string()).optional(),
});

const DesignImagery = z.object({
  section: z.string(),
  /** Width to height of the slot it fills. */
  aspect: z.string().optional(),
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
  subject: z.object({
    id: z.string().nullable(),
    label: z.string(),
    /** low: no subject was named, so the kind of business was read from the shape of the words. */
    confidence: z.enum(["high", "medium", "low", "none"]),
    matched: z.array(z.string()),
    /** What it deals with, when that is not what it is: logistics, for an analytics product. */
    topic: z.string().optional(),
    /** What sets it apart from others of its kind: "Thai", "family-run". */
    modifiers: z.array(z.string()).optional(),
  }),
  direction: z.object({
    id: z.string(),
    name: z.string(),
    summary: z.string(),
    signature: z.string(),
    principles: z.array(z.string()),
    rationale: z.array(z.string()),
    avoid: z.array(z.string()),
  }),
  hero: z.object({
    /** What the first screen opens on: photo, schedule, menu, code, product, headline and so on. */
    form: z.string(),
    concept: z.string(),
  }),
  copy: z.object({
    angle: z.string(),
    voice: z.string(),
    primary_action: z.string(),
    from_brief: z.array(z.string()),
    vocabulary: z.array(z.string()),
    facts_needed: z.array(z.string()),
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
      surface: z.enum(["background", "surface", "elevated", "inverse", "accent"]),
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
