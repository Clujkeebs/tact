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

/** A mark to review and package: one the caller drew, or a starter from the first call. */
const markSvg = (describe: string) =>
  z
    .string()
    .trim()
    .min(20)
    .max(20_000)
    .refine((value) => /<svg[\s>]/i.test(value), "mark_svg must be one complete <svg> element")
    .optional()
    .describe(describe);

/**
 * `style` and `count` are no longer inputs: the first call always returns the
 * same three starters. A caller that still sends them gets no error, because
 * these are plain (non-strict) objects and unknown keys are dropped.
 */
export const DesignLogoShape = {
  brand: z.string().trim().min(1).max(40).describe("The name to set beside the mark, exactly as it should read"),
  industry: z.string().min(2).max(80).optional().describe("e.g. 'developer tools', 'fintech', 'wellness'"),
  vibe: z.string().min(2).max(160).optional().describe("Brand mood, e.g. 'technical, calm, confident'"),
  base_color: HEX.optional().describe("Brand hex to build the logo colours from"),
  tagline: z.string().trim().max(60).optional().describe("Optional line under the stacked lockup"),
  scheme: z.enum(["light", "dark"]).default("light").describe("The background the logo mostly sits on"),
  mark_svg: markSvg(
    "The mark you drew from `brief`, as one <svg> element (square viewBox, flat colour, paths only). Tact checks it against the gates, returns `review`, and builds `kit`, the logo files, around it. Omit it to get the brief and three starters",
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
  /** The name alone, for a brand whose name is the logo. */
  wordmark: z.string(),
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
  /** Every production check passed: the file is sound. It says nothing about whether the idea is good. */
  passes: z.boolean(),
  /** The share of production checks passed, out of 100. Not a mark for the design. */
  score: z.number(),
  checks: z.array(z.object({ id: z.string(), rule: z.string(), ok: z.boolean(), detail: z.string() })),
  fixes: z.array(z.string()),
  /** What the checks cannot judge: anything about the idea that can be seen in the markup, and the questions to ask about the rest. */
  concept: z.object({ flags: z.array(z.string()), questions: z.array(z.string()) }),
});

/** One file set, built around the caller's own mark. */
const LogoKit = z.object({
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
});

/**
 * A starter: a quick starting point to react to, not a drawing of a direction in the brief. Without
 * `mark_svg` the answer is the brief and three of these. With a mark Tact can
 * read: the review and one kit. With one it cannot read: the review and its
 * fixes, and no files.
 */
export const LogoStarter = z.object({
  id: z.enum(["idea", "letter", "wordmark"]),
  title: z.string(),
  why: z.string(),
  /** The mark alone, 64×64. Send it back as `mark_svg` to get the full kit for it. */
  mark_svg: z.string(),
  /** As it would sit in a header: the mark with the name beside it, or the name alone for `wordmark`. */
  horizontal: z.string(),
  favicon: z.string(),
});

export const DesignLogoOutput = z.object({
  /** Three quick starting points. Empty once a mark is sent. */
  starters: z.array(LogoStarter),
  brief: LogoBrief,
  review: LogoReview.nullable(),
  kit: LogoKit.nullable(),
  install: z.object({ files: z.array(z.object({ path: z.string(), from: z.string() })), head: z.string() }).nullable(),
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
    .default(["og", "instagram_square"])
    .describe("Which sizes to produce, a link preview and a feed square by default. An answer holds about four; the rest come back in `left_out` to ask for next"),
  vibe: z.string().min(2).max(160).optional().describe("Brand mood, used to pick type and colour"),
  industry: z.string().min(2).max(80).optional(),
  base_color: HEX.optional().describe("Brand hex; the palette is derived from it"),
  scheme: z.enum(["light", "dark"]).default("light").describe("The background the type sits on"),
  palette: z
    .object({ background: HEX, text: HEX, accent: HEX, accent_text: HEX.optional() })
    .optional()
    .describe("The brand's own colours, used as given. Text is adjusted only if it would be unreadable. Wins over base_color"),
  fonts: z
    .object({ heading: z.string().trim().min(2).max(40), body: z.string().trim().min(2).max(40).optional() })
    .optional()
    .describe("The brand's own Google Fonts families, e.g. the ones on its site. Wins over `vibe`"),
  image: z
    .object({
      url: z
        .string()
        .trim()
        .max(2000)
        .regex(/^https:\/\/[^\s"'<>]+$/, "image.url must be an https address"),
      focus: z.enum(["center", "top", "bottom", "left", "right"]).default("center").describe("The part of the picture to keep when it is cropped"),
    })
    .optional()
    .describe("A photograph or product shot you have the right to use. It fills its own area; no text is set over it"),
  mark_svg: markSvg(
    "Your own mark as one <svg> element, ideally the one that passed design_logo's review. It goes through the same clean-up and is placed on each creative in one colour. Omit it and the creative carries the product name in type only",
  ),
};

/** An older `logo_symbol` input is not part of the contract any more; like any unknown key it is dropped without an error. */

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
      /** The headline on this size: `copy.headline`, or another complete sentence of the user's when that cannot fit. */
      headline: z.string(),
      checks: z.array(z.object({ rule: z.string(), ok: z.boolean(), detail: z.string() })),
    }),
  ),
  /** Sizes asked for that would have made the answer too long to read. Call again with these in `formats`. */
  left_out: z.array(z.enum(CREATIVE_FORMATS)),
  /** Sizes where no headline of the user's can be read. Asking again changes nothing: get a shorter headline first. */
  needs_headline: z.array(z.enum(CREATIVE_FORMATS)),
  notes: z.array(z.string()),
  next: z.array(z.string()),
});
