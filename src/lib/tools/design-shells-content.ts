import { normalize } from "../text";
import { BODY, CARD, CTA, H2, H3, SECTION_PADDING, SMALL, type Recipe } from "./design-recipes";

/**
 * Content-page shells whose section names are ambiguous outside their page type:
 * a docs top bar is search, not a marketing header; an AI output panel is a result
 * card; an integration directory is a card grid with a detail drawer.
 */

const docsTopBar: Recipe = {
  surface: "background",
  padding: "border-b border-[var(--color-border)] py-[var(--space-3)]",
  layout:
    "Documentation top bar: search with a keyboard shortcut, product switcher and a quiet sign-in link; it is not a marketing header and has no primary conversion action.",
  grid: "flex flex-wrap items-center gap-[var(--space-4)]",
  heading: H3,
  body: SMALL,
  cta: null,
  card: null,
};

const outputPanel: Recipe = {
  surface: "surface",
  padding: SECTION_PADDING,
  layout:
    "Output panel: a titled result card with copy and regenerate actions, the exact JSON or text the demo produced, and a visible note that it is sample output.",
  grid: "grid gap-[var(--space-4)]",
  heading: H3,
  body: BODY,
  cta: null,
  card: CARD,
};

const integrationGrid: Recipe = {
  surface: "background",
  padding: SECTION_PADDING,
  layout:
    "Searchable directory grid: one card per integration with logo, category and a one-line outcome; cards are links, not marketing claims.",
  grid: "grid gap-[var(--space-5)] sm:grid-cols-2 lg:grid-cols-3",
  heading: H2,
  body: BODY,
  cta: null,
  card: CARD,
};

const drawer: Recipe = {
  surface: "surface",
  padding: SECTION_PADDING,
  layout:
    "Detail drawer: one integration's setup steps, auth requirements, limits and a copyable example; it opens beside the grid rather than replacing the page.",
  grid: "grid gap-[var(--space-4)]",
  heading: H3,
  body: BODY,
  cta: CTA,
  card: CARD,
};

export function contentShell(pageType: string, name: string): Recipe | null {
  const n = normalize(name);
  if (pageType === "docs" && /top bar/.test(n)) return docsTopBar;
  if (pageType === "ai_landing" && /output panel/.test(n)) return outputPanel;
  if (pageType === "integrations") {
    if (/detail drawer|drawer/.test(n)) return drawer;
    if (/grid/.test(n)) return integrationGrid;
  }
  return null;
}
