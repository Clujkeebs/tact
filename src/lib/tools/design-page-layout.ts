import { normalize } from "../text";

/**
 * Page-level composition for design_page.
 *
 * Section recipes style a band; this module decides where that band sits in the
 * page. Four page types need a real shell (docs, dashboard, checkout, PDP); the
 * rest are a single column. Keeping it separate stops the engine growing and
 * gives the placement rules one owner. The agent console is its own shell: a work
 * column, a products column and a command surface pinned to the bottom edge.
 */

export type PageLayout = "single_column" | "docs" | "dashboard" | "console" | "checkout" | "pdp";
export type Region = "header" | "nav" | "main" | "aside" | "footer";

const PAGE_LAYOUT_BY_TYPE: Partial<Record<string, PageLayout>> = {
  docs: "docs",
  dashboard: "dashboard",
  agent_console: "console",
  checkout: "checkout",
  ecommerce_pdp: "pdp",
};

export const REGIONS: Region[] = ["header", "nav", "main", "aside", "footer"];
const REGION_LABELS: Record<Region, string> = {
  header: "Page header",
  nav: "Navigation",
  main: "Main content",
  aside: "Supporting column",
  footer: "Footer",
};

const PAGE_WRAPPER =
  "min-h-screen bg-[var(--color-background)] text-[var(--color-text)] antialiased";

// Sticky is a placement concern, not a recipe concern: the docs nav/TOC and
// checkout summary become sticky at lg here. A sticky card inside a short
// section has no scroll range, so the section itself must own the position.
const PAGE_GRID: Record<PageLayout, string> = {
  single_column: "grid grid-cols-1",
  docs: "grid grid-cols-1 lg:grid-cols-[16rem_minmax(0,1fr)_14rem] lg:items-start",
  dashboard: "grid grid-cols-1 lg:grid-cols-[16rem_minmax(0,1fr)]",
  console: "grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start",
  checkout: "grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start",
  pdp: "grid grid-cols-1 lg:grid-cols-2 lg:items-start",
};

function layoutFor(pageType: string): PageLayout {
  return PAGE_LAYOUT_BY_TYPE[pageType] ?? "single_column";
}

export function placementFor(
  pageType: string,
  name: string,
): { region: Region; placement: string | null } {
  const n = normalize(name);
  switch (layoutFor(pageType)) {
    case "docs":
      if (/top bar/.test(n)) return { region: "header", placement: "lg:col-span-3" };
      if (/(left nav|sidebar)/.test(n)) {
        return { region: "nav", placement: "lg:col-start-1 lg:sticky lg:top-[var(--space-5)]" };
      }
      if (/(on this page|toc)/.test(n)) {
        return { region: "aside", placement: "lg:col-start-3 lg:sticky lg:top-[var(--space-5)]" };
      }
      return { region: "main", placement: "lg:col-start-2" };
    case "dashboard":
      if (n.includes("sidebar")) return { region: "nav", placement: "lg:col-start-1 lg:row-span-2" };
      if (n.includes("top bar")) return { region: "header", placement: "lg:col-start-2" };
      return { region: "main", placement: "lg:col-start-2" };
    case "console":
      // First in the DOM (and in tab order), last on screen: the command surface
      // stays pinned to the bottom edge across both columns.
      if (n.includes("command")) {
        return {
          region: "footer",
          placement: "sticky bottom-[var(--space-4)] z-10 order-last mx-[var(--space-4)] lg:col-span-2",
        };
      }
      if (/(products|entities|projects)/.test(n)) {
        return {
          region: "aside",
          placement: "lg:col-start-2 lg:row-start-1 lg:row-span-3 lg:sticky lg:top-[var(--space-5)]",
        };
      }
      if (/(settings|sheet|drawer)/.test(n)) {
        return { region: "aside", placement: "fixed inset-y-0 right-0 z-20 w-full max-w-md" };
      }
      return { region: "main", placement: "lg:col-start-1" };
    case "checkout":
      if (n.includes("header")) return { region: "header", placement: "lg:col-span-2" };
      if (/(order summary|summary)/.test(n)) {
        return {
          region: "aside",
          placement: "lg:col-start-2 lg:row-span-2 lg:sticky lg:top-[var(--space-5)]",
        };
      }
      return { region: "main", placement: "lg:col-start-1" };
    case "pdp":
      if (n.includes("breadcrumb")) return { region: "header", placement: "lg:col-span-2" };
      if (n.includes("gallery")) return { region: "main", placement: "lg:col-start-1" };
      if (n.includes("buy box")) return { region: "aside", placement: "lg:col-start-2" };
      return { region: "main", placement: "lg:col-span-2" };
    default:
      if (n.includes("footer")) return { region: "footer", placement: null };
      if (/(^nav|top bar|breadcrumb)/.test(n)) return { region: "nav", placement: null };
      if (n.includes("header")) return { region: "header", placement: null };
      return { region: "main", placement: null };
  }
}

export function composePage(pageType: string, sections: { order: number; region: Region }[]) {
  const layout = layoutFor(pageType);
  return {
    layout,
    wrapper: PAGE_WRAPPER,
    grid: PAGE_GRID[layout],
    regions: REGIONS.map((id) => ({
      id,
      label: REGION_LABELS[id],
      section_orders: sections
        .filter((section) => section.region === id)
        .map((section) => section.order),
    })).filter((region) => region.section_orders.length > 0),
  };
}
