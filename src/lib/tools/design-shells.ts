import { normalize } from "../text";
import { NEUTRAL_KIT, type Kit } from "./design-kit";
import { formClasses, heroRecipe, type Recipe } from "./design-recipes";

/**
 * Page-type-specific shells.
 *
 * A section name alone is ambiguous: "Header" is a site nav on a landing page and
 * an article title on a blog; "Sidebar" is a stable shell in an app but a marketing
 * nav elsewhere; a "Buy box" is one purchase column, not a two-column checkout.

 * Each shell is a function of the art direction's kit, and the screens of an app
 * use tight padding, not the padding of a marketing band.
 *
 * design_page asks this module first and only then falls back to the generic names.
 */

const APP_PADDING = "py-[var(--space-5)]";

/** Type only: a pricing page opens on what the price is, not on a picture. */
const pricingHero = (kit: Kit): Recipe => ({
  ...heroRecipe("headline", kit),
  layout: "Type only: the h1 says how pricing works in one line, then one sentence on what every plan includes. No image and no second action; the plans follow at once.",
  grid: "flex flex-col gap-[var(--space-4)]",
  heading: kit.h1,
  cta: null,
  parts: undefined,
});

const appTopBar = (kit: Kit): Recipe => ({
  surface: "background",
  padding: "border-b border-[var(--color-hairline)] py-[var(--space-3)]",
  layout: "App top bar: the page title on the left, search and one primary action on the right. It is not a marketing header.",
  grid: "flex flex-wrap items-center justify-between gap-[var(--space-3)]",
  heading: kit.h3,
  body: kit.meta,
  cta: kit.ctaSmall,
  card: null,
});

const pageHeader = (kit: Kit): Recipe => ({
  surface: "background",
  padding: "py-[var(--space-9)]",
  layout:
    "Page header: one H1, a short standfirst and a byline or update cadence; no site navigation and no competing action.",
  grid: "flex max-w-[var(--container-prose)] flex-col gap-[var(--space-4)]",
  heading: kit.h1,
  body: kit.body,
  cta: null,
  card: null,
});

const visual = (kit: Kit): Recipe => ({
  surface: "background",
  padding: "py-[var(--space-6)]",
  layout:
    "One full-width article image with a caption and credit; it signals quality without repeating the headline.",
  grid: "relative overflow-hidden rounded-[var(--radius-lg)]",
  heading: kit.label ?? kit.meta,
  body: kit.meta,
  cta: null,
  card: null,
  imagery: true,
});

const minimalHeader = (kit: Kit): Recipe => ({
  surface: "background",
  padding: "border-b border-[var(--color-hairline)] py-[var(--space-3)]",
  layout:
    "Minimal checkout header: wordmark and a secure-checkout label only; no navigation, no promotions, no competing action.",
  grid: "flex flex-wrap items-center justify-between gap-[var(--space-3)]",
  heading: kit.h3,
  body: kit.meta,
  cta: null,
  card: null,
});

const sidebar = (kit: Kit): Recipe => ({
  surface: "surface",
  // The docs placement makes this section sticky; the dashboard sidebar must
  // stay stretched across its two rows instead.
  padding: "border-r border-[var(--color-hairline)] p-[var(--space-5)]",
  layout:
    "Persistent vertical navigation, one group per task, the current page marked with the accent and aria-current; it scrolls independently of the content.",
  grid: "flex flex-col gap-[var(--space-2)]",
  heading: kit.h3,
  body: kit.meta,
  cta: null,
  card: null,
});

const toc = (kit: Kit): Recipe => ({
  surface: "background",
  padding: "py-[var(--space-5)]",
  layout:
    "On-page table of contents: one link per H2, the active section marked; it follows the reader without covering the text.",
  grid: "flex flex-col gap-[var(--space-2)] border-l border-[var(--color-hairline)] pl-[var(--space-4)]",
  heading: kit.label ?? kit.meta,
  body: kit.meta,
  cta: null,
  card: null,
});

const kpi = (kit: Kit): Recipe => ({
  surface: "background",
  padding: APP_PADDING,
  layout:
    "A row of three or four KPI cards: one number, one label, one change indicator; nothing that needs a chart to understand.",
  grid: "grid grid-cols-1 gap-[var(--space-5)] sm:grid-cols-2 lg:grid-cols-4",
  heading: kit.h3,
  body: kit.body,
  cta: null,
  card: kit.card,
});

const chart = (kit: Kit): Recipe => ({
  surface: "background",
  padding: APP_PADDING,
  layout:
    "One full-width chart card with a title, range control, legend and an accessible table fallback for the same data.",
  grid: "rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-elevated)] p-[var(--space-5)]",
  heading: kit.h3,
  body: kit.body,
  cta: null,
  card: null,
});

const table = (kit: Kit): Recipe => ({
  surface: "background",
  padding: APP_PADDING,
  layout:
    "A sortable detail table with a sticky header, right-aligned numbers and a row action; it scrolls horizontally rather than crushing columns.",
  grid: "overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border)]",
  heading: kit.h2,
  body: kit.body,
  cta: null,
  card: null,
});

const gallery = (kit: Kit): Recipe => ({
  surface: "background",
  padding: kit.pad,
  layout:
    "Two-by-two product gallery with one selected image and labelled thumbnails; the selected image keeps a fixed aspect ratio.",
  grid: "grid grid-cols-1 gap-[var(--space-4)] sm:grid-cols-2",
  heading: kit.h2,
  body: kit.body,
  cta: null,
  card: null,
});

const buyBox = (kit: Kit): Recipe => ({
  surface: "background",
  padding: kit.pad,
  layout:
    "One-column purchase panel: the product name (the page's h1), price, variant and quantity controls, then a single primary action, shipping and returns. It never splits into a two-column checkout.",
  grid: "grid grid-cols-1 max-w-[var(--container-prose)] gap-[var(--space-5)]",
  heading: kit.h1,
  body: kit.body,
  cta: kit.cta,
  card: "flex flex-col gap-[var(--space-3)] border-t border-[var(--color-hairline)] pt-[var(--space-4)]",
});

const payment = (kit: Kit): Recipe => ({
  surface: "background",
  padding: kit.pad,
  layout:
    "One column of contact and payment fields with visible labels, inline errors and one submit; the order summary stays in its own section.",
  grid: "grid grid-cols-1 max-w-[var(--container-prose)] gap-[var(--space-5)]",
  heading: kit.h2,
  body: kit.body,
  cta: kit.cta,
  card: null,
  form: formClasses(kit, "stacked"),
});

const summary = (kit: Kit): Recipe => ({
  surface: "surface",
  padding: kit.pad,
  layout:
    "Sticky order summary card: line items, discount, total and the guarantee; it contains no navigation and no second action.",
  grid: kit.card,
  heading: kit.h3,
  body: kit.body,
  cta: null,
  card: null,
});

const signup = (kit: Kit): Recipe => ({
  surface: "background",
  padding: "py-[var(--space-9)]",
  layout:
    "One-ask waitlist statement: what is coming, who it is for, one email field with a visible label, a submit button and the privacy note.",
  grid: "flex max-w-[var(--container-prose)] flex-col gap-[var(--space-4)]",
  heading: kit.h1,
  body: kit.body,
  cta: kit.cta,
  card: null,
  form: formClasses(kit, "stacked"),
});

const heroForm = (kit: Kit): Recipe => ({
  surface: "background",
  padding: "py-[var(--space-8)] sm:py-[var(--space-9)]",
  layout:
    "Hero with a live input: the promise on the left and one labelled field plus submit on the right, with the result appearing in place; the field is the hero.",
  grid: "grid grid-cols-1 items-center gap-[var(--space-7)] lg:grid-cols-2",
  heading: kit.display,
  body: kit.body,
  cta: kit.cta,
  card: null,
  form: formClasses(kit, "stacked"),
});

const request = (kit: Kit): Recipe => ({
  surface: "surface",
  padding: kit.pad,
  layout:
    "Request form: one labelled field for the integration name and one for a work email, a submit, and a sentence about what happens next.",
  grid: "flex max-w-[var(--container-prose)] flex-col gap-[var(--space-4)]",
  heading: kit.h2,
  body: kit.body,
  cta: kit.cta,
  card: null,
  form: formClasses(kit, "stacked"),
});

export function shellRecipe(pageType: string, name: string, kit: Kit = NEUTRAL_KIT): Recipe | null {
  const n = normalize(name);

  if (pageType === "blog_post" || pageType === "changelog" || pageType === "careers") {
    if (n === "header" || n === "role header") return pageHeader(kit);
  }

  if (pageType === "blog_post" && /hero visual/.test(n)) return visual(kit);

  if (pageType === "pricing" && /hero/.test(n)) return pricingHero(kit);

  if (pageType === "waitlist" && /statement/.test(n)) return signup(kit);

  if (pageType === "ai_landing" && /live input/.test(n)) return heroForm(kit);

  if (pageType === "integrations" && /request/.test(n)) return request(kit);

  if (pageType === "docs") {
    if (/(left nav|sidebar)/.test(n)) return sidebar(kit);
    if (/(on this page|toc)/.test(n)) return toc(kit);
  }

  if (pageType === "dashboard") {
    if (n.includes("sidebar")) return sidebar(kit);
    if (n.includes("top bar")) return appTopBar(kit);
    if (/(kpi|metric)/.test(n)) return kpi(kit);
    if (n.includes("chart")) return chart(kit);
    if (n.includes("table")) return table(kit);
  }

  if (pageType === "ecommerce_pdp") {
    if (n.includes("buy box")) return buyBox(kit);
    if (n.includes("gallery")) return gallery(kit);
  }

  if (pageType === "checkout") {
    if (n === "minimal header") return minimalHeader(kit);
    if (/(contact|payment)/.test(n) && !n.includes("pay button")) return payment(kit);
    if (/(order summary|summary)/.test(n)) return summary(kit);
  }

  return null;
}
