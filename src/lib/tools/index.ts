import { z } from "zod";
import { CACHE_TTL_SECONDS } from "../env";
import { auditPage } from "./audit-page";
import { chooseImages } from "./choose-images";
import { getLayoutPatterns } from "./layout-patterns";
import { optimizeCopy } from "./optimize-copy";
import { pickColors } from "./pick-colors";
import { pickFonts } from "./pick-fonts";
import {
  AuditPageInput,
  AuditPageOutput,
  AuditPageShape,
  ChooseImagesInput,
  ChooseImagesOutput,
  ChooseImagesShape,
  GetLayoutPatternsInput,
  GetLayoutPatternsOutput,
  GetLayoutPatternsShape,
  OptimizeCopyInput,
  OptimizeCopyOutput,
  OptimizeCopyShape,
  PickColorsInput,
  PickColorsOutput,
  PickColorsShape,
  PickFontsInput,
  PickFontsOutput,
  PickFontsShape,
} from "./schemas";

/**
 * Tool registry — the single source of truth for the REST API, the MCP server and
 * the docs. Descriptions are written for an LLM choosing a tool, not for a human
 * skimming a landing page.
 */

export const TOOL_NAMES = [
  "pick_fonts",
  "pick_colors",
  "optimize_copy",
  "choose_images",
  "audit_page",
  "get_layout_patterns",
] as const;

export type ToolName = (typeof TOOL_NAMES)[number];

export const TOOL_VERSION = "2026-12-01";

export interface ToolContext {
  appUrl: string;
  now: Date;
  /** Examples and docs must never spend LLM tokens. */
  allowLlm?: boolean;
}

export interface ToolRunResult {
  output: unknown;
  tokensIn: number;
  tokensOut: number;
  model: string | null;
}

export interface ToolDefinition {
  name: ToolName;
  title: string;
  description: string;
  inputSchema: z.ZodTypeAny;
  inputShape: Record<string, z.ZodTypeAny>;
  outputSchema: z.ZodTypeAny;
  cacheTtlSeconds: number;
  /** `deterministic` tools never call a model; `claude` may, with a fallback. */
  engine: "deterministic" | "claude";
  annotations: { readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: boolean; openWorldHint: boolean };
  run: (input: unknown, ctx: ToolContext) => Promise<ToolRunResult>;
}

export function isToolName(value: string): value is ToolName {
  return (TOOL_NAMES as readonly string[]).includes(value);
}

export const TOOLS: Record<ToolName, ToolDefinition> = {
  pick_fonts: {
    name: "pick_fonts",
    title: "Pick Google Fonts pairings",
    description:
      "Return ranked Google Fonts pairings (heading + body) with a full type scale (sizes, line heights, letter spacing, weights), a single Google Fonts URL, CSS variables, a Tailwind config and the reasoning. Use when starting a page, rebranding, or when the type feels generic. Deterministic and cached.",
    inputSchema: PickFontsInput,
    inputShape: PickFontsShape,
    outputSchema: PickFontsOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.pick_fonts,
    engine: "deterministic",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({
      output: pickFonts(PickFontsInput.parse(input)),
      tokensIn: 0,
      tokensOut: 0,
      model: null,
    }),
  },
  pick_colors: {
    name: "pick_colors",
    title: "Generate accessible colour palettes",
    description:
      "Generate an accessible colour palette with semantic roles (background, surface, elevated, border, text, textMuted, accent, accentText, secondary, success, warning, danger), WCAG 2.2 contrast ratios for every pair, CSS variables and a Tailwind config. Every returned text pair passes AA; failing colours are nudged and reported. Pass `base_color` to derive a palette from a brand hex.",
    inputSchema: PickColorsInput,
    inputShape: PickColorsShape,
    outputSchema: PickColorsOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.pick_colors,
    engine: "deterministic",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({
      output: pickColors(PickColorsInput.parse(input)),
      tokensIn: 0,
      tokensOut: 0,
      model: null,
    }),
  },
  optimize_copy: {
    name: "optimize_copy",
    title: "Rewrite headlines, CTAs and value props",
    description:
      "Rewrite a headline, CTA, value prop or subheadline using named conversion frameworks (PAS, AIDA, specificity, social proof, FAB, risk reversal, curiosity, loss aversion, JTBD, before-after-bridge, 4U, benefit-led). Returns variants with the framework, rationale, best-fit industries and word count. Never invents proof: pass real numbers or testimonials in `proof` / `number`. Uses Claude when configured, curated formulas otherwise.",
    inputSchema: OptimizeCopyInput,
    inputShape: OptimizeCopyShape,
    outputSchema: OptimizeCopyOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.optimize_copy,
    engine: "claude",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input, ctx) => {
      const parsed = OptimizeCopyInput.parse(input);
      // Examples must be stable and free: allowLlm:false skips the model entirely.
      const result = await optimizeCopy(parsed, { allowLlm: ctx.allowLlm !== false });
      return {
        output: result.output,
        tokensIn: result.tokensIn,
        tokensOut: result.tokensOut,
        model: result.model,
      };
    },
  },
  choose_images: {
    name: "choose_images",
    title: "Art-direct imagery and stock searches",
    description:
      "Recommend the image style, composition, subject, lighting and colour treatment that convert for a niche and section (hero, feature, testimonial, product, team, blog). Returns ready-to-use Unsplash and Pexels search URLs, descriptive alt text and an image-generation prompt. Never returns hotlinked images — you choose the asset and its licence.",
    inputSchema: ChooseImagesInput,
    inputShape: ChooseImagesShape,
    outputSchema: ChooseImagesOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.choose_images,
    engine: "deterministic",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({
      output: chooseImages(ChooseImagesInput.parse(input)),
      tokensIn: 0,
      tokensOut: 0,
      model: null,
    }),
  },
  audit_page: {
    name: "audit_page",
    title: "Audit a page for conversion and design",
    description:
      "Score a live URL or raw HTML from 0-100 across hierarchy, CTA, trust, clarity, mobile and speed, then return prioritized fixes with evidence. Runs 34 deterministic checks on the parsed document (headings, CTA placement and wording, trust signals, forms, viewport, fixed widths, image dimensions, script and stylesheet counts, TTFB). Does not render the page, so colour contrast and real layout shift are out of scope. Unlimited on the Builder plan.",
    inputSchema: AuditPageInput,
    inputShape: AuditPageShape,
    outputSchema: AuditPageOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.audit_page,
    engine: "deterministic",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    run: async (input) => {
      const parsed = AuditPageInput.parse(input);
      return { output: await auditPage(parsed), tokensIn: 0, tokensOut: 0, model: null };
    },
  },
  get_layout_patterns: {
    name: "get_layout_patterns",
    title: "Get a proven page layout pattern",
    description:
      "Return the proven section order for a page type (saas_landing, ai_landing, pricing, ecommerce_pdp, waitlist, docs, blog_post, portfolio, dashboard, about, features, integrations, changelog, careers, checkout, thank_you), with the job of each section, components, copy notes, conversion tips, Tailwind example markup and a pre-launch checklist. Use before building or restructuring a page.",
    inputSchema: GetLayoutPatternsInput,
    inputShape: GetLayoutPatternsShape,
    outputSchema: GetLayoutPatternsOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.get_layout_patterns,
    engine: "deterministic",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({
      output: getLayoutPatterns(GetLayoutPatternsInput.parse(input)),
      tokensIn: 0,
      tokensOut: 0,
      model: null,
    }),
  },
};

export const TOOL_LIST: ToolDefinition[] = TOOL_NAMES.map((name) => TOOLS[name]);

export function toolCount(): number {
  return TOOL_LIST.length;
}
