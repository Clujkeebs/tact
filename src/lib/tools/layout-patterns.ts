import {
  LAYOUT_PATTERNS,
  PAGE_TYPE_LABELS,
  type LayoutPatternSeed,
  type PageType,
} from "../../data/layout-patterns";
import { normalize, tokenize } from "../text";
import type { z } from "zod";
import type { GetLayoutPatternsInput, GetLayoutPatternsOutput } from "./schemas";

type Input = z.infer<typeof GetLayoutPatternsInput>;
type Output = z.infer<typeof GetLayoutPatternsOutput>;

/** Aliases so agents can ask in plain language ("landing page", "PDP"). */
const ALIASES: Record<string, PageType> = {
  landing: "saas_landing",
  "landing page": "saas_landing",
  "saas landing": "saas_landing",
  home: "saas_landing",
  homepage: "saas_landing",
  marketing: "saas_landing",
  "ai landing": "ai_landing",
  ai: "ai_landing",
  "product page": "ecommerce_pdp",
  pdp: "ecommerce_pdp",
  product: "ecommerce_pdp",
  ecommerce: "ecommerce_pdp",
  store: "ecommerce_pdp",
  shop: "ecommerce_pdp",
  pricing_page: "pricing",
  plans: "pricing",
  "wait list": "waitlist",
  "early access": "waitlist",
  documentation: "docs",
  doc: "docs",
  api: "docs",
  blog: "blog_post",
  article: "blog_post",
  post: "blog_post",
  work: "portfolio",
  "case study": "portfolio",
  app: "dashboard",
  "app shell": "dashboard",
  admin: "dashboard",
  agent: "agent_console",
  agents: "agent_console",
  "ai agent": "agent_console",
  "agent console": "agent_console",
  "agent dashboard": "agent_console",
  "agent app": "agent_console",
  assistant: "agent_console",
  "ai assistant": "agent_console",
  "voice assistant": "agent_console",
  "personal assistant": "agent_console",
  copilot: "agent_console",
  console: "agent_console",
  cockpit: "agent_console",
  "command center": "agent_console",
  "command centre": "agent_console",
  "command console": "agent_console",
  team: "about",
  company: "about",
  feature: "features",
  capabilities: "features",
  integration: "integrations",
  releases: "changelog",
  updates: "changelog",
  jobs: "careers",
  job: "careers",
  "job posting": "careers",
  pay: "checkout",
  payment: "checkout",
  thanks: "thank_you",
  "thank you": "thank_you",
  confirmation: "thank_you",
  success: "thank_you",
};

function resolvePageType(raw: string): { type: PageType | null; confidence: "exact" | "alias" | "fuzzy" | "none" } {
  const normalized = normalize(raw).replace(/-/g, "_");
  const direct = LAYOUT_PATTERNS.find((pattern) => pattern.page_type === normalized);
  if (direct) return { type: direct.page_type, confidence: "exact" };

  const spaced = normalize(raw).replace(/_/g, " ");
  const alias = ALIASES[spaced] ?? ALIASES[normalized.replace(/_/g, " ")];
  if (alias) return { type: alias, confidence: "alias" };

  const tokens = tokenize(raw.replace(/_/g, " "));
  let best: { type: PageType; score: number } | null = null;
  for (const pattern of LAYOUT_PATTERNS) {
    const haystack = tokenize(`${pattern.page_type} ${PAGE_TYPE_LABELS[pattern.page_type]} ${pattern.name}`);
    const score = tokens.filter((token) => haystack.includes(token)).length;
    if (score > 0 && (!best || score > best.score)) best = { type: pattern.page_type, score };
  }
  if (best) return { type: best.type, confidence: "fuzzy" };
  return { type: null, confidence: "none" };
}

/**
 * Briefs that describe an agent the owner commands, as opposed to a screen of numbers.
 * Each pattern is one independent signal; a brief needs at least one, and more agent
 * signals than analytics signals, before a dashboard request becomes an agent console.
 */
const AGENT_SIGNALS: RegExp[] = [
  /\b(agent|assistant|copilot|command|voice)\s+(console|cockpit|center|centre|hub|workspace|interface|ui|app|dashboard)\b/,
  /\b(personal|ai|voice|autonomous)\s+(ai\s+)?(assistant|copilot)s?\b/,
  /\b(personal|autonomous)\s+(ai\s+)?agents?\b/,
  /\bcopilot\b/,
  /\bvoice[\s-]first\b/,
  /\b(speaks?|talks?|says)\s+or\s+types?\b/,
  /\bthe\s+agent\s+(works|runs|does|handles|acts|ships|asks|takes|decides)\b/,
];
const ANALYTICS_SIGNALS: RegExp[] = [
  /\banalytics\b/,
  /\bmetrics?\b/,
  /\bkpis?\b/,
  /\brevenue\b/,
  /\breport(s|ing)?\b/,
  /\bcharts?\b/,
  /\busage\b/,
  /\bfunnels?\b/,
];

/**
 * design_page has the brief, get_layout_patterns does not. A request for a "dashboard"
 * (or an unmatched type) whose brief describes an agent console gets the agent console:
 * the dashboard shell's KPI row, chart and table are the wrong archetype for it. An
 * exact non-dashboard type is never overridden. Deterministic: plain pattern counts.
 */
export function routeByBrief(requestedPageType: string, brief: string): PageType | null {
  const resolved = resolvePageType(requestedPageType);
  if (resolved.type !== "dashboard" && resolved.confidence !== "none") return null;
  const text = normalize(brief).replace(/[\u2010-\u2015]/g, "-");
  const agent = AGENT_SIGNALS.filter((pattern) => pattern.test(text)).length;
  const analytics = ANALYTICS_SIGNALS.filter((pattern) => pattern.test(text)).length;
  return agent > 0 && agent > analytics ? "agent_console" : null;
}

function toPatternOut(
  pattern: LayoutPatternSeed,
  includeMarkup: boolean,
  maxSections?: number,
): Output["pattern"] {
  const sections = maxSections ? pattern.sections.slice(0, maxSections) : pattern.sections;
  return {
    id: pattern.id,
    page_type: pattern.page_type,
    name: pattern.name,
    summary: pattern.summary,
    goal: pattern.goal,
    sections,
    ...(includeMarkup ? { markup: pattern.markup } : {}),
    checklist: pattern.checklist,
  };
}

function alternativeWhy(base: LayoutPatternSeed, candidate: LayoutPatternSeed): string {
  if (base.goal === candidate.goal) {
    return `Same ${candidate.goal} goal with a different emphasis: ${candidate.summary}`;
  }
  return `Converts toward ${candidate.goal} instead of ${base.goal}; useful if the page's job is different.`;
}

export function getLayoutPatterns(input: Input): Output {
  const resolved = resolvePageType(input.page_type);
  const styleTokens = input.style ? tokenize(input.style) : [];

  let base: LayoutPatternSeed;
  if (resolved.type) {
    const matches = LAYOUT_PATTERNS.filter((pattern) => pattern.page_type === resolved.type);
    // Same page type can have several patterns; prefer the one whose vibes match the requested style.
    base = matches
      .map((pattern) => ({
        pattern,
        score: styleTokens.filter((token) => pattern.vibes.some((vibe) => normalize(vibe).includes(token))).length,
      }))
      .sort((a, b) => b.score - a.score)[0]!.pattern;
  } else {
    base = LAYOUT_PATTERNS[0];
  }

  const alternatives = LAYOUT_PATTERNS.filter((pattern) => pattern.id !== base.id)
    .map((pattern) => ({
      pattern,
      score:
        (pattern.goal === base.goal ? 3 : 0) +
        styleTokens.filter((token) => pattern.vibes.some((vibe) => normalize(vibe).includes(token))).length,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map(({ pattern }) => ({
      id: pattern.id,
      page_type: pattern.page_type,
      name: pattern.name,
      why: alternativeWhy(base, pattern),
    }));

  const next = [
    "optimize_copy for the hero headline and primary CTA",
    "pick_fonts and pick_colors with the same vibe so the page reads as one system",
    "audit_page on the built page to verify hierarchy, CTA placement and trust signals",
  ];
  if (resolved.confidence === "none" || resolved.confidence === "fuzzy") {
    next.unshift(
      `Requested page_type "${input.page_type}" did not match exactly; returning ${PAGE_TYPE_LABELS[base.page_type]}. Valid values: ${Object.keys(PAGE_TYPE_LABELS).join(", ")}.`,
    );
  }

  return {
    query: {
      page_type: input.page_type,
      goal: input.goal ?? null,
      style: input.style ?? null,
    },
    resolution: {
      requested: input.page_type,
      resolved: base.page_type,
      confidence: resolved.confidence,
    },
    pattern: toPatternOut(base, input.include_markup, input.max_sections),
    alternatives,
    next,
  };
}
