import { normalize } from "../text";
import {
  BODY,
  CARD,
  CTA,
  FORM_CLASSES,
  H2,
  H3,
  LABEL,
  SECTION_PADDING,
  SMALL,
  type Recipe,
} from "./design-recipes";

/**
 * Page-type-specific shells.
 *
 * A section name alone is ambiguous: "Header" is a site nav on a landing page and
 * an article title on a blog; "Sidebar" is a stable shell in an app but a marketing
 * nav elsewhere; a "Buy box" is one purchase column, not a two-column checkout.
 * design_page asks this module first and only then falls back to the generic names.
 */

const H1 =
  "font-heading text-[length:var(--text-h1)] leading-[var(--leading-h1)] tracking-[var(--tracking-h1)] text-balance text-[var(--color-text)]";
const HERO_H1 =
  "font-heading text-[length:var(--text-display)] leading-[var(--leading-display)] tracking-[var(--tracking-display)] text-balance text-[var(--color-text)]";

const pageHeader: Recipe = {
  surface: "background",
  padding: "py-[var(--space-9)]",
  layout:
    "Page header: kicker, one H1, a short standfirst and a byline or update cadence; no site navigation and no competing action.",
  grid: "flex max-w-[var(--container-prose)] flex-col gap-[var(--space-4)]",
  heading: H1,
  body: BODY,
  cta: null,
  card: null,
};

const visual: Recipe = {
  surface: "background",
  padding: "py-[var(--space-6)]",
  layout:
    "One full-width article image with a caption and credit; it signals quality without repeating the headline.",
  grid: "relative overflow-hidden rounded-[var(--radius-lg)]",
  heading: LABEL,
  body: SMALL,
  cta: null,
  card: null,
  imagery: true,
};

const minimalHeader: Recipe = {
  surface: "background",
  padding: "border-b border-[var(--color-border)] py-[var(--space-3)]",
  layout:
    "Minimal checkout header: wordmark and a secure-checkout label only; no navigation, no promotions, no competing action.",
  grid: "flex flex-wrap items-center justify-between gap-[var(--space-3)]",
  heading: H3,
  body: SMALL,
  cta: null,
  card: null,
};

const sidebar: Recipe = {
  surface: "surface",
  // The docs placement makes this section sticky; the dashboard sidebar must
  // stay stretched across its two rows instead.
  padding: "border-r border-[var(--color-border)] p-[var(--space-5)]",
  layout:
    "Persistent vertical navigation, one group per task, the current page marked with the accent and aria-current; it scrolls independently of the content.",
  grid: "flex flex-col gap-[var(--space-2)]",
  heading: H3,
  body: SMALL,
  cta: null,
  card: null,
};

const toc: Recipe = {
  surface: "background",
  padding: "py-[var(--space-5)]",
  layout:
    "On-page table of contents: one link per H2, the active section marked; it follows the reader without covering the text.",
  grid: "flex flex-col gap-[var(--space-2)] border-l border-[var(--color-border)] pl-[var(--space-4)]",
  heading: LABEL,
  body: SMALL,
  cta: null,
  card: null,
};

const kpi: Recipe = {
  surface: "background",
  padding: SECTION_PADDING,
  layout:
    "A row of three or four KPI cards: one number, one label, one change indicator; nothing that needs a chart to understand.",
  grid: "grid gap-[var(--space-5)] sm:grid-cols-2 lg:grid-cols-4",
  heading: H2,
  body: BODY,
  cta: null,
  card: CARD,
};

const chart: Recipe = {
  surface: "background",
  padding: SECTION_PADDING,
  layout:
    "One full-width chart card with a title, range control, legend and an accessible table fallback for the same data.",
  grid: "rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-elevated)] p-[var(--space-5)]",
  heading: H3,
  body: BODY,
  cta: null,
  card: null,
};

const table: Recipe = {
  surface: "background",
  padding: SECTION_PADDING,
  layout:
    "A sortable detail table with a sticky header, right-aligned numbers and a row action; it scrolls horizontally rather than crushing columns.",
  grid: "overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border)]",
  heading: H2,
  body: BODY,
  cta: null,
  card: null,
};

const gallery: Recipe = {
  surface: "background",
  padding: SECTION_PADDING,
  layout:
    "Two-by-two product gallery with one selected image and labelled thumbnails; the selected image keeps a fixed aspect ratio.",
  grid: "grid gap-[var(--space-4)] sm:grid-cols-2",
  heading: H2,
  body: BODY,
  cta: null,
  card: null,
};

const buyBox: Recipe = {
  surface: "surface",
  padding: SECTION_PADDING,
  layout:
    "One-column purchase panel: product name, price, variant and quantity controls, then a single primary action, shipping and returns. It never splits into a two-column checkout.",
  grid: "grid max-w-[var(--container-prose)] gap-[var(--space-5)]",
  heading: H2,
  body: BODY,
  cta: CTA,
  card: CARD,
};

const payment: Recipe = {
  surface: "background",
  padding: SECTION_PADDING,
  layout:
    "One column of contact and payment fields with visible labels, inline errors and one submit; the order summary stays in its own section.",
  grid: "grid max-w-[var(--container-prose)] gap-[var(--space-5)]",
  heading: H2,
  body: BODY,
  cta: CTA,
  card: null,
  form: FORM_CLASSES,
};

const summary: Recipe = {
  surface: "surface",
  padding: SECTION_PADDING,
  layout:
    "Sticky order summary card: line items, discount, total and the guarantee; it contains no navigation and no second action.",
  grid: CARD,
  heading: H3,
  body: BODY,
  cta: null,
  card: null,
};

const signup: Recipe = {
  surface: "background",
  padding: "py-[var(--space-9)]",
  layout:
    "One-ask waitlist statement: what is coming, who it is for, one email field with a visible label, a submit button and the privacy note.",
  grid: "flex max-w-[var(--container-prose)] flex-col gap-[var(--space-4)]",
  heading: H1,
  body: BODY,
  cta: CTA,
  card: null,
  form: FORM_CLASSES,
};

const heroForm: Recipe = {
  surface: "background",
  padding: "py-[var(--space-8)] sm:py-[var(--space-9)]",
  layout:
    "Hero with a live input: the promise on the left and one labelled field plus submit on the right, with the result appearing in place; the field is the hero.",
  grid: "grid items-center gap-[var(--space-7)] lg:grid-cols-2",
  heading: HERO_H1,
  body: BODY,
  cta: CTA,
  card: null,
  form: FORM_CLASSES,
};

const request: Recipe = {
  surface: "surface",
  padding: SECTION_PADDING,
  layout:
    "Request form: one labelled field for the integration name and one for a work email, a submit, and a sentence about what happens next.",
  grid: "flex max-w-[var(--container-prose)] flex-col gap-[var(--space-4)]",
  heading: H2,
  body: BODY,
  cta: CTA,
  card: null,
  form: FORM_CLASSES,
};

export function shellRecipe(pageType: string, name: string): Recipe | null {
  const n = normalize(name);

  if (pageType === "blog_post" || pageType === "changelog" || pageType === "careers") {
    if (n === "header" || n === "role header") return pageHeader;
  }

  if (pageType === "blog_post" && /hero visual/.test(n)) return visual;

  if (pageType === "waitlist" && /statement/.test(n)) return signup;

  if (pageType === "ai_landing" && /live input/.test(n)) return heroForm;

  if (pageType === "integrations" && /request/.test(n)) return request;

  if (pageType === "docs") {
    if (/(left nav|sidebar)/.test(n)) return sidebar;
    if (/(on this page|toc)/.test(n)) return toc;
  }

  if (pageType === "dashboard") {
    if (n.includes("sidebar")) return sidebar;
    if (/(kpi|metric)/.test(n)) return kpi;
    if (n.includes("chart")) return chart;
    if (n.includes("table")) return table;
  }

  if (pageType === "ecommerce_pdp") {
    if (n.includes("buy box")) return buyBox;
    if (n.includes("gallery")) return gallery;
  }

  if (pageType === "checkout") {
    if (n === "minimal header") return minimalHeader;
    if (/(contact|payment)/.test(n) && !n.includes("pay button")) return payment;
    if (/(order summary|summary)/.test(n)) return summary;
  }

  return null;
}
