import { normalize } from "../text";

/**
 * Generic section recipes for design_page.
 *
 * Every class references a CSS variable that design_page returns in `tokens.css`,
 * so a recipe can never hard-code a colour or a size the token set does not have.
 * Page-specific shells (article headers, docs navigation, the app shell, checkout)
 * live in design-shells.ts because the same section name means different things
 * on different page types.
 */

export type SectionSurface = "background" | "surface" | "elevated";

export interface FormClasses {
  form: string;
  label: string;
  input: string;
  button: string;
  note: string;
}

export interface Recipe {
  surface: SectionSurface | "alternate";
  padding: string;
  layout: string;
  grid: string;
  heading: string;
  body: string;
  cta: string | null;
  card: string | null;
  form?: FormClasses;
  imagery?: boolean;
}

export const CONTAINER = "mx-auto w-full max-w-[var(--container-page)] px-[var(--space-5)] sm:px-[var(--space-6)]";
export const BODY =
  "font-body text-[length:var(--text-body)] leading-[var(--leading-body)] text-[var(--color-text-muted)]";
export const H2 =
  "font-heading text-[length:var(--text-h2)] leading-[var(--leading-h2)] tracking-[var(--tracking-h2)] text-balance text-[var(--color-text)]";
const HERO_H1 =
  "font-heading text-[length:var(--text-display)] leading-[var(--leading-display)] tracking-[var(--tracking-display)] text-balance text-[var(--color-text)]";
export const H3 =
  "font-heading text-[length:var(--text-h3)] leading-[var(--leading-h3)] text-[var(--color-text)]";
export const LABEL =
  "font-body text-[length:var(--text-caption)] leading-[var(--leading-caption)] tracking-[var(--tracking-caption)] uppercase text-[var(--color-text-muted)]";
export const SMALL = "font-body text-[length:var(--text-small)] text-[var(--color-text-muted)]";
const EYEBROW = LABEL;
export const CTA =
  "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-accent)] px-[var(--space-5)] py-[var(--space-3)] font-body text-[length:var(--text-body)] font-semibold text-[var(--color-accent-text)] transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]";
export const CARD =
  "rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-elevated)] p-[var(--space-5)]";
export const FORM_CLASSES: FormClasses = {
  form: "flex w-full max-w-[var(--container-prose)] flex-col gap-[var(--space-3)] sm:flex-row",
  label: "font-body text-[length:var(--text-small)] font-medium text-[var(--color-text)]",
  input:
    "min-h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-elevated)] px-[var(--space-4)] py-[var(--space-2)] font-body text-[length:var(--text-body)] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]",
  button: CTA,
  note: "font-body text-[length:var(--text-small)] text-[var(--color-text-muted)]",
};

export const SURFACE_CLASSES: Record<SectionSurface, string> = {
  background: "bg-[var(--color-background)]",
  surface: "bg-[var(--color-surface)]",
  elevated: "bg-[var(--color-elevated)]",
};

export const SECTION_PADDING = "py-[var(--space-8)] sm:py-[var(--space-9)]";

const RECIPES = {
  crumb: {
    surface: "background",
    padding: "border-b border-[var(--color-border)] py-[var(--space-2)]",
    layout:
      "Breadcrumb trail from the section index to the current product; the current page is text, not a link, and there is no competing action.",
    grid: "flex flex-wrap items-center gap-[var(--space-2)]",
    heading: EYEBROW,
    body: "font-body text-[length:var(--text-small)] text-[var(--color-text-muted)]",
    cta: null,
    card: null,
  },
  nav: {
    surface: "background",
    padding: "border-b border-[var(--color-border)] py-[var(--space-4)]",
    layout:
      "Single row: wordmark left, three to five links and one primary action right; collapse to a disclosure below 768px.",
    grid: "flex flex-wrap items-center justify-between gap-[var(--space-4)]",
    heading: H3,
    body: SMALL,
    cta: CTA,
    card: null,
  },
  hero: {
    surface: "background",
    padding: "relative overflow-hidden py-[var(--space-8)] sm:py-[var(--space-9)] lg:py-[var(--space-10)]",
    layout:
      "Split hero: copy left, product visual right; stack with copy first on mobile and keep the headline to two lines.",
    grid: "grid items-center gap-[var(--space-7)] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]",
    heading: HERO_H1,
    body: BODY,
    cta: CTA,
    card: null,
    imagery: true,
  },
  proof: {
    surface: "surface",
    padding: "border-y border-[var(--color-border)] py-[var(--space-7)]",
    layout: "One quiet band of real logos or numbers; nothing here competes with the hero.",
    grid: "flex flex-wrap items-center justify-center gap-x-[var(--space-7)] gap-y-[var(--space-5)] opacity-80",
    heading: EYEBROW,
    body: "font-body text-[length:var(--text-small)] text-[var(--color-text-muted)]",
    cta: null,
    card: null,
  },
  split: {
    surface: "surface",
    padding: SECTION_PADDING,
    layout:
      "Two columns: the problem stated plainly on the left, the change the product makes on the right; equal weight until 1024px.",
    grid: "grid items-center gap-[var(--space-7)] lg:grid-cols-2",
    heading: H2,
    body: BODY,
    cta: null,
    card: null,
  },
  features: {
    surface: "alternate",
    padding: SECTION_PADDING,
    layout:
      "Section headline, then a three-column card grid; every card is one capability with one concrete outcome, not a feature list.",
    grid: "grid gap-[var(--space-5)] sm:grid-cols-2 lg:grid-cols-3",
    heading: H2,
    body: BODY,
    cta: null,
    card: CARD,
  },
  steps: {
    surface: "background",
    padding: SECTION_PADDING,
    layout: "Three numbered steps in reading order; the number is the visual anchor, not an icon.",
    grid: "grid gap-[var(--space-6)] sm:grid-cols-2 lg:grid-cols-3",
    heading: H2,
    body: BODY,
    cta: null,
    card: null,
  },
  pricing: {
    surface: "surface",
    padding: SECTION_PADDING,
    layout:
      "Three tier cards, middle plan highlighted with the accent border; price, quota and at most five features per card.",
    grid: "grid items-start gap-[var(--space-5)] lg:grid-cols-3",
    heading: H2,
    body: BODY,
    cta: CTA,
    card: CARD,
  },
  comparison: {
    surface: "background",
    padding: SECTION_PADDING,
    layout:
      "Scrollable comparison table with a sticky header and grouped rows; keep the default plan visible without horizontal scrolling.",
    grid: "overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border)]",
    heading: H2,
    body: BODY,
    cta: null,
    card: null,
  },
  faq: {
    surface: "background",
    padding: SECTION_PADDING,
    layout:
      "Single prose column of questions with hairline dividers; answers stay open on desktop and collapse on mobile.",
    grid: "mx-auto max-w-[var(--container-prose)] divide-y divide-[var(--color-border)]",
    heading: H2,
    body: BODY,
    cta: null,
    card: null,
  },
  testimonial: {
    surface: "surface",
    padding: SECTION_PADDING,
    layout:
      "Two or three quote cards with a face, full name, role and one specific result; no carousel that hides the proof.",
    grid: "grid gap-[var(--space-5)] sm:grid-cols-2 lg:grid-cols-3",
    heading: H2,
    body: BODY,
    cta: null,
    card: CARD,
  },
  cta: {
    surface: "elevated",
    padding: SECTION_PADDING,
    layout:
      "One centered action with a short outcome line and a single risk reducer; nothing else competes for the click.",
    grid: "mx-auto flex max-w-[var(--container-prose)] flex-col items-center gap-[var(--space-5)] text-center",
    heading: H2,
    body: BODY,
    cta: CTA,
    card: null,
  },
  footer: {
    surface: "background",
    padding: "border-t border-[var(--color-border)] py-[var(--space-7)]",
    layout:
      "Four columns: product, resources, company, legal; contact and status links are not optional.",
    grid: "grid gap-[var(--space-6)] sm:grid-cols-2 lg:grid-cols-4",
    heading: EYEBROW,
    body: "font-body text-[length:var(--text-small)] text-[var(--color-text-muted)]",
    cta: null,
    card: null,
  },
  checkout: {
    surface: "background",
    padding: SECTION_PADDING,
    layout:
      "Two columns: the form or product on the left, a sticky order summary on the right; the guarantee sits under the pay button.",
    grid: "grid gap-[var(--space-7)] lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]",
    heading: H2,
    body: BODY,
    cta: CTA,
    card: CARD,
  },
  content: {
    surface: "alternate",
    padding: SECTION_PADDING,
    layout:
      "One idea per section: headline, short introduction, then the detail or table; alternate the surface so blocks separate.",
    grid: "mx-auto grid w-full max-w-[var(--container-prose)] gap-[var(--space-6)]",
    heading: H2,
    body: BODY,
    cta: null,
    card: null,
  },
} satisfies Record<string, Recipe>;

/**
 * Match on the section's name, not its position: a pattern can add or reorder
 * sections without breaking the recipes. Page-specific shells are checked first
 * by design_page; unmatched names get the content recipe rather than disappearing.
 */
export function recipeFor(name: string): Recipe {
  const n = normalize(name);
  if (n.includes("breadcrumb")) return RECIPES.crumb;
  if (n === "header" || n === "minimal header" || /(nav|top bar|left nav|on this page|sidebar)/.test(n)) {
    return RECIPES.nav;
  }
  if (n.includes("hero")) return RECIPES.hero;
  if (/(testimonial|case study|review)/.test(n)) return RECIPES.testimonial;
  if (/(proof|trust|rating|strip)/.test(n)) return RECIPES.proof;
  if (/(faq|objection|why not)/.test(n)) return RECIPES.faq;
  if (n.includes("footer")) return RECIPES.footer;
  if (/(\bcta\b|confirmation|next step|pay button|guarantee)/.test(n)) return RECIPES.cta;
  if (/(buy box|payment|order summary|checkout)/.test(n)) return RECIPES.checkout;
  if (/(pricing|tier|plan)/.test(n)) return RECIPES.pricing;
  if (n.includes("comparison")) return RECIPES.comparison;
  if (/(how it works|process)/.test(n)) return RECIPES.steps;
  if (/(problem|solution)/.test(n)) return RECIPES.split;
  if (/(feature ladder|feature sections|features|what you get|selected work)/.test(n)) {
    return RECIPES.features;
  }
  return RECIPES.content;
}

export const SPACING_STEPS = [
  { name: "1", px: 4, rem: "0.25rem", usage: "icon gaps and hairline offsets" },
  { name: "2", px: 8, rem: "0.5rem", usage: "inline gaps and badge padding" },
  { name: "3", px: 12, rem: "0.75rem", usage: "input padding and tight stacks" },
  { name: "4", px: 16, rem: "1rem", usage: "body rhythm and small card padding" },
  { name: "5", px: 24, rem: "1.5rem", usage: "card padding and grid gaps" },
  { name: "6", px: 32, rem: "2rem", usage: "section internals and large gaps" },
  { name: "7", px: 48, rem: "3rem", usage: "block spacing above 768px" },
  { name: "8", px: 64, rem: "4rem", usage: "section padding on desktop" },
  { name: "9", px: 96, rem: "6rem", usage: "hero and closing-section padding" },
  { name: "10", px: 128, rem: "8rem", usage: "page-level breathing room, rarely" },
];
