import { DiscoveryAudit } from "./discovery";
import { z } from "zod";
import { DESIGN_DIRECTION_IDS } from "../../data/design-directions";

/**
 * A page address as people type it: "tactmcp.com" or "www.site.io/pricing" mean https. Returns the
 * full http(s) URL, or null when it is not one. Other schemes (ftp:, javascript:) are refused.
 */
export function toPageUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^[^/]+:\d+(?:\/|$)/.test(trimmed) ? trimmed : `https://${trimmed.replace(/^\/\//, "")}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    // A bare word ("hello") is not a site: the host needs a dot, or is localhost or an IP.
    if (!url.hostname.includes(".") && url.hostname !== "localhost" && !url.hostname.startsWith("[")) return null;
    // An address typed with its scheme is fetched exactly as given; only a bare host gets one added.
    return withScheme === trimmed ? trimmed : url.toString();
  } catch {
    return null;
  }
}

/** A page URL field: the scheme may be left out. Read it through toPageUrl before fetching. */
const pageUrl = (description: string) =>
  z
    .string()
    .trim()
    .max(2048)
    .refine((value) => toPageUrl(value) !== null, { message: "Invalid URL: give a public address such as example.com or https://example.com" })
    .optional()
    .describe(description);

/**
 * Tool contracts.
 *
 * These schemas are the single source of truth: they validate REST bodies, drive
 * the MCP tool definitions, generate the docs page, and are asserted in tests.
 * If a field is not here, it is not part of the public API.
 */

/* -------------------------------------------------------------------------- */
/* pick_fonts                                                                  */
/* -------------------------------------------------------------------------- */

export const FONT_USE_CASES = [
  "landing",
  "dashboard",
  "ecommerce",
  "blog",
  "docs",
  "pricing",
  "portfolio",
  "mobile",
] as const;

export const DirectionInput = z
  .enum(DESIGN_DIRECTION_IDS)
  .optional()
  .describe("Pin an art direction instead of letting the subject and vibe choose");
const BriefInput = z.string().min(2).max(300).optional().describe("What the page is about, in plain words. Sharpens the match");

export const PickFontsShape = {
  vibe: z
    .string()
    .min(2)
    .max(160)
    .describe("Brand mood in a few words, e.g. 'editorial, confident, warm'"),
  industry: z.string().min(2).max(80).optional().describe("e.g. 'developer tools', 'fintech'"),
  use_case: z
    .enum(FONT_USE_CASES)
    .optional()
    .describe("Where the type will live. Changes the type scale."),
  tone: z.enum(["light", "dark", "both"]).optional().describe("Surrounding UI tone"),
  count: z.number().int().min(1).max(3).default(2).describe("How many pairings to return"),
  exclude: z.array(z.string()).max(20).optional().describe("Pair ids or font families to avoid"),
  brief: BriefInput,
  direction: DirectionInput,
};

export const PickFontsInput = z.object(PickFontsShape);

export const FontFamilySchema = z.object({
  family: z.string(),
  category: z.string(),
  weights: z.array(z.number()),
  google_fonts_url: z.string(),
  stack: z.string(),
});

export const TypeStepSchema = z.object({
  name: z.string(),
  size: z.string(),
  line_height: z.string(),
  letter_spacing: z.string(),
  weight: z.number(),
  usage: z.string(),
});

export const PickFontsOutput = z.object({
  query: z.object({
    vibe: z.string(),
    industry: z.string().nullable(),
    use_case: z.string(),
    tone: z.string(),
  }),
  pairs: z
    .array(
      z.object({
        id: z.string(),
        heading: FontFamilySchema,
        body: FontFamilySchema,
        scale: z.array(TypeStepSchema).min(5),
        rationale: z.string(),
        direction: z.string(),
        best_for: z.array(z.string()),
        avoid_when: z.array(z.string()),
        contrast: z.string(),
        css: z.object({ heading: z.string(), body: z.string() }),
        tailwind: z.object({
          fontFamily: z.record(z.string(), z.array(z.string())),
        }),
      }),
    )
    .min(1),
  recommendation: z.object({ pair_id: z.string(), why: z.string() }),
  next: z.array(z.string()),
});

/* -------------------------------------------------------------------------- */
/* pick_colors                                                                 */
/* -------------------------------------------------------------------------- */

export const PaletteRoleKeys = [
  "background",
  "surface",
  "elevated",
  "border",
  "text",
  "textMuted",
  "accent",
  "accentText",
  "secondary",
  "success",
  "warning",
  "danger",
] as const;

export const PickColorsShape = {
  brand: z.string().max(80).optional().describe("Brand or product name, for naming the palette"),
  industry: z.string().min(2).max(80).optional(),
  mood: z.string().min(2).max(160).optional().describe("e.g. 'calm, premium, technical'"),
  base_color: z
    .string()
    .regex(/^#?[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/)
    .optional()
    .describe("Optional seed hex; a palette is derived from it"),
  scheme: z.enum(["light", "dark", "both"]).default("both"),
  count: z.number().int().min(1).max(3).default(2),
  brief: BriefInput,
  direction: DirectionInput,
};

export const PickColorsInput = z.object(PickColorsShape);

export const PaletteRolesSchema = z.object({
  background: z.string(),
  surface: z.string(),
  elevated: z.string(),
  border: z.string(),
  text: z.string(),
  textMuted: z.string(),
  accent: z.string(),
  accentText: z.string(),
  secondary: z.string(),
  success: z.string(),
  warning: z.string(),
  danger: z.string(),
});

export const PickColorsOutput = z.object({
  query: z.object({
    brand: z.string().nullable(),
    industry: z.string().nullable(),
    mood: z.string().nullable(),
    base_color: z.string().nullable(),
    scheme: z.string(),
  }),
  palettes: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        scheme: z.enum(["light", "dark"]),
        origin: z.string(),
        roles: PaletteRolesSchema,
        support: z.object({ hairline: z.string(), accent_ink: z.string() }),
        contrast: z.array(
          z.object({
            pair: z.string(),
            foreground: z.string(),
            background: z.string(),
            ratio: z.number(),
            level: z.enum(["AAA", "AA", "AA-large", "fail"]),
            passes_aa: z.boolean(),
          }),
        ),
        wcag: z.object({
          aa_text: z.boolean(),
          aaa_text: z.boolean(),
          worst_ratio: z.number(),
          adjusted: z.boolean(),
        }),
        css: z.string(),
        tailwind: z.record(z.string(), z.unknown()),
        rationale: z.string(),
      }),
    )
    .min(1),
  recommendation: z.object({ palette_id: z.string(), why: z.string() }),
  next: z.array(z.string()),
});

/* -------------------------------------------------------------------------- */
/* optimize_copy                                                               */
/* -------------------------------------------------------------------------- */

export const COPY_KINDS = ["headline", "cta", "value_prop", "subheadline"] as const;

export const OptimizeCopyShape = {
  kind: z.enum(COPY_KINDS).describe("What you need written"),
  product: z.string().min(2).max(200).describe("What the product is, in plain words"),
  audience: z.string().max(160).optional().describe("Who it is for"),
  benefit: z
    .string()
    .max(200)
    .optional()
    .describe("The outcome as a verb phrase, e.g. 'ship pages that convert'"),
  problem: z.string().max(200).optional().describe("The pain it removes"),
  outcome: z
    .string()
    .max(200)
    .optional()
    .describe("The after-state as a noun phrase, e.g. 'a page that converts'"),
  proof: z.string().max(160).optional().describe("A real proof point, e.g. '1,400 teams'"),
  number: z.number().int().min(1).max(100000).optional().describe("A real number you can defend"),
  current: z.string().max(400).optional().describe("Existing copy to beat"),
  cta_action: z.string().max(80).optional().describe("The verb for CTA variants, e.g. 'audit'"),
  tone: z.string().max(120).optional().describe("e.g. 'direct, technical, no hype'"),
  frameworks: z.array(z.string()).max(8).optional(),
  count: z.number().int().min(1).max(8).default(4),
};

export const OptimizeCopyInput = z.object(OptimizeCopyShape);

export const OptimizeCopyOutput = z.object({
  query: z.object({
    kind: z.string(),
    product: z.string(),
    audience: z.string().nullable(),
    tone: z.string().nullable(),
  }),
  variants: z
    .array(
      z.object({
        text: z.string(),
        framework: z.string(),
        rationale: z.string(),
        best_for: z.array(z.string()),
        length_words: z.number(),
      }),
    )
    .min(1),
  recommendation: z.object({ index: z.number(), why: z.string() }),
  needs: z.array(z.string()),
  notes: z.array(z.string()),
  model: z.string().nullable(),
});

/* -------------------------------------------------------------------------- */
/* choose_images                                                               */
/* -------------------------------------------------------------------------- */

export const IMAGE_SECTIONS = ["hero", "feature", "testimonial", "product", "team", "blog"] as const;

export const ChooseImagesShape = {
  niche: z.string().min(2).max(120).describe("Industry or niche, e.g. 'fintech' or 'specialty coffee'"),
  section: z.enum(IMAGE_SECTIONS).default("hero"),
  style: z.string().max(160).optional().describe("Desired visual style, if you have one"),
  orientation: z.enum(["landscape", "portrait", "square"]).default("landscape"),
  count: z.number().int().min(1).max(6).default(4),
};

export const ChooseImagesInput = z.object(ChooseImagesShape);

export const ChooseImagesOutput = z.object({
  query: z.object({ niche: z.string(), section: z.string(), orientation: z.string() }),
  direction: z.object({
    style: z.string(),
    composition: z.string(),
    subject: z.string(),
    lighting: z.string(),
    color_treatment: z.string(),
    avoid: z.array(z.string()),
  }),
  searches: z
    .array(
      z.object({
        source: z.enum(["unsplash", "pexels"]),
        query: z.string(),
        url: z.string(),
        orientation: z.string(),
      }),
    )
    .min(1),
  alt_text: z.array(z.string()).min(1),
  generation_prompt: z.string(),
  notes: z.array(z.string()),
});

/* -------------------------------------------------------------------------- */
/* audit_page                                                                  */
/* -------------------------------------------------------------------------- */

export const AUDIT_GOALS = ["signup", "purchase", "waitlist", "demo", "read"] as const;
/** What a page is for decides which checks apply: an article is not marked down for having no testimonials. */
export const AUDIT_PAGE_KINDS = ["landing", "article", "docs", "app"] as const;
export const AUDIT_CATEGORIES = ["hierarchy", "cta", "trust", "clarity", "mobile", "speed"] as const;
export const AUDIT_GRADES = ["A", "B", "C", "D", "F"] as const;

export const AuditCategory = z.enum(AUDIT_CATEGORIES);
export const AuditSeverity = z.enum(["critical", "high", "medium", "low"]);

export const AuditScores = z.object({
  overall: z.number().min(0).max(100),
  hierarchy: z.number().min(0).max(100),
  cta: z.number().min(0).max(100),
  trust: z.number().min(0).max(100),
  clarity: z.number().min(0).max(100),
  mobile: z.number().min(0).max(100),
  speed: z.number().min(0).max(100),
});

export const AuditFinding = z.object({
  id: z.string(),
  category: AuditCategory,
  severity: AuditSeverity,
  title: z.string(),
  evidence: z.string(),
  fix: z.string(),
  impact: z.number().min(1).max(5),
  effort: z.number().min(1).max(5),
});

export const AuditPageShape = {
  url: pageUrl("Public page to audit, such as example.com or https://example.com/pricing"),
  html: z.string().min(50).max(1_000_000).optional().describe("Raw HTML to audit instead of a URL"),
  goal: z.enum(AUDIT_GOALS).default("signup").describe("What the page is trying to make happen"),
  kind: z
    .enum(AUDIT_PAGE_KINDS)
    .optional()
    .describe("landing, article, docs or app. Leave out to detect it; landing-only checks (testimonials, risk reducers, CTA above the fold) are skipped for the others"),
};

export const AuditPageInput = z
  .object(AuditPageShape)
  .refine((value) => Boolean(value.url) !== Boolean(value.html), {
    message: "Provide exactly one of `url` or `html`.",
    path: ["url"],
  });

export const AuditPageOutput = z.object({
  discovery: DiscoveryAudit,
  source: z.object({
    type: z.enum(["url", "html"]),
    value: z.string(),
    status: z.number().nullable(),
    bytes: z.number(),
    ttfb_ms: z.number().nullable(),
  }),
  scores: AuditScores,
  grade: z.enum(AUDIT_GRADES),
  findings: z.array(AuditFinding),
  priorities: z.array(
    z.object({ rank: z.number(), finding_id: z.string(), why: z.string() }),
  ),
  quick_wins: z.array(z.string()),
  passed: z.array(z.string()),
  stats: z.record(z.string(), z.number()),
  page: z.object({
    kind: z.enum(AUDIT_PAGE_KINDS),
    detected_from: z.string(),
    skipped: z.array(z.object({ id: z.string(), title: z.string(), why: z.string() })),
  }),
  next: z.array(z.string()),
});

/* -------------------------------------------------------------------------- */
/* verify_fix                                                                  */
/* -------------------------------------------------------------------------- */

const VERIFY_FIX_HTML_MAX_BYTES = 250_000;

/** UTF-8 size, not character count: a 250k-character CJK snapshot is 750KB. */
function withinInlineLimit(value: string | undefined): boolean {
  return value === undefined || new TextEncoder().encode(value).length <= VERIFY_FIX_HTML_MAX_BYTES;
}

export const VerifyFixShape = {
  before_url: pageUrl("Previous deployment URL to audit as the baseline"),
  before_html: z
    .string()
    .min(50)
    .optional()
    .describe("Saved baseline HTML instead of a URL (max 250KB of UTF-8)"),
  after_url: pageUrl("Current deployment URL to audit"),
  after_html: z
    .string()
    .min(50)
    .optional()
    .describe("Current HTML instead of a URL (max 250KB of UTF-8)"),
  goal: z.enum(AUDIT_GOALS).default("signup").describe("What the page is trying to make happen"),
  kind: z
    .enum(AUDIT_PAGE_KINDS)
    .optional()
    .describe("landing, article, docs or app. Leave out to detect it; landing-only checks (testimonials, risk reducers, CTA above the fold) are skipped for the others"),
};

export const VerifyFixInput = z
  .object(VerifyFixShape)
  .refine((value) => Boolean(value.before_url) !== Boolean(value.before_html), {
    message: "Provide exactly one of `before_url` or `before_html`.",
    path: ["before_url"],
  })
  .refine((value) => Boolean(value.after_url) !== Boolean(value.after_html), {
    message: "Provide exactly one of `after_url` or `after_html`.",
    path: ["after_url"],
  })
  .refine((value) => withinInlineLimit(value.before_html), {
    message: "`before_html` must be 250KB of UTF-8 or smaller.",
    path: ["before_html"],
  })
  .refine((value) => withinInlineLimit(value.after_html), {
    message: "`after_html` must be 250KB of UTF-8 or smaller.",
    path: ["after_html"],
  });

const VerifySide = z.object({
  source: z.enum(["url", "html"]),
  value: z.string(),
  status: z.number().nullable(),
  bytes: z.number(),
  ttfb_ms: z.number().nullable(),
  scores: AuditScores,
  grade: z.enum(AUDIT_GRADES),
});

const ScoreDelta = z.object({
  overall: z.number().int(),
  hierarchy: z.number().int(),
  cta: z.number().int(),
  trust: z.number().int(),
  clarity: z.number().int(),
  mobile: z.number().int(),
  speed: z.number().int(),
});

export const VerifyFixOutput = z.object({
  comparison: z.object({
    verdict: z.enum(["improved", "mixed", "unchanged", "regressed"]),
    summary: z.string(),
    resolved_count: z.number().int().min(0),
    persisting_count: z.number().int().min(0),
    introduced_count: z.number().int().min(0),
    excluded_findings: z.array(z.string()),
    /** `delta` is the full audit score change, including any excluded rule. */
    delta_basis: z.literal("full_audit"),
  }),
  before: VerifySide,
  after: VerifySide,
  delta: ScoreDelta,
  resolved: z.array(AuditFinding),
  persisting: z.array(AuditFinding),
  introduced: z.array(AuditFinding),
  notes: z.array(z.string()),
  next: z.array(z.string()),
});

/* -------------------------------------------------------------------------- */
/* get_layout_patterns                                                         */
/* -------------------------------------------------------------------------- */

export const GetLayoutPatternsShape = {
  page_type: z
    .string()
    .min(2)
    .max(80)
    .describe(
      "Page type or alias: saas_landing (any landing or home page), shop_home, ai_landing, pricing, ecommerce_pdp, waitlist, docs, blog_post, portfolio, dashboard, about, features, integrations, changelog, careers, checkout, thank_you",
    ),
  goal: z.enum(["signup", "purchase", "waitlist", "demo", "activation", "read"]).optional(),
  industry: z.string().max(80).optional().describe("Changes the sections and the hero, e.g. 'yoga studio', 'wooden toys'"),
  brief: BriefInput,
  style: z.string().max(120).optional().describe("e.g. 'technical, minimal, dark'"),
  include_markup: z.boolean().default(true),
  max_sections: z.number().int().min(1).max(16).optional(),
};

export const GetLayoutPatternsInput = z.object(GetLayoutPatternsShape);

export const GetLayoutPatternsOutput = z.object({
  query: z.object({ page_type: z.string(), goal: z.string().nullable(), style: z.string().nullable() }),
  resolution: z.object({
    requested: z.string(),
    resolved: z.string(),
    confidence: z.enum(["exact", "alias", "fuzzy", "none"]),
  }),
  pattern: z.object({
    id: z.string(),
    page_type: z.string(),
    name: z.string(),
    summary: z.string(),
    goal: z.string(),
    sections: z.array(
      z.object({
        order: z.number(),
        name: z.string(),
        purpose: z.string(),
        components: z.array(z.string()),
        copy_notes: z.string(),
        conversion_tip: z.string(),
      }),
    ),
    markup: z.string().optional(),
    checklist: z.array(z.string()),
  }),
  hero: z.object({ form: z.string(), concept: z.string() }).optional(),
  alternatives: z.array(z.object({ id: z.string(), page_type: z.string(), name: z.string(), why: z.string() })),
  next: z.array(z.string()),
});
