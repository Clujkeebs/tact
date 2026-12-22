/**
 * The page document behind every template, Studio project and remix.
 *
 * One JSON shape describes a whole page: what kind of page it is, the brand,
 * the design tokens and the content of each section. `renderPage` turns it into
 * a self-contained HTML document, so the same object can be browsed in the
 * library, edited in Studio by a person and by their agent at once, exported,
 * or produced from someone's existing site by a remix.
 */

export const PAGE_KINDS = [
  "saas_landing",
  "ai_landing",
  "pricing",
  "waitlist",
  "features",
  "about",
  "portfolio",
  "ecommerce_pdp",
  "blog",
  "docs",
  "changelog",
  "careers",
  "integrations",
  "dashboard",
  "checkout",
  "thank_you",
] as const;
export type PageKind = (typeof PAGE_KINDS)[number];

export const SECTION_IDS = [
  "nav",
  "hero",
  "hero_split",
  "hero_form",
  "pills",
  "features",
  "steps",
  "visual",
  "pricing",
  "compare",
  "quote",
  "faq",
  "cta",
  "cases",
  "values",
  "product",
  "articles",
  "docs",
  "timeline",
  "roles",
  "directory",
  "dashboard",
  "checkout",
  "next_steps",
  "footer",
] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export const DIRECTION_IDS = ["cinematic", "atelier", "editorial", "kinetic", "product", "poster", "organic", "blueprint"] as const;
export type DirectionId = (typeof DIRECTION_IDS)[number];

export interface Feature {
  title: string;
  body: string;
  /** When an article or an update came out, as the page prints it: "3 June". Lists without dates show none. */
  date?: string;
}

export interface Tier {
  name: string;
  price: string;
  period: string;
  blurb: string;
  features: string[];
  highlight?: boolean;
}

export interface PageContent {
  eyebrow: string;
  headline: string;
  subhead: string;
  cta: string;
  ctaSecondary: string;
  /** A risk reducer under the main action, e.g. "No card required". */
  reassurance: string;
  features: Feature[];
  steps: Feature[];
  faqs: { q: string; a: string }[];
  tiers: Tier[];
  /** Product name and price for commerce pages. */
  product: { name: string; price: string; detail: string };
  /**
   * The page's own list, drawn by whichever list section the page has: kinds of
   * work on a portfolio, articles on a blog, updates on a changelog, open roles
   * on a careers page, and otherwise what the business offers (its menu, its
   * services, the tools it connects to).
   */
  items: Feature[];
  closing: string;
  /** A real customer's words. The quote section shows only when one is given: a library page never shows a made-up or placeholder quote. */
  quote?: { text: string; name: string };
  /**
   * Section headings in the subject's own words ("On the menu", "How a visit
   * works"). Optional: a page without them gets plain headings, never filler.
   */
  labels?: Partial<Record<LabelId, string>>;
  /**
   * True when the subject is software, so the page may draw a product screen.
   * Unset, the page decides from its own words; a page with nothing of the kind
   * to show leads with its photograph or its type.
   */
  screen?: boolean;
}

/** The section headings a page can name for itself. */
export const LABEL_IDS = ["features", "steps", "faq", "pricing", "items", "work", "articles", "updates", "roles", "values"] as const;
export type LabelId = (typeof LABEL_IDS)[number];

export interface PageStyle {
  scheme: "light" | "dark";
  roles: {
    background: string;
    surface: string;
    border: string;
    text: string;
    textMuted: string;
    accent: string;
    accentText: string;
    secondary: string;
  };
  paletteName: string;
  fonts: { heading: string; body: string; headingStack: string; bodyStack: string; googleFontsUrl: string };
  radius: "sharp" | "soft" | "round";
  /** The art direction: composition, graphics and motion. Older documents without one get a direction from their corners. */
  direction?: DirectionId;
}

/**
 * A photograph slot. `src` is an https URL or a root-relative path; without one
 * the page shows generated artwork in its place. `prompt` is the brief an image
 * model (or a photographer) needs to make the picture, so an agent with an
 * image tool can generate it and set `src`.
 */
export interface PageImage {
  src?: string;
  alt: string;
  prompt?: string;
  credit?: string;
}

export const IMAGE_SLOTS = ["hero", "detail"] as const;
export type ImageSlot = (typeof IMAGE_SLOTS)[number];

export interface PageDoc {
  version: 1;
  kind: PageKind;
  /**
   * `seed` gives the page its own wordmark setting and its own arrangement
   * of the shared sections. Templates carry one; a page without it sets its
   * name from the name itself and keeps the standard arrangement. A page has
   * no logo: the brand is the name in type.
   */
  brand: { name: string; tagline: string; seed?: string };
  style: PageStyle;
  sections: SectionId[];
  content: PageContent;
  /** Photography. `hero` is a wide landscape picture, `detail` a portrait close-up. */
  images?: Partial<Record<ImageSlot, PageImage>>;
}

/** How many ranked looks one mood offers (`restyle.variant` 0-23): the same range as design_page's `variation`. */
export const LOOK_VARIANTS = 24;
