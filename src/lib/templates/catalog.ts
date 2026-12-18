import { googleFontsUrl } from "../text";
import { pickColors } from "../tools/pick-colors";
import { pickFonts } from "../tools/pick-fonts";
import { PickColorsInput, PickFontsInput } from "../tools/schemas";
import { brandName, isReservedName, pageLayout } from "./identity";
import { getPack, PACKS, type ContentPack } from "./packs";
import { packImages } from "./photos";
import { DIRECTION_IDS, LOOK_VARIANTS, PAGE_KINDS, type DirectionId, type PageDoc, type PageKind, type PageStyle, type SectionId } from "./types";

/**
 * The template catalogue: every page kind × every content pack × eight art directions.
 * A template is never stored — its slug is enough to rebuild it exactly, from
 * the same palette and font engines the API uses. The quality gate
 * (`npm run templates:index`) audits every one and publishes only A/B grades.
 */

export const KIND_LABELS: Record<PageKind, string> = {
  saas_landing: "SaaS landing",
  ai_landing: "AI product",
  pricing: "Pricing",
  waitlist: "Waitlist",
  features: "Features",
  about: "About",
  portfolio: "Portfolio",
  ecommerce_pdp: "Product page",
  blog: "Blog",
  docs: "Docs",
  changelog: "Changelog",
  careers: "Careers",
  integrations: "Integrations",
  dashboard: "Dashboard",
  checkout: "Checkout",
  thank_you: "Thank you",
};

export const KIND_SECTIONS: Record<PageKind, SectionId[]> = {
  saas_landing: ["nav", "hero", "pills", "features", "steps", "visual", "quote", "faq", "cta", "footer"],
  ai_landing: ["nav", "hero_split", "features", "steps", "faq", "cta", "footer"],
  pricing: ["nav", "pricing", "compare", "faq", "cta", "footer"],
  waitlist: ["nav", "hero_form", "features", "faq", "footer"],
  features: ["nav", "hero", "features", "visual", "steps", "cta", "footer"],
  about: ["nav", "hero", "values", "steps", "cta", "footer"],
  portfolio: ["nav", "hero", "cases", "steps", "quote", "cta", "footer"],
  ecommerce_pdp: ["nav", "product", "features", "faq", "cta", "footer"],
  blog: ["nav", "hero", "articles", "cta", "footer"],
  docs: ["nav", "docs", "footer"],
  changelog: ["nav", "hero", "timeline", "cta", "footer"],
  careers: ["nav", "hero", "values", "roles", "faq", "cta", "footer"],
  integrations: ["nav", "hero", "directory", "faq", "cta", "footer"],
  dashboard: ["dashboard"],
  checkout: ["nav", "checkout", "faq", "footer"],
  thank_you: ["nav", "next_steps", "faq", "footer"],
};

/** A template's style is its art direction: six different compositions, not six colourways. */
export const STYLE_IDS = DIRECTION_IDS;
export type StyleId = DirectionId;

export const STYLE_LABELS: Record<StyleId, string> = {
  cinematic: "Cinematic",
  atelier: "Atelier",
  editorial: "Editorial",
  kinetic: "Kinetic",
  product: "Product",
  poster: "Poster",
  organic: "Organic",
  blueprint: "Blueprint",
};

/** Slugs published before art directions existed, so old links still open a template. */
const LEGACY_STYLES: Record<string, StyleId> = { signature: "product", minimal: "editorial", bold: "kinetic" };

interface StyleRecipe {
  mood: (pack: ContentPack) => string;
  scheme: (pack: ContentPack) => "light" | "dark";
  radius: PageStyle["radius"];
  /** Which ranked palette / font result to take, so directions differ in colour and type as well as layout. */
  pick: number;
}

const STYLES: Record<StyleId, StyleRecipe> = {
  cinematic: { mood: (p) => `${p.vibe}, cinematic, elegant, premium`, scheme: (p) => p.scheme, radius: "sharp", pick: 1 },
  atelier: { mood: (p) => `${p.vibe}, warm, friendly, crafted`, scheme: () => "light", radius: "round", pick: 2 },
  editorial: { mood: () => "editorial, elegant, refined, serif", scheme: () => "light", radius: "sharp", pick: 0 },
  kinetic: { mood: () => "bold, futuristic, vivid, modern", scheme: () => "dark", radius: "soft", pick: 0 },
  product: { mood: (p) => `${p.vibe}, clean, friendly`, scheme: () => "light", radius: "soft", pick: 1 },
  poster: { mood: () => "playful, loud, bold, confident", scheme: () => "light", radius: "sharp", pick: 2 },
  organic: { mood: () => "warm, organic, calm, natural", scheme: () => "light", radius: "round", pick: 0 },
  blueprint: { mood: () => "technical, precise, engineered", scheme: (p) => p.scheme, radius: "sharp", pick: 1 },
};

/** Page-specific headline tweaks so a pricing page doesn't repeat the landing hero. */
function kindCopy(kind: PageKind, pack: ContentPack, brand: string): Partial<PageDoc["content"]> {
  switch (kind) {
    case "pricing":
      return { eyebrow: "Pricing", headline: `${brand} pricing: pick the plan that fits` };
    case "features":
      return { eyebrow: "Features", headline: `Everything ${brand} does, in one place` };
    case "about":
      return { eyebrow: "About us", headline: `Why we built ${brand}` };
    case "portfolio":
      return { eyebrow: "Work", headline: `${brand}: ${pack.tagline}` };
    case "blog":
      return { eyebrow: "Guides", headline: `Notes and guides from ${brand}` };
    case "changelog":
      return { eyebrow: "Changelog", headline: `What's new in ${brand}` };
    case "careers":
      return {
        eyebrow: "Careers",
        headline: `Build ${brand} with us`,
        cta: "Get job alerts",
        closing: "Not the right role yet? Get an email when one opens.",
        reassurance: "One email per new role · Unsubscribe any time",
      };
    case "integrations":
      return { eyebrow: "Integrations", headline: `${brand} works with the tools you use` };
    case "docs":
      return { headline: `Get started with ${brand}` };
    case "waitlist":
      return { eyebrow: "Coming soon", cta: "Join the waitlist", reassurance: "One email when we launch · No spam, unsubscribe any time" };
    default:
      return {};
  }
}

export interface TemplateRef {
  slug: string;
  kind: PageKind;
  pack: string;
  style: StyleId;
}

export function templateSlug(kind: PageKind, pack: string, style: StyleId): string {
  return `${kind.replace(/_/g, "-")}--${pack}--${style}`;
}

export function parseTemplateSlug(slug: string): TemplateRef | null {
  const [kindPart, pack, rawStyle] = slug.split("--");
  const kind = kindPart?.replace(/-/g, "_") as PageKind;
  const style = (LEGACY_STYLES[rawStyle ?? ""] ?? rawStyle) as StyleId;
  if (!PAGE_KINDS.includes(kind) || !getPack(pack ?? "") || !STYLE_IDS.includes(style)) return null;
  return { slug: templateSlug(kind, pack!, style), kind, pack: pack!, style };
}

export function allTemplateRefs(): TemplateRef[] {
  const refs: TemplateRef[] = [];
  for (const kind of PAGE_KINDS) {
    for (const pack of PACKS) {
      for (const style of STYLE_IDS) refs.push({ slug: templateSlug(kind, pack.id, style), kind, pack: pack.id, style });
    }
  }
  return refs;
}

/**
 * Ask the rankers for enough looks to reach `pick`, and never fewer than three.
 * Both rankings are greedy and stable, so asking for more never changes the
 * earlier picks: templates built with pick 0-2 keep exactly the same look.
 */
function lookCount(pick: number | undefined): number {
  return Math.max(3, Math.min((pick ?? 0) + 1, LOOK_VARIANTS));
}

/** Design tokens for a mood/industry/scheme, from the same engines as the API. */
export function styleFor(input: {
  mood: string;
  industry: string;
  scheme: "light" | "dark";
  radius: PageStyle["radius"];
  pick?: number;
  seed?: string;
  /** Keep an existing brand colour: the palette is derived from it. */
  baseColor?: string;
}): PageStyle {
  const palettes = pickColors(
    {
      // The public schema caps count at 3; validate the brief there, then ask the ranker for as many looks as the pick needs.
      ...PickColorsInput.parse({ brand: input.seed, industry: input.industry, mood: input.mood, base_color: input.baseColor, scheme: input.scheme, count: 3 }),
      count: lookCount(input.pick),
    },
  ).palettes;
  const palette = palettes[(input.pick ?? 0) % palettes.length];
  const pairs = pickFonts({
    ...PickFontsInput.parse({ vibe: input.mood, industry: input.industry, use_case: "landing", count: 3 }),
    count: lookCount(input.pick),
  }).pairs;
  const pair = pairs[(input.pick ?? 0) % pairs.length];
  const r = palette.roles;
  return {
    scheme: input.scheme,
    roles: {
      background: r.background,
      surface: r.surface,
      border: r.border,
      text: r.text,
      textMuted: r.textMuted,
      accent: r.accent,
      accentText: r.accentText,
      secondary: r.secondary,
    },
    paletteName: palette.name,
    fonts: {
      heading: pair.heading.family,
      body: pair.body.family,
      headingStack: pair.heading.stack,
      bodyStack: pair.body.stack,
      googleFontsUrl: googleFontsUrl(
        pair.heading.family === pair.body.family
          ? [{ family: pair.heading.family, weights: [...new Set([...pair.heading.weights, 400, 600])] }]
          : [
              { family: pair.heading.family, weights: pair.heading.weights },
              { family: pair.body.family, weights: pair.body.weights.filter((w) => w <= 600) },
            ],
      ),
    },
    radius: input.radius,
  };
}

interface Identity {
  name: string;
  /** Seed for the wordmark setting and the layout: the template's slug. */
  seed: string;
}

let identities: Map<string, Identity> | null = null;

/**
 * One name per template, with no repeats anywhere in the catalogue. Built
 * once, in catalogue order: each template takes the first candidate name that
 * nothing before it has used. A template has a name and no logo.
 */
function identityTable(): Map<string, Identity> {
  if (identities) return identities;
  const table = new Map<string, Identity>();
  const names = new Set<string>();
  for (const ref of allTemplateRefs()) {
    // A template never reuses the first word of its pack's house brand: the house name is swapped out of the copy.
    const house = (getPack(ref.pack)?.brand ?? "").split(" ")[0];
    const taken = (candidate: string) => names.has(candidate) || isReservedName(ref.pack, candidate) || (house.length > 0 && candidate.startsWith(house));
    let attempt = 0;
    let name = brandName(ref.pack, ref.slug, attempt);
    while (taken(name)) name = brandName(ref.pack, ref.slug, (attempt += 1));
    names.add(name);
    table.set(ref.slug, { name, seed: ref.slug });
  }
  identities = table;
  return table;
}

/** The brand a template was given: its name and the seed its arrangement comes from. */
export function templateIdentity(ref: Pick<TemplateRef, "kind" | "pack" | "style">): Identity {
  return identityTable().get(templateSlug(ref.kind, ref.pack, ref.style))!;
}

/** Swap the pack's house brand for the template's own, everywhere it is written. */
function rename<T>(value: T, from: string, to: string): T {
  if (typeof value === "string") return value.split(from).join(to) as T;
  if (Array.isArray(value)) return value.map((item) => rename(item, from, to)) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, rename(item, from, to)])) as T;
  return value;
}

/** Rotate the sections between the opening and the close, so pages of one kind are not in one order. */
function reorder(sections: SectionId[], turns: number): SectionId[] {
  const tail = new Set<SectionId>(["faq", "cta", "footer"]);
  const end = sections.findIndex((id, index) => index > 1 && tail.has(id));
  const stop = end === -1 ? sections.length : end;
  const middle = sections.slice(2, stop);
  if (middle.length < 2) return sections;
  const by = turns % middle.length;
  return [...sections.slice(0, 2), ...middle.slice(by), ...middle.slice(0, by), ...sections.slice(stop)];
}

export function buildTemplate(ref: TemplateRef): PageDoc {
  const pack = getPack(ref.pack)!;
  const recipe = STYLES[ref.style];
  const identity = templateIdentity(ref);
  const layout = pageLayout(identity.seed);
  const base = rename(pack.content, pack.brand, identity.name);
  const tagline = rename(pack.tagline, pack.brand, identity.name);
  // Three honest openings from the pack's own copy; the page kind may still set its own.
  const headline = [base.headline, tagline, base.closing][layout.headline];
  const closing = layout.headline === 2 ? base.headline : base.closing;
  const features = base.features.map((_, index) => base.features[(index + layout.lead) % base.features.length]);
  return {
    version: 1,
    kind: ref.kind,
    brand: { name: identity.name, tagline, seed: identity.seed },
    style: { ...styleFor({ mood: recipe.mood(pack), industry: pack.industry, scheme: recipe.scheme(pack), radius: recipe.radius, pick: recipe.pick, seed: pack.brand }), direction: ref.style },
    sections: reorder([...KIND_SECTIONS[ref.kind]], layout.order),
    content: { ...base, headline, closing, features, ...kindCopy(ref.kind, pack, identity.name) },
    images: packImages(pack.id),
  };
}

export function templateTitle(ref: TemplateRef): string {
  const pack = getPack(ref.pack)!;
  return `${KIND_LABELS[ref.kind]} · ${pack.label} · ${STYLE_LABELS[ref.style]}`;
}

/** The audit goal each page kind is judged against. */
/** Which audit checks apply to a template: a blog is graded as an article, not as a landing page. */
export function auditKind(kind: PageKind): "landing" | "article" | "docs" | "app" {
  // A thank-you page follows the signup: nothing is being sold, so proof and a hero CTA do not apply.
  if (kind === "blog" || kind === "changelog" || kind === "thank_you") return "article";
  if (kind === "docs") return "docs";
  if (kind === "dashboard" || kind === "checkout") return "app";
  return "landing";
}

export function auditGoal(kind: PageKind): "signup" | "purchase" | "waitlist" | "read" {
  if (kind === "waitlist") return "waitlist";
  if (kind === "pricing" || kind === "ecommerce_pdp" || kind === "checkout") return "purchase";
  if (kind === "blog" || kind === "docs" || kind === "changelog" || kind === "dashboard" || kind === "thank_you") return "read";
  return "signup";
}
