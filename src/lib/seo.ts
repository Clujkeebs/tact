import type { Metadata } from "next";
import { appUrl } from "./env";
import { PLANS, PLAN_ORDER } from "./plans";
import { X_HANDLE, X_URL } from "./support";

/**
 * One place for every page's search identity: title, description, canonical and
 * social card. Pages call `metadataFor` with an entry from this registry, so a
 * duplicate or missing description is a test failure rather than an oversight.
 */

export const SITE_NAME = "Tact";
export const SITE_TAGLINE = "Bring any model. Tact makes it your agent";
export const SITE_BYLINE = "Tact MCP by Cluj Keebs";
export const SITE_TITLE = "Tact MCP — bring any model, Tact makes it your agent";
export const SITE_DESCRIPTION =
  "One MCP server that coaches any coding agent: it learns your rules, reviews plans, keeps the thread, remembers mistakes and grades every page until it earns a B. From $7 a month.";

/** The product name as it appears in directories and the footer byline. */
export const SITE_PRODUCT_NAME = "Tact MCP";

/** Bumped when the marketing pages change; used by the sitemap. */
export const SITE_UPDATED = "2026-12-14";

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
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  pricing: {
    path: "/pricing",
    title: "Pricing — 50 free calls, then $7 a month",
    description:
      "Usage-based pricing for the Tact API: 50 free calls a month, Pro at $7 for 2,000 calls, Builder at $19 for 10,000 calls.",
  },
  docs: {
    path: "/docs",
    title: "API documentation — every tool, one key",
    description:
      "Every Tact tool, its input schema, its response shape and every error code, generated from the live definitions. REST and MCP with one bearer key.",
  },
  login: {
    path: "/login",
    title: "Sign in or create your account",
    description:
      "Create a Tact account with your email and a password, generate an API key and start with 50 free calls a month.",
    noindex: true,
  },
  blog: {
    path: "/blog",
    title: "Blog — design systems for AI agents",
    description:
      "Practical notes on giving coding agents a design system: MCP workflows, landing-page section order, hero copy and conversion audits.",
  },
  answers: {
    path: "/answers",
    title: "Answers: design, MCP and coding agent questions",
    description:
      "Short, direct answers to questions people ask about MCP servers, coding agents, design systems, accessible colour and landing page audits, each with steps.",
  },
  compare: {
    path: "/compare",
    title: "Compare: Tact and the alternatives, by category",
    description:
      "When to use a design coach over MCP and when a component library, a rules file, an AI website builder, a design system server or a designer is the better choice.",
  },
  terms: {
    path: "/terms",
    title: "Terms of service, billing and refunds",
    description:
      "The commercial terms for the Tact API: monthly plans, cancellation from the customer portal, refunds within 14 days, acceptable use and liability.",
  },
  privacy: {
    path: "/privacy",
    title: "Privacy, cookies and analytics consent",
    description:
      "What Tact stores, the three cookies it sets, first-touch campaign attribution, the four consent-gated product events it records and how to decline analytics.",
  },
  prompts: {
    path: "/prompts",
    title: "Prompts and reprompting for coding agents",
    description:
      "Guided workflow prompts that tell your coding agent which Tact tool to call, in what order, and when it is done — plus reprompts that turn an audit into the next fix.",
  },
  changelog: {
    path: "/changelog",
    title: "Changelog — what changed in Tact",
    description:
      "Every product change to the Tact API, newest first: new tools, prompts and reprompting, fixes and security updates. Also available as an RSS feed.",
  },
  templates: {
    path: "/templates",
    title: "Website templates in eight art directions, every one audited",
    description:
      "Landing pages, pricing, docs, dashboards and checkouts in eight art directions, each with its own layout, graphics and motion. All pass audit_page at grade A or B. Remix in Studio or with your agent.",
  },
  skills: {
    path: "/skills",
    title: "Agent skills library — 200+ playbooks for coding agents",
    description:
      "Design, copy, conversion, accessibility, SEO, launch and layout playbooks your coding agent can call over MCP, each with steps and a check it runs itself.",
  },
  studio: {
    path: "/studio",
    title: "Studio",
    description: "Edit a page while your agent edits it too, with a live preview.",
    noindex: true,
  },
  about: {
    path: "/about",
    title: "About Tact — design judgement as an API",
    description:
      "Why Tact exists, the principles behind it — decisions not suggestions, deterministic and measured, nothing invented — and how the site is designed by its own API.",
  },
  contact: {
    path: "/contact",
    title: "Contact Tact — support, sales and security",
    description:
      "Questions about the API, plans, partnerships or a security issue. Send a message and a person replies within two working days.",
  },
  security: {
    path: "/security",
    title: "Security — how Tact protects keys and data",
    description:
      "How Tact stores API keys and passwords, limits requests, fetches URLs safely and protects account data — and how to report a vulnerability.",
  },
  admin: {
    path: "/admin",
    title: "Operator",
    description: "Waitlist sign-ups and contact messages for this Tact deployment.",
    noindex: true,
  },
  dashboard: {
    path: "/dashboard",
    title: "Dashboard",
    description: "Your Tact plan, API key, quota and recent tool calls.",
    noindex: true,
  },
  status: {
    path: "/status",
    title: "Deployment status",
    description:
      "Live configuration for this Tact deployment: database, auth, billing, Claude, MCP and the remaining production setup steps.",
    noindex: true,
  },
} satisfies Record<string, PageSeo>;

export const SITEMAP_PAGE_KEYS = [
  "home",
  "pricing",
  "docs",
  "templates",
  "skills",
  "prompts",
  "changelog",
  "blog",
  "answers",
  "compare",
  "about",
  "contact",
  "security",
  "terms",
  "privacy",
] as const;

/* -------------------------------------------------------------------------- */
/* Crawlers                                                                   */
/* -------------------------------------------------------------------------- */

/** Private account surfaces, the API itself and the sign-in page. */
export const ROBOTS_DISALLOW = ["/dashboard", "/admin", "/studio", "/api/", "/login"];

/**
 * Search and AI crawlers that are named explicitly. A crawler that finds its own
 * group ignores the "*" group, so the named group repeats the same disallow
 * list: every public page (including the template library, the answers and
 * llms.txt) is open to them, and the account surfaces stay closed.
 */
export const NAMED_CRAWLERS = [
  // OpenAI: training, search index, user-triggered fetches.
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  // Anthropic.
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "anthropic-ai",
  // Perplexity.
  "PerplexityBot",
  "Perplexity-User",
  // Google, Bing, Apple and DuckDuckGo.
  "Google-Extended",
  "Googlebot",
  "Bingbot",
  "Applebot",
  "Applebot-Extended",
  "DuckAssistBot",
  // Others.
  "Amazonbot",
  "meta-externalagent",
  "CCBot",
  "MistralAI-User",
  "cohere-ai",
  "YouBot",
];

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
  const ogTitle = title.includes(SITE_NAME) ? title : `${title} · ${SITE_NAME}`;
  const image = { url: "/opengraph-image.png", width: 1200, height: 630, alt: `${SITE_NAME} — ${SITE_TAGLINE}` };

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
      site: `@${X_HANDLE}`,
      creator: `@${X_HANDLE}`,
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
    image: absoluteUrl("/opengraph-image.png"),
  };
}

export function websiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${absoluteUrl("/")}#website`,
    name: SITE_NAME,
    alternateName: SITE_PRODUCT_NAME,
    url: absoluteUrl("/"),
    description: SITE_DESCRIPTION,
    inLanguage: "en",
    publisher: { "@id": `${absoluteUrl("/")}#organization` },
  };
}

export function organizationSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${absoluteUrl("/")}#organization`,
    name: SITE_NAME,
    alternateName: [SITE_PRODUCT_NAME, SITE_BYLINE],
    url: absoluteUrl("/"),
    logo: absoluteUrl("/icon.svg"),
    image: absoluteUrl("/opengraph-image.png"),
    description: SITE_DESCRIPTION,
    sameAs: [X_URL, "https://github.com/clujkeebs/tact"],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      url: absoluteUrl("/contact"),
    },
  };
}

/**
 * One schema.org Offer per plan, read from `PLANS` so the structured data can
 * never quote a price the pricing page does not charge.
 */
export function planOffers() {
  return PLAN_ORDER.map((id) => {
    const plan = PLANS[id];
    return {
      "@type": "Offer",
      name: plan.name,
      description: `${plan.callsPerMonth.toLocaleString("en-US")} calls a month. ${plan.tagline}.`,
      price: String(plan.priceMonthly),
      priceCurrency: "USD",
      url: absoluteUrl("/pricing"),
      category: plan.priceMonthly === 0 ? "free" : "subscription",
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: String(plan.priceMonthly),
        priceCurrency: "USD",
        billingDuration: "P1M",
      },
    };
  });
}

/** The product as software: no ratings or reviews, because none are published. */
export function softwareApplicationSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": `${absoluteUrl("/")}#software`,
    name: SITE_PRODUCT_NAME,
    alternateName: SITE_NAME,
    description: SITE_DESCRIPTION,
    url: absoluteUrl("/"),
    applicationCategory: "DeveloperApplication",
    applicationSubCategory: "MCP server",
    operatingSystem: "Any (hosted, reached over HTTPS)",
    image: absoluteUrl("/opengraph-image.png"),
    softwareHelp: { "@type": "CreativeWork", url: absoluteUrl("/docs") },
    publisher: { "@id": `${absoluteUrl("/")}#organization` },
    offers: planOffers(),
  };
}

/** Product and offers for the pricing page. */
export function pricingSchema() {
  const prices = PLAN_ORDER.map((id) => PLANS[id].priceMonthly);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${absoluteUrl("/pricing")}#product`,
    name: SITE_PRODUCT_NAME,
    description: PAGE_SEO.pricing.description,
    url: absoluteUrl("/pricing"),
    image: absoluteUrl("/opengraph-image.png"),
    brand: { "@type": "Brand", name: SITE_NAME },
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "USD",
      lowPrice: String(Math.min(...prices)),
      highPrice: String(Math.max(...prices)),
      offerCount: prices.length,
      offers: planOffers(),
    },
  };
}

/**
 * FAQPage for questions that are visible on the page. Pass the same array the
 * page renders, so the markup and the structured data cannot drift apart.
 */
export function faqSchema(items: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

/** ItemList for a hub page, so each child page is named with its URL. */
export function itemListSchema(name: string, items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      url: absoluteUrl(item.path),
    })),
  };
}
