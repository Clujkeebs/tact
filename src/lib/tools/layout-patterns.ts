import type { Archetype } from "../../data/design-subjects";
import {
  LAYOUT_PATTERNS,
  PAGE_TYPE_LABELS,
  type LayoutPatternSeed,
  type PageType,
} from "../../data/layout-patterns";
import { curatedLayout, landingLayout, planLooks, type PlannedLayout } from "./design-choice";
import { heroConcept } from "./design-direction";
import { outlineMarkup } from "./design-outline";
import { curatedStructure } from "./design-recipes";
import { readSubject } from "./design-subject";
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
  "home page": "saas_landing",
  website: "saas_landing",
  "one page": "saas_landing",
  marketing: "saas_landing",
  "ai landing": "ai_landing",
  ai: "ai_landing",
  "product page": "ecommerce_pdp",
  pdp: "ecommerce_pdp",
  product: "ecommerce_pdp",
  ecommerce: "ecommerce_pdp",
  "product detail": "ecommerce_pdp",
  store: "shop_home",
  shop: "shop_home",
  storefront: "shop_home",
  "online shop": "shop_home",
  "online store": "shop_home",
  "shop page": "shop_home",
  "shop landing": "shop_home",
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

/** Landing pages are laid out for the subject; every other type has one curated pattern. */
export function landingArchetype(type: string, subject: Archetype): Archetype | null {
  if (type === "shop_home") return "shop";
  return type === "saas_landing" ? subject : null;
}

export function resolvePageType(raw: string): { type: PageType | null; confidence: "exact" | "alias" | "fuzzy" | "none" } {
  const normalized = normalize(raw).replace(/-/g, "_");
  const direct = LAYOUT_PATTERNS.find((pattern) => pattern.page_type === normalized);
  if (direct) return { type: direct.page_type, confidence: "exact" };
  if (normalized === "shop_home") return { type: "shop_home", confidence: "exact" };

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

/** The curated pattern for a page type; a type with several takes the one whose vibes match. */
export function curatedPatternFor(type: string, style = ""): LayoutPatternSeed {
  const tokens = tokenize(style);
  const fit = (pattern: LayoutPatternSeed) =>
    tokens.filter((token) => pattern.vibes.some((vibe) => normalize(vibe).includes(token))).length;
  const matches = LAYOUT_PATTERNS.filter((pattern) => pattern.page_type === type);
  return [...matches].sort((a, b) => fit(b) - fit(a))[0] ?? LAYOUT_PATTERNS[0]!;
}

/** The page type a curated pattern id belongs to. */
export function patternPageType(id: string): string {
  return LAYOUT_PATTERNS.find((pattern) => pattern.id === id)?.page_type ?? "saas_landing";
}

function patternOut(layout: PlannedLayout, pageType: string, includeMarkup: boolean): Output["pattern"] {
  return {
    id: layout.id,
    page_type: pageType,
    name: layout.name,
    summary: layout.summary,
    goal: layout.goal,
    sections: layout.sections.map(({ order, name, purpose, components, copy_notes, conversion_tip }) => ({
      order,
      name,
      purpose,
      components,
      copy_notes,
      conversion_tip,
    })),
    ...(includeMarkup
      ? {
          markup: outlineMarkup(
            layout.sections.map((section) => ({
              name: section.name,
              structure: section.structure ?? curatedStructure(section.name),
              hero: layout.hero ?? undefined,
            })),
          ),
        }
      : {}),
    checklist: layout.checklist,
  };
}

export function getLayoutPatterns(input: Input): Output {
  const resolved = resolvePageType(input.page_type);
  const type = resolved.type ?? "saas_landing";
  // "A yoga and sauna studio" passed as the style is the subject, not a mood.
  const styled = !input.brief && !input.industry && input.style && /^\s*(an?|the|our|my|for)\s/i.test(input.style) ? input.style : undefined;
  const subject = readSubject({
    brief: input.brief ?? styled,
    industry: input.industry,
    fallback: type === "shop_home" ? "shop" : undefined,
  });
  const archetype = landingArchetype(type, subject.archetype);

  let layout: PlannedLayout;
  let alternatives: Output["alternatives"];
  if (archetype) {
    const looks = planLooks({ subject, vibe: input.style ?? "", goal: input.goal, archetype, variation: 2 });
    layout = landingLayout(looks[0]!.variant!, subject, input.goal, input.max_sections);
    alternatives = looks.slice(1).map(({ variant }) => {
      const other = variant!.classic ? curatedLayout(variant!.id)! : null;
      return { id: variant!.id, page_type: type, name: other?.name ?? variant!.name, why: other?.summary ?? variant!.reason };
    });
  } else {
    const base = curatedPatternFor(type, input.style);
    layout = curatedLayout(base.id, input.max_sections)!;
    alternatives = LAYOUT_PATTERNS.filter((pattern) => pattern.id !== base.id && pattern.goal === base.goal)
      .concat(LAYOUT_PATTERNS.filter((pattern) => pattern.goal !== base.goal))
      .slice(0, 2)
      .map((pattern) => ({
        id: pattern.id,
        page_type: pattern.page_type,
        name: pattern.name,
        why: pattern.goal === base.goal ? `Same ${pattern.goal} goal: ${pattern.summary}` : `Works toward ${pattern.goal} instead of ${base.goal}.`,
      }));
  }

  const next = [
    "design_page with the same brief for the art direction, tokens and classes behind these sections",
    "optimize_copy for the hero headline and primary action, with the real benefit and audience",
    "audit_page on the built page to verify hierarchy, CTA placement and trust signals",
  ];
  if (archetype && !subject.id && subject.confidence === "low") {
    next.unshift(`Laid out for ${subject.label}, read from the shape of the words. Pass \`industry\` if that is wrong.`);
  } else if (archetype && !subject.id) {
    next.unshift("No subject was recognised, so this is a plain landing layout: pass `industry` or `brief` for sections and a hero made for the subject.");
  }
  if (resolved.confidence === "none" || resolved.confidence === "fuzzy") {
    next.unshift(
      `Requested page_type "${input.page_type}" did not match exactly; returning ${PAGE_TYPE_LABELS[type]}. Valid values: ${Object.keys(PAGE_TYPE_LABELS).join(", ")}.`,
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
      resolved: type,
      confidence: resolved.confidence,
    },
    pattern: patternOut(layout, type, input.include_markup),
    ...(layout.hero ? { hero: { form: layout.hero, concept: heroConcept(layout.hero, subject) } } : {}),
    alternatives,
    next,
  };
}
