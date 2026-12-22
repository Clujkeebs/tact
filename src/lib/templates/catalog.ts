import { googleFontsUrl } from "../text";
import { packPalette } from "./pack-palettes";
import { AFTERWARDS, saleOfPack } from "./pack-kinds";
import { pickColors } from "../tools/pick-colors";
import { pickFonts } from "../tools/pick-fonts";
import { PickColorsInput, PickFontsInput } from "../tools/schemas";
import { brandName, isReservedName, pageLayout } from "./identity";
import { PACK_EXTRAS, type HeadKind, type PackExtra } from "./pack-extras";
import { getPack, PACKS, type ContentPack } from "./packs";
import { packImages } from "./photos";
import { DIRECTION_IDS, LOOK_VARIANTS, PAGE_KINDS, type DirectionId, type Feature, type PageContent, type PageDoc, type PageKind, type PageStyle, type SectionId } from "./types";

/**
 * The template catalogue: every page kind x every content pack x eight art directions.
 * A template is never stored. Its slug is enough to rebuild it exactly, from
 * the same palette and font engines the API uses. The quality gate
 * (`npm run templates:index`) audits every one and publishes only A/B grades.
 *
 * Three things decide a template, and they do not overlap:
 * the pack (its subject) decides every word, the photograph, and the mood the
 * palette and typefaces are chosen for; the direction decides composition;
 * the slug decides the name and which arrangement of the direction it gets.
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
  // The second landing page states its prices on the page.
  ai_landing: ["nav", "hero_split", "pills", "features", "steps", "pricing", "faq", "cta", "footer"],
  pricing: ["nav", "pricing", "compare", "faq", "cta", "footer"],
  waitlist: ["nav", "hero_form", "features", "faq", "footer"],
  features: ["nav", "hero", "features", "visual", "steps", "cta", "footer"],
  about: ["nav", "hero", "values", "visual", "steps", "cta", "footer"],
  portfolio: ["nav", "hero", "cases", "visual", "steps", "quote", "cta", "footer"],
  ecommerce_pdp: ["nav", "product", "features", "faq", "cta", "footer"],
  blog: ["nav", "hero", "articles", "cta", "footer"],
  docs: ["nav", "docs", "cta", "footer"],
  changelog: ["nav", "hero", "timeline", "cta", "footer"],
  careers: ["nav", "hero", "roles", "cta", "footer"],
  integrations: ["nav", "hero", "directory", "faq", "cta", "footer"],
  dashboard: ["dashboard"],
  checkout: ["nav", "checkout", "faq", "footer"],
  thank_you: ["nav", "next_steps", "faq", "footer"],
};

/** A template's style is its art direction: eight different compositions, not eight colourways. */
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

type Face = "serif" | "sans" | "mono";

interface StyleRecipe {
  /** Light, or whichever the subject is: a direction never makes a clinic dark. */
  scheme: (pack: ContentPack) => "light" | "dark";
  radius: PageStyle["radius"];
  /** Which of the pack's hand-picked palettes, 0 being the closest to its photograph, and where to start among its pairs of typefaces. */
  turn: number;
  /** The kind of headline face this composition is built for, when the subject offers one. */
  face?: Face;
}

/**
 * A direction adds no words to the subject's mood. It used to ("technical,
 * precise" for blueprint), and a restaurant's page then came out in a code
 * font on a terminal palette. The pack alone chooses colour and type; the
 * direction only says which of the pack's own typefaces suits its composition.
 */
const STYLES: Record<StyleId, StyleRecipe> = {
  cinematic: { scheme: (p) => p.scheme, radius: "sharp", turn: 0, face: "serif" },
  atelier: { scheme: () => "light", radius: "round", turn: 1 },
  editorial: { scheme: () => "light", radius: "sharp", turn: 2, face: "serif" },
  kinetic: { scheme: (p) => p.scheme, radius: "soft", turn: 1, face: "sans" },
  product: { scheme: () => "light", radius: "soft", turn: 1, face: "sans" },
  poster: { scheme: () => "light", radius: "sharp", turn: 0 },
  organic: { scheme: () => "light", radius: "round", turn: 2 },
  blueprint: { scheme: (p) => p.scheme, radius: "sharp", turn: 0 },
};

const MONTHS = ["June", "May", "April", "March", "February", "January"];

/**
 * Sample dates for a blog or a changelog, newest first and about three weeks
 * apart. A log without dates is not a log; a year would only go stale. They
 * live in the document, so whoever takes the page over sees and replaces them.
 */
function dated(items: Feature[], pack: ContentPack, offset: number): Feature[] {
  const start = 24 - ((PACKS.indexOf(pack) * 5 + offset) % 14);
  return items.map((item, index) => {
    const day = start - index * 23;
    const month = Math.ceil(-day / 28) + (day <= 0 && day % 28 === 0 ? 1 : 0);
    const back = day > 0 ? 0 : Math.max(1, month);
    return { ...item, date: `${day + back * 28 || 28} ${MONTHS[back]}` };
  });
}

/** The page kinds that have their own headline in each pack. Landing, product and checkout pages keep the pack's. */
const HEAD_KINDS: Partial<Record<PageKind, HeadKind>> = {
  pricing: "pricing",
  features: "features",
  about: "about",
  portfolio: "portfolio",
  blog: "blog",
  changelog: "changelog",
  careers: "careers",
  integrations: "integrations",
  docs: "docs",
  dashboard: "dashboard",
  thank_you: "thank_you",
  waitlist: "waitlist",
};

/** Kinds where the order of the middle sections is free, so two pages of one kind need not match. */
const FREE_ORDER = new Set<PageKind>(["saas_landing", "ai_landing", "features"]);

/**
 * The words for one page: the pack's landing copy, made over for the kind.
 * Each kind takes its headline from the pack, puts its own list (work,
 * articles, updates, open roles) into `items`, and says what each price is per.
 */
function contentFor(kind: PageKind, pack: ContentPack, extra: PackExtra, lead: number): PageContent {
  const base = pack.content;
  const head = HEAD_KINDS[kind] ? extra.heads[HEAD_KINDS[kind]!] : undefined;
  const content: PageContent = {
    ...base,
    features: base.features.map((_, index) => base.features[(index + lead) % base.features.length]),
    tiers: base.tiers.map((tier, index) => ({ ...tier, period: extra.periods[index] ?? "" })),
    ...(head ? { headline: head[0], subhead: head[1] } : {}),
  };
  switch (kind) {
    case "ai_landing":
      // The second landing page opens with what the business is, in its own short line.
      return { ...content, headline: pack.tagline };
    case "portfolio":
      return { ...content, items: extra.work };
    case "blog":
      return { ...content, items: dated(extra.articles, pack, 0) };
    case "changelog":
      return { ...content, items: dated(extra.updates, pack, 9) };
    case "careers":
      return {
        ...content,
        items: extra.roles,
        cta: "Get job alerts",
        ctaSecondary: "See open roles",
        closing: "Not the right role yet? Get an email when one opens.",
        reassurance: "One email for each new role. Unsubscribe any time.",
      };
    case "waitlist":
      return { ...content, cta: "Join the waitlist", reassurance: "One email when it opens. Nothing else." };
    case "ecommerce_pdp":
      return { ...content, cta: saleOfPack(pack.id)?.buy ?? content.cta };
    case "thank_you":
      return { ...content, steps: AFTERWARDS[pack.id]?.map(([title, body]) => ({ title, body })) ?? base.steps.slice(extra.after) };
    default:
      return content;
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

/** The sections whose order is free. Everything else keeps its place: the strip under the hero, the quote, the prices, the close. */
const MOVABLE = new Set<SectionId>(["features", "steps", "visual"]);

/**
 * Put the free sections in one of their possible orders, so pages of one kind
 * are not all in one order. A picture band never comes first: the hero has
 * just shown a picture.
 */
function reorder(sections: SectionId[], pick: number): SectionId[] {
  const slots = sections.flatMap((id, index) => (MOVABLE.has(id) ? [index] : []));
  if (slots.length < 2) return sections;
  const orders: SectionId[][] = [];
  const walk = (left: SectionId[], done: SectionId[]) => {
    if (!left.length) orders.push(done);
    left.forEach((id, index) => walk([...left.slice(0, index), ...left.slice(index + 1)], [...done, id]));
  };
  walk(slots.map((index) => sections[index]), []);
  const allowed = orders.filter((order) => order[0] !== "visual");
  const order = allowed[pick % allowed.length];
  const next = [...sections];
  slots.forEach((index, at) => (next[index] = order[at]));
  return next;
}

/** A headline face's kind, read from the generic family its stack ends in. */
const faceOf = (stack: string): Face => (/monospace\s*$/.test(stack) ? "mono" : /sans-serif\s*$/.test(stack) ? "sans" : "serif");

const packLooks = new Map<string, PageStyle[]>();

/** A pack's three looks for a scheme, from its own mood and industry. Worked out once. */
function looksFor(pack: ContentPack, scheme: "light" | "dark"): PageStyle[] {
  const key = `${pack.id}:${scheme}`;
  let looks = packLooks.get(key);
  if (!looks) {
    looks = [0, 1, 2].map((pick) => styleFor({ mood: pack.vibe, industry: pack.industry, scheme, radius: "soft", pick, seed: pack.brand }));
    packLooks.set(key, looks);
  }
  return looks;
}

/**
 * A template's look. The palette is one of the pack's own, picked by hand from
 * its photograph (`pack-palettes`); the direction says which, so the eight
 * directions of one pack are not one colourway. The
 * typefaces are also one of the pack's three pairs: the first, from the same
 * starting point, whose headline face is the kind the direction is built for.
 */
function lookFor(pack: ContentPack, recipe: StyleRecipe): PageStyle {
  const looks = looksFor(pack, recipe.scheme(pack));
  const start = (PACKS.indexOf(pack) + recipe.turn) % looks.length;
  const turned = looks.map((_, index) => looks[(start + index) % looks.length]);
  const palette = packPalette(pack.id, recipe.scheme(pack), recipe.turn);
  // A plain sans headline over a serif text face reads as a mistake, so such a pair is used only when a pack has no other.
  const sound = turned.filter((look) => faceOf(look.fonts.headingStack) !== "sans" || faceOf(look.fonts.bodyStack) !== "serif");
  const pairs = sound.length ? sound : turned;
  const type = (recipe.face && pairs.find((look) => faceOf(look.fonts.headingStack) === recipe.face)) || pairs[0];
  return { ...palette, fonts: type.fonts, radius: recipe.radius };
}

export function buildTemplate(ref: TemplateRef): PageDoc {
  const pack = getPack(ref.pack)!;
  const extra = PACK_EXTRAS[pack.id];
  const identity = templateIdentity(ref);
  const layout = pageLayout(identity.seed);
  const sections = [...KIND_SECTIONS[ref.kind]];
  return {
    version: 1,
    kind: ref.kind,
    brand: { name: identity.name, tagline: rename(pack.tagline, pack.brand, identity.name), seed: identity.seed },
    style: { ...lookFor(pack, STYLES[ref.style]), direction: ref.style },
    sections: FREE_ORDER.has(ref.kind) ? reorder(sections, layout.order) : sections,
    content: rename(contentFor(ref.kind, pack, extra, layout.lead), pack.brand, identity.name),
    images: packImages(pack.id),
  };
}

export function templateTitle(ref: TemplateRef): string {
  const pack = getPack(ref.pack)!;
  return `${KIND_LABELS[ref.kind]}, ${pack.label}, ${STYLE_LABELS[ref.style]}`;
}

/** Which audit checks apply to a template: a blog is graded as an article, not as a landing page. */
export function auditKind(kind: PageKind): "landing" | "article" | "docs" | "app" {
  // A thank-you page follows the signup: nothing is being sold, so proof and a hero CTA do not apply.
  if (kind === "blog" || kind === "changelog" || kind === "thank_you") return "article";
  if (kind === "docs") return "docs";
  if (kind === "dashboard" || kind === "checkout") return "app";
  return "landing";
}

/** What a template's page is for, which decides what the audit expects of it. */
export function auditGoal(kind: PageKind): "signup" | "purchase" | "waitlist" | "read" {
  if (kind === "waitlist") return "waitlist";
  if (kind === "pricing" || kind === "ecommerce_pdp" || kind === "checkout") return "purchase";
  if (kind === "blog" || kind === "docs" || kind === "changelog" || kind === "dashboard" || kind === "thank_you") return "read";
  return "signup";
}
