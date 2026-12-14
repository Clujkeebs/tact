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

export const DIRECTION_IDS = ["editorial", "kinetic", "product", "poster", "organic", "blueprint"] as const;
export type DirectionId = (typeof DIRECTION_IDS)[number];

export interface Feature {
  title: string;
  body: string;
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
  /** Short items reused by list-style sections (articles, roles, integrations…). */
  items: Feature[];
  closing: string;
}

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

export interface PageDoc {
  version: 1;
  kind: PageKind;
  brand: { name: string; tagline: string };
  style: PageStyle;
  sections: SectionId[];
  content: PageContent;
}

/** How many ranked looks one mood offers (`restyle.variant` 0-23): the same range as design_page's `variation`. */
export const LOOK_VARIANTS = 24;
