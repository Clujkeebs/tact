import { normalize } from "../text";
import { NEUTRAL_KIT, type Kit } from "./design-kit";
import type { Recipe } from "./design-recipes";

/**
 * Content-page shells whose section names are ambiguous outside their page type:
 * a docs top bar is search, not a marketing header; an AI output panel is a result
 * card; an integration directory is a card grid with a detail drawer.
 */

const docsTopBar = (kit: Kit): Recipe => ({
  surface: "background",
  padding: "border-b border-[var(--color-hairline)] py-[var(--space-3)]",
  layout:
    "Documentation top bar: search with a keyboard shortcut, product switcher and a quiet sign-in link; it is not a marketing header and has no primary conversion action.",
  grid: "flex flex-wrap items-center gap-[var(--space-4)]",
  heading: kit.h3,
  body: kit.meta,
  cta: null,
  card: null,
});

const outputPanel = (kit: Kit): Recipe => ({
  surface: "surface",
  padding: kit.pad,
  layout:
    "Output panel: a titled result card with copy and regenerate actions, the exact JSON or text the demo produced, and a visible note that it is sample output.",
  grid: "grid grid-cols-1 gap-[var(--space-4)]",
  heading: kit.h3,
  body: kit.body,
  cta: null,
  card: kit.card,
});

const integrationGrid = (kit: Kit): Recipe => ({
  surface: "background",
  padding: kit.pad,
  layout:
    "Searchable directory grid: one card per integration with logo, category and a one-line outcome; cards are links, not marketing claims.",
  grid: "grid grid-cols-1 gap-[var(--space-5)] sm:grid-cols-2 lg:grid-cols-3",
  heading: kit.h2,
  body: kit.body,
  cta: null,
  card: kit.card,
});

const drawer = (kit: Kit): Recipe => ({
  surface: "surface",
  padding: kit.pad,
  layout:
    "Detail drawer: one integration's setup steps, auth requirements, limits and a copyable example; it opens beside the grid rather than replacing the page.",
  grid: "grid grid-cols-1 gap-[var(--space-4)]",
  heading: kit.h3,
  body: kit.body,
  cta: kit.cta,
  card: kit.card,
});

export function contentShell(pageType: string, name: string, kit: Kit = NEUTRAL_KIT): Recipe | null {
  const n = normalize(name);
  if (pageType === "docs" && /top bar/.test(n)) return docsTopBar(kit);
  if (pageType === "ai_landing" && /output panel/.test(n)) return outputPanel(kit);
  if (pageType === "integrations") {
    if (/detail drawer|drawer/.test(n)) return drawer(kit);
    if (/grid/.test(n)) return integrationGrid(kit);
  }
  return null;
}
