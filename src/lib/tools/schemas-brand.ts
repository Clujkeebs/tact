import { z } from "zod";

/**
 * Contracts for the brand-asset tools: design_logo and make_creatives. Like the
 * other schemas, these validate REST bodies, define the MCP tools and generate
 * the docs; anything not here is not part of the API.
 */

const HEX = z.string().regex(/^#?[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/);

/* -------------------------------------------------------------------------- */
/* design_logo                                                                 */
/* -------------------------------------------------------------------------- */

export const LOGO_STYLES = ["auto", "symbol", "monogram", "wordmark"] as const;
export const LOGO_SYMBOLS = [
  "stack",
  "orbit",
  "spark",
  "wave",
  "chevron",
  "bracket",
  "leaf",
  "hex",
  "bars",
  "loop",
  "arc",
  "peak",
  "bloom",
  "grid",
  "monogram",
  "wordmark",
] as const;

export const DesignLogoShape = {
  brand: z.string().trim().min(1).max(40).describe("The name to set in the logo, exactly as it should read"),
  industry: z.string().min(2).max(80).optional().describe("e.g. 'developer tools', 'fintech', 'wellness'"),
  vibe: z.string().min(2).max(160).optional().describe("Brand mood, e.g. 'technical, calm, confident'"),
  base_color: HEX.optional().describe("Brand hex to build the logo colours from"),
  style: z.enum(LOGO_STYLES).default("auto").describe("Which kind of logo leads the set (symbol, monogram or wordmark); auto mixes them"),
  tagline: z.string().trim().max(60).optional().describe("Optional line under the stacked lockup"),
  scheme: z.enum(["light", "dark"]).default("light").describe("The background the logo mostly sits on"),
  count: z.number().int().min(1).max(4).default(3).describe("How many concepts to return"),
  mark_svg: z
    .string()
    .trim()
    .min(20)
    .max(20_000)
    .refine((value) => /<svg[\s>]/i.test(value), "mark_svg must be one complete <svg> element")
    .optional()
    .describe(
      "A mark you drew from `brief`, as one <svg> element (square viewBox, flat colour, paths only). Tact checks it against the gates, returns `review`, and builds every logo file around it",
    ),
};
export const DesignLogoInput = z.object(DesignLogoShape);

const LogoSvgSet = z.object({
  mark: z.string(),
  horizontal: z.string(),
  stacked: z.string(),
  app_icon: z.string(),
  favicon: z.string(),
  mono: z.string(),
});

const LogoBrief = z.object({
  summary: z.string(),
  name_notes: z.array(z.string()),
  directions: z.array(z.object({ id: z.string(), title: z.string(), idea: z.string(), how_to_draw: z.array(z.string()) })),
  avoid: z.array(z.string()),
  construction: z.object({
    view_box: z.string(),
    grid_px: z.number(),
    stroke_px: z.number(),
    corner_radius_px: z.number(),
    line_cap: z.enum(["butt", "round"]),
    safe_area: z.string(),
    max_shapes: z.number(),
    max_colors: z.number(),
    colors: z.object({ mark: z.string(), ink: z.string(), paper: z.string() }),
  }),
  gates: z.array(z.object({ id: z.string(), rule: z.string() })),
  submit: z.string(),
});

const LogoReview = z.object({
  passes: z.boolean(),
  score: z.number(),
  checks: z.array(z.object({ id: z.string(), rule: z.string(), ok: z.boolean(), detail: z.string() })),
  fixes: z.array(z.string()),
});

export const DesignLogoOutput = z.object({
  brief: LogoBrief,
  review: LogoReview.nullable(),
  query: z.object({
    brand: z.string(),
    industry: z.string().nullable(),
    vibe: z.string(),
    style: z.enum(LOGO_STYLES),
    scheme: z.enum(["light", "dark"]),
  }),
  concepts: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        kind: z.enum(["custom", "symbol", "monogram", "wordmark"]),
        symbol: z.enum([...LOGO_SYMBOLS, "custom"]),
        rationale: z.string(),
        colors: z.object({ primary: z.string(), secondary: z.string(), ink: z.string(), paper: z.string() }),
        font: z.object({ family: z.string(), weight: z.number(), letter_spacing_em: z.number(), google_fonts_url: z.string() }),
        contrast: z.object({ mark_on_paper: z.number(), ink_on_paper: z.number(), passes: z.boolean() }),
        svg: LogoSvgSet,
        usage: z.object({
          min_size_px: z.object({ mark: z.number(), horizontal: z.number() }),
          clear_space: z.string(),
          do: z.array(z.string()),
          dont: z.array(z.string()),
        }),
      }),
    )
    .min(1),
  recommendation: z.object({ concept_id: z.string(), why: z.string() }),
  install: z.object({ files: z.array(z.object({ path: z.string(), from: z.string() })), head: z.string() }),
  next: z.array(z.string()),
});

/* -------------------------------------------------------------------------- */
/* make_creatives                                                              */
/* -------------------------------------------------------------------------- */

export const CREATIVE_FORMATS = [
  "og",
  "x_post",
  "linkedin_post",
  "instagram_square",
  "instagram_story",
  "reddit_feed",
  "display_mrec",
  "display_leaderboard",
  "display_skyscraper",
] as const;
export type CreativeFormat = (typeof CREATIVE_FORMATS)[number];

export const MakeCreativesShape = {
  product: z.string().trim().min(2).max(60).describe("Product or brand name shown on the creative"),
  headline: z.string().trim().min(3).max(90).optional().describe("Your headline; omit to get one written from `benefit`"),
  benefit: z
    .string()
    .trim()
    .min(3)
    .max(140)
    .optional()
    .describe("The outcome a customer gets, in plain words; used when no headline is given"),
  audience: z.string().trim().max(80).optional().describe("Who the ad is for"),
  cta: z.string().trim().min(2).max(24).default("Get started").describe("Button label, the outcome not the mechanism"),
  proof: z.string().trim().max(80).optional().describe("A real proof point the user supplied; never invented"),
  url: z.string().trim().max(60).optional().describe("Display domain, e.g. 'tact.dev'"),
  formats: z
    .array(z.enum(CREATIVE_FORMATS))
    .min(1)
    .max(9)
    .default(["og", "x_post", "instagram_square", "instagram_story", "display_mrec"])
    .describe("Which sizes to produce"),
  vibe: z.string().min(2).max(160).optional().describe("Brand mood, used to pick type and colour"),
  industry: z.string().min(2).max(80).optional(),
  base_color: HEX.optional().describe("Brand hex; the palette is derived from it"),
  scheme: z.enum(["light", "dark"]).default("dark"),
  logo_symbol: z.enum(LOGO_SYMBOLS).optional().describe("A design_logo symbol to place on each creative"),
};

export const MakeCreativesInput = z
  .object(MakeCreativesShape)
  .refine((value) => Boolean(value.headline || value.benefit), {
    message: "Provide `headline`, or `benefit` so one can be written.",
    path: ["headline"],
  });

export const MakeCreativesOutput = z.object({
  query: z.object({ product: z.string(), formats: z.array(z.enum(CREATIVE_FORMATS)), scheme: z.enum(["light", "dark"]) }),
  brand: z.object({
    palette: z.object({ background: z.string(), surface: z.string(), text: z.string(), muted: z.string(), accent: z.string(), accent_text: z.string() }),
    font: z.object({ heading: z.string(), body: z.string(), google_fonts_url: z.string() }),
  }),
  copy: z.object({
    headline: z.string(),
    headline_variants: z.array(z.string()),
    subhead: z.string().nullable(),
    cta: z.string(),
    alt_text: z.string(),
  }),
  creatives: z.array(
    z.object({
      format: z.enum(CREATIVE_FORMATS),
      platform: z.string(),
      width: z.number(),
      height: z.number(),
      layout: z.string(),
      file_name: z.string(),
      svg: z.string(),
      safe_zone: z.string(),
      checks: z.array(z.object({ rule: z.string(), ok: z.boolean(), detail: z.string() })),
    }),
  ),
  notes: z.array(z.string()),
  next: z.array(z.string()),
});
