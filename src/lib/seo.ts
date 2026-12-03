import type { Metadata } from "next";
import { appUrl } from "./env";

/**
 * One place for every page's search identity: title, description, canonical and
 * social card. Pages call `metadataFor` with an entry from this registry, so a
 * duplicate or missing description is a test failure rather than an oversight.
 */

export const SITE_NAME = "Taste";
export const SITE_TAGLINE = "Design & conversion intelligence for AI agents";
export const SITE_DESCRIPTION =
  "Taste is the design and conversion intelligence API for coding agents. The tools return structured JSON for type, colour, copy, imagery, layout and CRO audits — WCAG-checked and cacheable.";

/** Bumped when the marketing pages change; used by the sitemap. */
export const SITE_UPDATED = "2026-12-02";

export interface PageSeo {
  path: string;
  title: string;
  description: string;
  /** Utility pages stay out of the index. */
  noindex?: boolean;
}

export const PAGE_SEO = {
  home: {
    path: "/",
    title: "Design & conversion intelligence for AI agents",
    description: SITE_DESCRIPTION,
  },
  pricing: {
    path: "/pricing",
    title: "Pricing — 50 free calls, then $9 a month",
    description:
      "Usage-based pricing for the Taste API: 50 free calls a month, Pro at $9 for 2,000 calls, Builder at $29 for 10,000 calls.",
  },
  docs: {
    path: "/docs",
    title: "API documentation — every tool, one key",
    description:
      "Every Taste tool, its input schema, its response shape and every error code, generated from the live definitions. REST and MCP with one bearer key.",
  },
  login: {
    path: "/login",
    title: "Sign in or create your account",
    description:
      "Create a Taste account, generate an API key and start with 50 free calls a month. Email one-time code, no password to remember.",
    noindex: true,
  },
  blog: {
    path: "/blog",
    title: "Blog — design systems for AI agents",
    description:
      "Practical notes on giving coding agents a design system: MCP workflows, landing-page section order, hero copy and conversion audits.",
  },
  privacy: {
    path: "/privacy",
    title: "Privacy, cookies and analytics consent",
    description:
      "What Taste stores, the two cookies it sets, the four consent-gated product events it records and how to decline analytics.",
  },
  dashboard: {
    path: "/dashboard",
    title: "Dashboard",
    description: "Your Taste plan, API key, quota and recent tool calls.",
    noindex: true,
  },
  status: {
    path: "/status",
    title: "Deployment status",
    description:
      "Live configuration for this Taste deployment: database, auth, billing, Claude, MCP and the remaining production setup steps.",
    noindex: true,
  },
} satisfies Record<string, PageSeo>;

export const SITEMAP_PAGE_KEYS = ["home", "pricing", "docs", "blog", "privacy"] as const;

export function absoluteUrl(path: string): string {
  const base = appUrl().replace(/\/$/, "");
  if (!path || path === "/") return `${base}/`;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

interface MetadataOptions {
  /** Override for generated pages whose title is not in the registry. */
  title?: string;
  description?: string;
  path?: string;
  noindex?: boolean;
  type?: "website" | "article";
  publishedTime?: string;
  modifiedTime?: string;
  keywords?: string[];
}

export function metadataFor(page: PageSeo, options: MetadataOptions = {}): Metadata {
  const title = options.title ?? page.title;
  const description = options.description ?? page.description;
  const path = options.path ?? page.path;
  const noindex = options.noindex ?? page.noindex ?? false;
  const ogTitle = `${title} · ${SITE_NAME}`;
  const image = { url: "/opengraph-image", width: 1200, height: 630, alt: `${SITE_NAME} — ${SITE_TAGLINE}` };

  const openGraph: NonNullable<Metadata["openGraph"]> = {
    title: ogTitle,
    description,
    url: absoluteUrl(path),
    siteName: SITE_NAME,
    locale: "en_US",
    images: [image],
    ...(options.type === "article"
      ? {
          type: "article" as const,
          publishedTime: options.publishedTime,
          modifiedTime: options.modifiedTime ?? options.publishedTime,
          authors: [SITE_NAME],
        }
      : { type: "website" as const }),
  };

  return {
    title,
    description,
    ...(options.keywords ? { keywords: options.keywords } : {}),
    alternates: { canonical: path },
    openGraph,
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description,
      images: [image.url],
    },
    robots: noindex ? { index: false, follow: false } : { index: true, follow: true },
  };
}

/* -------------------------------------------------------------------------- */
/* Structured data                                                            */
/* -------------------------------------------------------------------------- */

export interface Crumb {
  name: string;
  path: string;
}

export function breadcrumbs(items: Crumb[]): Crumb[] {
  return [{ name: "Home", path: "/" }, ...items];
}

/** Schema.org BreadcrumbList, with absolute item URLs as Google expects. */
export function breadcrumbSchema(items: Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: breadcrumbs(items).map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function articleSchema(input: {
  title: string;
  description: string;
  path: string;
  date: string;
  updated?: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: input.title,
    description: input.description,
    datePublished: input.date,
    dateModified: input.updated ?? input.date,
    mainEntityOfPage: { "@type": "WebPage", "@id": absoluteUrl(input.path) },
    author: { "@type": "Organization", name: SITE_NAME, url: absoluteUrl("/") },
    publisher: { "@type": "Organization", name: SITE_NAME, url: absoluteUrl("/") },
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: absoluteUrl("/") },
    image: absoluteUrl("/opengraph-image"),
  };
}

export function websiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: absoluteUrl("/"),
    description: SITE_DESCRIPTION,
  };
}
