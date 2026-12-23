import { z } from "zod";
import { CACHE_TTL_SECONDS } from "../env";
import type { Plan } from "../types";
import { auditPage } from "./audit-page";
import { auditSeo, AUDIT_SEO_DESCRIPTION, AUDIT_SEO_EXAMPLE, AUDIT_SEO_TITLE, AuditSeoInput, AuditSeoOutput, AuditSeoShape } from "./audit-seo";
import { gradePost, GRADE_POST_DESCRIPTION, GRADE_POST_EXAMPLE, GRADE_POST_TITLE, GradePostInput, GradePostOutput, GradePostShape, planPost, PLAN_POST_DESCRIPTION, PLAN_POST_EXAMPLE, PLAN_POST_TITLE, PlanPostInput, PlanPostOutput, PlanPostShape } from "./blog";
import { planSite, PLAN_SITE_DESCRIPTION, PLAN_SITE_EXAMPLE, PLAN_SITE_TITLE, PlanSiteInput, PlanSiteOutput, PlanSiteShape } from "./plan-site";
import { makeSeoFiles, MAKE_SEO_FILES_DESCRIPTION, MAKE_SEO_FILES_EXAMPLE, MAKE_SEO_FILES_TITLE, MakeSeoFilesInput, MakeSeoFilesOutput, MakeSeoFilesShape } from "./seo-files";
import { makeImagePrompt, MAKE_IMAGE_PROMPT_DESCRIPTION, MAKE_IMAGE_PROMPT_EXAMPLE, MAKE_IMAGE_PROMPT_TITLE, MakeImagePromptInput, MakeImagePromptOutput, MakeImagePromptShape } from "./image-prompt";
import { planGame, PLAN_GAME_DESCRIPTION, PLAN_GAME_EXAMPLE, PLAN_GAME_TITLE, PlanGameInput, PlanGameOutput, PlanGameShape } from "./plan-game";
import { reviewDiff, REVIEW_DIFF_DESCRIPTION, REVIEW_DIFF_EXAMPLE, REVIEW_DIFF_TITLE, ReviewDiffInput, ReviewDiffOutput, ReviewDiffShape } from "./review-diff";
import { matchWritingStyle, MATCH_WRITING_STYLE_DESCRIPTION, MATCH_WRITING_STYLE_EXAMPLE, MATCH_WRITING_STYLE_TITLE, MatchWritingStyleInput, MatchWritingStyleOutput, MatchWritingStyleShape } from "./writing-style";
import { compareProducts, COMPARE_PRODUCTS_DESCRIPTION, COMPARE_PRODUCTS_EXAMPLE, COMPARE_PRODUCTS_TITLE, CompareProductsInput, CompareProductsOutput, CompareProductsShape } from "./compare-products";
import { chooseImages } from "./choose-images";
import { designCli } from "./design-cli";
import { mapCode, MapCodeInput, MapCodeOutput, MapCodeShape } from "./map-code";
import { designLogo } from "./design-logo";
import { designPage } from "./design-page";
import { makeCreatives } from "./make-creatives";
import { getLayoutPatterns } from "./layout-patterns";
import { optimizeCopy } from "./optimize-copy";
import { pickColors } from "./pick-colors";
import { pickFonts } from "./pick-fonts";
import { verifyFix } from "./verify-fix";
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
  VerifyFixInput,
  VerifyFixOutput,
  VerifyFixShape,
} from "./schemas";
import { DesignPageInput, DesignPageOutput, DesignPageShape } from "./schemas-design";
import {
  DesignLogoInput,
  DesignLogoOutput,
  DesignLogoShape,
  MakeCreativesInput,
  MakeCreativesOutput,
  MakeCreativesShape,
} from "./schemas-brand";
import { DesignCliInput, DesignCliOutput, DesignCliShape } from "./schemas-cli";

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
  "verify_fix",
  "get_layout_patterns",
  "design_page",
  "design_logo",
  "make_creatives",
  "design_cli",
  "map_code",
  "plan_site",
  "audit_seo",
  "make_seo_files",
  "plan_post",
  "grade_post",
  "make_image_prompt",
  "plan_game",
  "review_diff",
  "match_writing_style",
  "compare_products",
] as const;

export type ToolName = (typeof TOOL_NAMES)[number];

/** Part of every stored-reply key. Change it whenever a tool answers the same input differently, or people keep the old answer. */
export const TOOL_VERSION = "2026-12-23";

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
  /** Overrides the tool's cache lifetime for this one result, for a result the next call could better. 0 stores nothing. */
  cacheTtlSeconds?: number;
}

export interface ToolPlanGate {
  /** Plans where this tool never consumes monthly quota. */
  unlimitedFor: Plan[];
}

export interface ToolDefinition {
  name: ToolName;
  title: string;
  description: string;
  inputSchema: z.ZodTypeAny;
  inputShape: Record<string, z.ZodTypeAny>;
  outputSchema: z.ZodTypeAny;
  /** Publish the existing data schema inside the direct MCP success envelope. */
  structuredMcp?: boolean;
  cacheTtlSeconds: number;
  /** `deterministic` tools never call a model; `claude` may, with a fallback. */
  engine: "deterministic" | "claude";
  /** Canonical request examples. The first is used by docs, OpenAPI and the CLI. */
  examples: Record<string, unknown>[];
  /** Plan gating enforced by usage accounting, owned by the registry. */
  planGate: ToolPlanGate;
  /**
   * Published cost metadata. Every tool is 1 today; the per-key limiter charges
   * one request and the quota one billable call. A weighted limiter can consume
   * this field without a schema change.
   */
  rateCost: number;
  annotations: { readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: boolean; openWorldHint: boolean };
  run: (input: unknown, ctx: ToolContext) => Promise<ToolRunResult>;
}

export function isToolName(value: string): value is ToolName {
  return (TOOL_NAMES as readonly string[]).includes(value);
}

export const TOOLS: Record<ToolName, ToolDefinition> = {
  make_image_prompt: {
    name: "make_image_prompt",
    title: MAKE_IMAGE_PROMPT_TITLE,
    description: MAKE_IMAGE_PROMPT_DESCRIPTION,
    inputSchema: MakeImagePromptInput,
    inputShape: MakeImagePromptShape,
    outputSchema: MakeImagePromptOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.make_image_prompt,
    engine: "deterministic",
    examples: [MAKE_IMAGE_PROMPT_EXAMPLE],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({ output: makeImagePrompt(MakeImagePromptInput.parse(input)), tokensIn: 0, tokensOut: 0, model: null }),
  },
  plan_game: {
    name: "plan_game",
    title: PLAN_GAME_TITLE,
    description: PLAN_GAME_DESCRIPTION,
    inputSchema: PlanGameInput,
    inputShape: PlanGameShape,
    outputSchema: PlanGameOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.plan_game,
    engine: "deterministic",
    examples: [PLAN_GAME_EXAMPLE],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({ output: planGame(PlanGameInput.parse(input)), tokensIn: 0, tokensOut: 0, model: null }),
  },
  review_diff: {
    name: "review_diff",
    title: REVIEW_DIFF_TITLE,
    description: REVIEW_DIFF_DESCRIPTION,
    inputSchema: ReviewDiffInput,
    inputShape: ReviewDiffShape,
    outputSchema: ReviewDiffOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.review_diff,
    engine: "deterministic",
    examples: [REVIEW_DIFF_EXAMPLE],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({ output: reviewDiff(ReviewDiffInput.parse(input)), tokensIn: 0, tokensOut: 0, model: null }),
  },
  match_writing_style: {
    name: "match_writing_style",
    title: MATCH_WRITING_STYLE_TITLE,
    description: MATCH_WRITING_STYLE_DESCRIPTION,
    inputSchema: MatchWritingStyleInput,
    inputShape: MatchWritingStyleShape,
    outputSchema: MatchWritingStyleOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.match_writing_style,
    engine: "deterministic",
    examples: [MATCH_WRITING_STYLE_EXAMPLE],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({ output: matchWritingStyle(MatchWritingStyleInput.parse(input)), tokensIn: 0, tokensOut: 0, model: null }),
  },
  compare_products: {
    name: "compare_products",
    title: COMPARE_PRODUCTS_TITLE,
    description: COMPARE_PRODUCTS_DESCRIPTION,
    inputSchema: CompareProductsInput,
    inputShape: CompareProductsShape,
    outputSchema: CompareProductsOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.compare_products,
    engine: "deterministic",
    examples: [COMPARE_PRODUCTS_EXAMPLE],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({ output: compareProducts(CompareProductsInput.parse(input)), tokensIn: 0, tokensOut: 0, model: null }),
  },
  plan_site: {
    name: "plan_site",
    title: PLAN_SITE_TITLE,
    description: PLAN_SITE_DESCRIPTION,
    inputSchema: PlanSiteInput,
    inputShape: PlanSiteShape,
    outputSchema: PlanSiteOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.plan_site,
    engine: "deterministic",
    examples: [PLAN_SITE_EXAMPLE],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({ output: planSite(PlanSiteInput.parse(input)), tokensIn: 0, tokensOut: 0, model: null }),
  },
  audit_seo: {
    name: "audit_seo",
    title: AUDIT_SEO_TITLE,
    description: AUDIT_SEO_DESCRIPTION,
    inputSchema: AuditSeoInput,
    inputShape: AuditSeoShape,
    outputSchema: AuditSeoOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.audit_seo,
    engine: "deterministic",
    examples: [AUDIT_SEO_EXAMPLE],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    run: async (input) => ({ output: await auditSeo(AuditSeoInput.parse(input)), tokensIn: 0, tokensOut: 0, model: null }),
  },
  make_seo_files: {
    name: "make_seo_files",
    title: MAKE_SEO_FILES_TITLE,
    description: MAKE_SEO_FILES_DESCRIPTION,
    inputSchema: MakeSeoFilesInput,
    inputShape: MakeSeoFilesShape,
    outputSchema: MakeSeoFilesOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.make_seo_files,
    engine: "deterministic",
    examples: [MAKE_SEO_FILES_EXAMPLE],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({ output: makeSeoFiles(MakeSeoFilesInput.parse(input)), tokensIn: 0, tokensOut: 0, model: null }),
  },
  plan_post: {
    name: "plan_post",
    title: PLAN_POST_TITLE,
    description: PLAN_POST_DESCRIPTION,
    inputSchema: PlanPostInput,
    inputShape: PlanPostShape,
    outputSchema: PlanPostOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.plan_post,
    engine: "deterministic",
    examples: [PLAN_POST_EXAMPLE],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({ output: planPost(PlanPostInput.parse(input)), tokensIn: 0, tokensOut: 0, model: null }),
  },
  grade_post: {
    name: "grade_post",
    title: GRADE_POST_TITLE,
    description: GRADE_POST_DESCRIPTION,
    inputSchema: GradePostInput,
    inputShape: GradePostShape,
    outputSchema: GradePostOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.grade_post,
    engine: "deterministic",
    examples: [GRADE_POST_EXAMPLE],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({ output: gradePost(GradePostInput.parse(input)), tokensIn: 0, tokensOut: 0, model: null }),
  },
  pick_fonts: {
    name: "pick_fonts",
    title: "Pick Google Fonts pairings",
    description:
      "Return ranked Google Fonts pairings (heading + body) with a full type scale (sizes, line heights, letter spacing, weights), a single Google Fonts URL, CSS variables, a Tailwind config and the reasoning. Use when starting a page, rebranding, or when the type feels generic. Deterministic and cached.",
    inputSchema: PickFontsInput,
    inputShape: PickFontsShape,
    outputSchema: PickFontsOutput,
    structuredMcp: true,
    cacheTtlSeconds: CACHE_TTL_SECONDS.pick_fonts,
    engine: "deterministic",
    examples: [
      {
        vibe: "technical, editorial, confident",
        industry: "developer tools",
        use_case: "landing",
        count: 1,
      },
    ],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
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
    examples: [
      {
        brand: "Tact",
        mood: "technical, bold, editorial",
        industry: "developer tools",
        scheme: "dark",
        count: 1,
      },
    ],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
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
      "Rewrite a headline, CTA, value prop or subheadline using plain and named patterns (plain, direct, benefit-led, FAB, PAS, before-after-bridge, loss aversion, JTBD, specificity, curiosity, risk reversal, social proof, AIDA, 4U). A pattern that needs a fact you did not pass is left out. Returns variants with the framework, rationale, best-fit industries and word count. Never invents proof: pass real numbers or testimonials in `proof` / `number`. Uses a language model when the deployment has one configured, curated formulas otherwise.",
    inputSchema: OptimizeCopyInput,
    inputShape: OptimizeCopyShape,
    outputSchema: OptimizeCopyOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.optimize_copy,
    engine: "claude",
    examples: [
      {
        kind: "headline",
        product: "Tact, the manager for your coding agent",
        audience: "developers shipping with Claude Code, Codex or any MCP client",
        benefit: "an agent that follows your rules on every task",
        problem: "agents that forget the rules halfway through a job",
        // A placeholder on purpose: the registry never ships a customer count of its own.
        proof: "the team at <your customer>",
        count: 3,
      },
    ],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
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
        cacheTtlSeconds: result.cacheTtlSeconds,
      };
    },
  },
  choose_images: {
    name: "choose_images",
    title: "Art-direct imagery and stock searches",
    description:
      "Recommend the image style, composition, subject, lighting and colour treatment that suit a niche and section (hero, feature, testimonial, product, team, blog). Returns ready-to-use Unsplash and Pexels search URLs, descriptive alt text and an image-generation prompt. Never returns hotlinked images: you choose the asset and its licence.",
    inputSchema: ChooseImagesInput,
    inputShape: ChooseImagesShape,
    outputSchema: ChooseImagesOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.choose_images,
    engine: "deterministic",
    examples: [
      {
        niche: "developer tools",
        section: "hero",
        orientation: "landscape",
        count: 3,
      },
    ],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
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
      "Score a live URL or raw HTML from 0-100 across hierarchy, CTA, trust, clarity, mobile and speed, then return prioritized fixes with evidence. The discovery report checks canonical URLs, indexing restrictions, visible answers, reference links and JSON-LD separately. Runs 53 deterministic checks on the parsed document (headings, CTA placement and wording, forms, viewport, fixed widths, image dimensions, script counts, TTFB, and common generated-page looks). Text contrast is measured on plain colours; in URL mode the page's stylesheets are read too. Missing customer proof is listed as skipped, not scored. Does not render the page: text over pictures and layout shift are out of scope. An A means no known faults, not good design.",
    inputSchema: AuditPageInput,
    inputShape: AuditPageShape,
    outputSchema: AuditPageOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.audit_page,
    engine: "deterministic",
    examples: [
      {
        html: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Acme — ship faster</title>
  <meta name="description" content="Acme helps teams ship landing pages in minutes with a component library and built-in analytics." />
</head>
<body>
  <header><nav><a href="/">Acme</a><a href="/pricing">Pricing</a></nav></header>
  <main>
    <h1>Ship the page this afternoon</h1>
    <p>Acme gives you production-ready sections, analytics and experiments without a redesign project.</p>
    <button>Get started</button>
    <h2>Why teams switch</h2>
    <p>Used by 1,200 teams to launch faster. SOC 2 compliant.</p>
    <h2>Pricing</h2>
    <p>Starts at $19 a month. No card required for the trial.</p>
    <img src="/shot.png" alt="Acme dashboard showing conversion rate" width="1200" height="800" loading="lazy" />
  </main>
  <footer><a href="/contact">Contact</a><a href="/privacy">Privacy</a></footer>
</body>
</html>`,
        goal: "signup",
      },
    ],
    planGate: { unlimitedFor: ["builder"] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    run: async (input) => {
      const parsed = AuditPageInput.parse(input);
      return { output: await auditPage(parsed), tokensIn: 0, tokensOut: 0, model: null };
    },
  },
  verify_fix: {
    name: "verify_fix",
    title: "Compare a page before and after a fix",
    description:
      "Audit a before and after copy of the same page with the same 34 deterministic checks, then return the overall and per-category score delta, the findings that were resolved, the ones that persist and any new problems. Use after applying audit_page fixes: pass the previous deployment URL (or a saved HTML snapshot) and the current URL. Findings match by stable rule id, so a resolved check is the same check, not a re-worded title. The verdict comes from those comparable findings: improved when findings were resolved and none appeared, mixed when both, regressed when new findings appeared with none resolved, unchanged when no comparable finding changed. The before document is caller-supplied: `resolved` means the check no longer fires on the after page, not that one change caused it. The URL-only `slow-ttfb` rule is excluded from the diff because response time varies between fetches; the score still includes it. The audit parses markup; colour contrast and real layout shift stay out of scope.",
    inputSchema: VerifyFixInput,
    inputShape: VerifyFixShape,
    outputSchema: VerifyFixOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.verify_fix,
    engine: "deterministic",
    examples: [
      {
        before_html: `<!doctype html><html><head><title>Acme</title></head><body><h1>Welcome</h1><h1>Our product</h1><p>Click here to learn more about the product and why it matters to your team.</p><img src="/hero.png"></body></html>`,
        after_html: `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Acme — ship pages that convert</title><meta name="description" content="Acme helps teams launch a landing page in an afternoon, with proof and a clear next step."></head><body><h1>Ship pages that convert</h1><a href="/signup">Start free</a><p>Used by 1,200 teams. No card required for the trial.</p><footer><a href="/contact">Contact</a><a href="/privacy">Privacy</a></footer></body></html>`,
        goal: "signup",
      },
    ],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    run: async (input) => {
      const parsed = VerifyFixInput.parse(input);
      return { output: await verifyFix(parsed), tokensIn: 0, tokensOut: 0, model: null };
    },
  },
  get_layout_patterns: {
    name: "get_layout_patterns",
    title: "Get a page layout pattern",
    description:
      "Return the section order for a page type (saas_landing, ai_landing, shop_home, pricing, ecommerce_pdp, waitlist, docs, blog_post, portfolio, dashboard, about, features, integrations, changelog, careers, checkout, thank_you), chosen for the subject when you pass `brief` or `industry`, with the hero form, the job of each section, components, copy notes, conversion tips, Tailwind example markup and a pre-launch checklist. Use before building or restructuring a page.",
    inputSchema: GetLayoutPatternsInput,
    inputShape: GetLayoutPatternsShape,
    outputSchema: GetLayoutPatternsOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.get_layout_patterns,
    engine: "deterministic",
    examples: [
      {
        page_type: "saas_landing",
        style: "technical, minimal",
        include_markup: false,
      },
    ],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({
      output: getLayoutPatterns(GetLayoutPatternsInput.parse(input)),
      tokensIn: 0,
      tokensOut: 0,
      model: null,
    }),
  },
  design_page: {
    name: "design_page",
    title: "Design a complete page from one brief",
    description:
      "Compose a complete page design from one brief. It reads the subject, so a yoga studio and a crypto wallet get different pages, and returns an art direction with one signature move, a hero concept, a copy angle from the brief's own words, what to avoid, the section order, a Google Fonts pairing with a type scale, a WCAG-checked palette, CSS variables and ds- classes, a Tailwind theme, per-section layout recipes with Tailwind classes and named parts, hero art direction and image direction, plus a discovery plan for search, direct answers and evidence. `variation` 0, 1, 2 or 3 returns a different direction for the same brief, or pin `direction`, `layout`, `font_pair` or `palette`. `goal` is optional and includes contact (call or write) and visit (come in person) for local businesses. If the subject is not recognised the notes say so: pass `industry` or `vibe`. Deterministic: the same brief returns the same spec. It returns a specification, not rendered HTML; use audit_page on the built page and verify_fix to prove a fix.",
    inputSchema: DesignPageInput,
    inputShape: DesignPageShape,
    outputSchema: DesignPageOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.design_page,
    engine: "deterministic",
    examples: [
      {
        brief: "Tact, an MCP server that manages your coding agent",
        page_type: "saas_landing",
        industry: "developer tools",
        audience: "developers shipping with Claude Code, Codex or any MCP client",
        vibe: "technical, editorial, confident",
        goal: "signup",
        scheme: "dark",
        max_sections: 6,
      },
    ],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({
      output: designPage(DesignPageInput.parse(input)),
      tokensIn: 0,
      tokensOut: 0,
      model: null,
    }),
  },
  design_logo: {
    name: "design_logo",
    title: "Coach a logo: brief, review, files from your mark",
    description:
      "Logos for a brand. Call it with the brand to get `starters`: three quick starting points (a drawing of the trade, the initial, the name alone), each passing every gate and each with a `horizontal` lockup to show the user. Send `industry`: without a field it knows, Tact says so and draws nothing about the business. It also returns `brief` for drawing your own: what is particular about the name, three directions, the clichés to avoid, construction rules (64 grid, stroke, radius, colours) and the gates. Send the chosen starter's `mark_svg`, or your own drawing, back in `mark_svg`: Tact returns `review` (each gate, pass or fail, with the fix) and `kit`, one file set built around your mark: horizontal and stacked lockups with the name typeset and outlined in the real typeface, a 512px app icon, a favicon and a one-colour version, plus `install` paths. Apply `review.fixes` and send it again until `review.passes` is true, then use the files. If no mark can be read from the SVG, `kit` stays null and only the fixes come back. Colours and typeface come from the same engines as pick_colors and pick_fonts. Deterministic and cached.",
    inputSchema: DesignLogoInput,
    inputShape: DesignLogoShape,
    outputSchema: DesignLogoOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.design_logo,
    engine: "deterministic",
    // Brief only: the registry never ships a mark of its own, so the example has no `mark_svg`.
    examples: [{ brand: "Tact", industry: "developer tools", vibe: "technical, editorial, confident", scheme: "dark" }],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({ output: designLogo(DesignLogoInput.parse(input)), tokensIn: 0, tokensOut: 0, model: null }),
  },
  make_creatives: {
    name: "make_creatives",
    title: "Make social and ad creatives around your copy and mark",
    description:
      "Produce on-brand social and ad images as SVG at each placement's exact size: Open Graph, X, LinkedIn, Instagram square and story, Reddit, and Google Display (300×250, 728×90, 160×600). Headlines are wrapped and sized to fit inside each platform's safe zone, and every creative reports contrast, headline length and brand checks. The headline is set whole as sent and never cut; a size where it cannot be read is listed in `needs_headline` instead of drawn. Copy variants are built only from the supplied headline, benefit and audience; proof is printed only if supplied. Tact draws no brand mark: pass your own in `mark_svg` (it goes through the same review as design_logo and is placed in one colour), or leave it out and the creative carries the product name in type only. Use for launch posts, ads and link previews. Deterministic and cached.",
    inputSchema: MakeCreativesInput,
    inputShape: MakeCreativesShape,
    outputSchema: MakeCreativesOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.make_creatives,
    engine: "deterministic",
    examples: [
      {
        product: "Tact",
        headline: "The manager for your coding agent",
        benefit: "your rules, skills and tools on every task",
        audience: "developers shipping with Claude Code",
        cta: "Start free",
        url: "www.tactmcp.com",
        formats: ["og", "instagram_square", "display_mrec"],
        vibe: "technical, editorial, confident",
        scheme: "dark",
      },
    ],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({ output: makeCreatives(MakeCreativesInput.parse(input)), tokensIn: 0, tokensOut: 0, model: null }),
  },
  design_cli: {
    name: "design_cli",
    title: "Design a command-line tool or terminal app",
    description:
      "The terminal counterpart of design_page: a spec for a CLI (subcommands that print and exit), a TUI (full-screen app) or a prompt wizard. Returns `grammar` (the command shape, one usage line per command you list, global flags, exit codes), `color` (ANSI roles with NO_COLOR, pipe and --no-color rules), `glyphs` with ASCII fallbacks, a spinner, `voice` and `layout` rules, `previews` (rendered help, success, error, progress and table screens to match, plus prompt or full-screen ones), `libraries` for your language with source links, and `gates`, the checks to run on the built tool. Send what your CLI printed in `output_sample` to get `review`: each gate pass or fail with the fix (width, usage and examples in help, errors that say how to fix, stack traces, tabs, trailing spaces, capitals). `extras` (all by default) adds `starter`, one runnable file with no dependencies for node or python where help, --version, --json, NO_COLOR, exit codes and did-you-mean already work and each command is a stub to fill in; `completions` for bash, zsh and fish; and `readme`, a Usage section. Pass extras: [] for the spec alone. Use for any CLI, terminal UI or install wizard instead of design_page. Deterministic and cached.",
    inputSchema: DesignCliInput,
    inputShape: DesignCliShape,
    outputSchema: DesignCliOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.design_cli,
    engine: "deterministic",
    examples: [
      {
        name: "shipit",
        purpose: "Deploy apps to your own servers",
        kind: "cli",
        commands: ["init a project", "deploy the app", "list deploys", "show logs", "roll back a deploy"],
        language: "node",
      },
    ],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({ output: designCli(DesignCliInput.parse(input)), tokensIn: 0, tokensOut: 0, model: null }),
  },
  map_code: {
    name: "map_code",
    title: "Map a codebase so the agent stops rereading it",
    description:
      "A map of the user's codebase that you read instead of opening files one by one, like Graphify, built on the user's own machine: Tact never sees the code. Returns `code`, one script with no dependencies (Node 18+) to save at .tact/codemap.mjs. Running it writes .tact/CODEMAP.md (the files everything depends on, folders, outside packages, and what each file defines) and .tact/codemap.json (every file's imports and names), and prints how many tokens the map costs against reading every file. Then ask it instead of searching: `find <word>` (files and names), `uses <file or name>` (who imports it, every line that mentions it), `deps <file>`, `impact <file>` (everything that depends on it and the tests to run). Rebuilds only reread changed files. Reads JS/TS (with tsconfig path aliases), Python, Go, Rust, SQL and Markdown, and names in most other languages. Pass `question` to get the commands that answer it. Call it once per project, then follow `rules`.",
    inputSchema: MapCodeInput,
    inputShape: MapCodeShape,
    outputSchema: MapCodeOutput,
    cacheTtlSeconds: CACHE_TTL_SECONDS.map_code,
    engine: "deterministic",
    examples: [{ question: "where is login handled" }],
    planGate: { unlimitedFor: [] },
    rateCost: 1,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (input) => ({ output: mapCode(MapCodeInput.parse(input)), tokensIn: 0, tokensOut: 0, model: null }),
  },
};

export const TOOL_LIST: ToolDefinition[] = TOOL_NAMES.map((name) => TOOLS[name]);
