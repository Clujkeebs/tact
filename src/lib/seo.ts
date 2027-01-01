import type { Metadata } from "next";
import { appUrl } from "./env";
import { PLANS, plansShown, TRIAL_DAYS, trialIsLive } from "./plans";
import { X_HANDLE, X_URL } from "./support";

/**
 * One place for every page's search identity: title, description, canonical and
 * social card. Pages call `metadataFor` with an entry from this registry, so a
 * duplicate or missing description is a test failure rather than an oversight.
 */

export const SITE_NAME = "Tact";
export const SITE_TAGLINE = "The manager for your AI agent";
export const SITE_BYLINE = "Tact MCP by Cluj Keebs";
export const SITE_TITLE = "Tact MCP: the manager for your AI agent";
export const SITE_DESCRIPTION =
  "Give your connected AI agent relevant rules, skills and past decisions. Tact helps it plan the work, check results and pick up where it left off.";

/** The product name as it appears in directories and the footer byline. */
export const SITE_PRODUCT_NAME = "Tact MCP";

/** Plan numbers in titles and descriptions are read from `PLANS`, never typed. */
const calls = (plan: keyof typeof PLANS) => PLANS[plan].callsPerMonth.toLocaleString("en-US");

export interface PageSeo {
  path: string;
  title: string;
  description: string;
  /** Utility pages stay out of the index. */
  noindex?: boolean;
  /**
   * The day this page's own content last changed, for the sitemap. Move it when
   * the words or data on the page change, not for a restyle or a deploy.
   */
  updated?: string;
}

export const PAGE_SEO = {
  home: {
    path: "/",
    updated: "2027-01-01",
    // "MCP" is in the title because people look for the product as "tact mcp"; "tact" alone is an everyday word.
    title: "Tact MCP: your AI stops making the same mistake twice",
    description: `Tact gives Claude Code, Cursor or any MCP client your rules and past lessons before each task, and keeps what went wrong after it. ${calls("free")} calls a month free.`,
  },
  pricing: {
    path: "/pricing",
    updated: "2026-12-22",
    title: trialIsLive()
      ? `Pricing: ${TRIAL_DAYS} days free, then $${PLANS.builder.priceMonthly} a month`
      : `Pricing: ${calls("free")} calls a month free, then $${PLANS.pro.priceMonthly} a month`,
    description: trialIsLive()
      ? `Every tool free for ${TRIAL_DAYS} days, no card. Then $${PLANS.builder.priceMonthly} a month for ${calls("builder")} calls, or stay on Free with ${calls("free")}. A run is one call.`
      : `Free: ${calls("free")} calls a month. Pro: $${PLANS.pro.priceMonthly} a month for ${calls("pro")} calls. Builder: $${PLANS.builder.priceMonthly} a month for ${calls("builder")} calls. A run is one call.`,
  },
  agents: {
    path: "/agents",
    updated: "2026-12-21",
    title: "Tact for agents: connect, call tools and check results",
    description: "Connect an MCP client to Tact, make a first call, check what was recorded and find the tool catalogue, evidence guide and reference files.",
  },
  demos: {
    path: "/demos",
    updated: "2026-12-22",
    title: "Try Tact tools: public demos without an account",
    description: "Try deterministic page checks, logo starters, type pairings, colours and social graphics. Inspect the result without signing in or connecting an AI agent.",
  },
  docs: {
    path: "/docs",
    updated: "2027-01-01",
    title: "Documentation: the loop, every tool, every error",
    description:
      "How to connect, the start and finish loop, and every Tact tool with its input schema, response shape, limits and error codes, generated from the live definitions.",
  },
  login: {
    path: "/login",
    title: "Sign in or create your account",
    description: `Sign in to Tact, or connect your AI agent in two clicks with no email and no password, and start with ${calls("free")} free calls a month.`,
    noindex: true,
  },
  blog: {
    path: "/blog",
    title: "Tact blog on prompts, coding agents and search",
    description:
      "Practical guides to prompt optimization, agent review, website design and search. Work through examples with Tact MCP and check the results yourself.",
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
      "When Tact is the right tool and when a component library, a rules file, an AI website builder, a design system server or a designer is the better choice.",
  },
  benchmark: {
    path: "/benchmark",
    title: "Benchmark: 20 tasks with and without Tact",
    description:
      "Does an agent repeat a mistake it was corrected on? The same 20 coding tasks with nothing, with Claude Code's own memory and with Tact, with time, tokens and losses.",
  },
  terms: {
    path: "/terms",
    updated: "2026-12-22",
    title: "Terms of service, billing and refunds",
    description:
      "The commercial terms for Tact: monthly plans, cancellation from the customer portal, refunds within 14 days, acceptable use and liability.",
  },
  privacy: {
    path: "/privacy",
    updated: "2026-12-22",
    title: "Privacy, cookies and analytics consent",
    description:
      "What Tact keeps for your account (memories, setup, run log, saved skills) and for how long, the cookies it sets, and how to decline analytics.",
  },
  prompts: {
    path: "/prompts",
    updated: "2026-12-22",
    title: "Free prompt optimizer and AI answer checker",
    description:
      "Type or dictate a prompt, check an AI answer for missed limits and copy a follow-up to fix it. Try the free optimizer in your browser without signing in.",
  },
  changelog: {
    path: "/changelog",
    title: "Changelog: what changed in Tact",
    description:
      "Every product change to Tact, newest first: new tools, prompts, fixes and security updates. Also available as an RSS feed.",
  },
  claudeMdChecker: {
    path: "/claude-md-checker",
    updated: "2026-12-23",
    title: "CLAUDE.md, AGENTS.md and Cursor rules checker",
    description:
      "Paste a CLAUDE.md, AGENTS.md or Cursor rule and get a graded list of what to fix: length, vague rules, conflicts, secrets, repeats. Runs in your browser.",
  },
  designSkills: {
    path: "/design-skills",
    updated: "2026-12-23",
    title: "14 design skills and tools for AI agents",
    description:
      "Design skills for Claude Code, Cursor and Codex, sorted by job: taste, a style to follow, parts and motion, and review. With install steps and licenses.",
  },
  referenceButtons: {
    path: "/references/mobile-button-size",
    updated: "2026-12-23",
    title: "Mobile button size on 36 real sites, measured",
    description:
      "58 main buttons and links measured at desktop and phone width on 36 real websites: how tall they are, how many miss 44px, and what changes on a phone.",
  },
  referenceHeadings: {
    path: "/references/heading-size-desktop-vs-mobile",
    updated: "2026-12-23",
    title: "Heading size: desktop vs mobile on 602 real sites",
    description:
      "The same heading measured at desktop and phone width on 602 real websites. The median drops from 40px to 32px. See the spread, the exceptions and a CSS rule.",
  },
  references: {
    path: "/references",
    title: "Design references from real websites and app screens",
    description:
      "Browse original design notes from real websites. Compare navigation and phone layouts, test a colour pair and prepare a design brief for your agent.",
  },
  redesign: {
    path: "/redesign",
    updated: "2026-12-22",
    title: "Compare three website designs and export DESIGN.md",
    description:
      "Preview three layouts with your own headline and call to action. Choose design references, compare tradeoffs and download a DESIGN.md for your AI agent.",
  },
  go: {
    path: "/go",
    updated: "2027-01-01",
    title: "Connect Tact and check your first MCP call",
    description:
      "Set up Claude Code, Codex or another compatible client, copy a first task and check for a recorded start. Use a manual handoff if your chat lacks MCP.",
  },
  skills: {
    path: "/skills",
    updated: "2026-12-22",
    title: "Skills library: playbooks for coding and page work",
    description:
      "Playbooks your AI agent can call over MCP for debugging, code, tests, review, git, ops, docs, design and copy, each with steps and a check. Save your own too.",
  },
  studio: {
    path: "/studio",
    title: "Studio",
    description: "Edit a page while your agent edits it too, with a live preview.",
    noindex: true,
  },
  about: {
    path: "/about",
    updated: "2026-12-20",
    title: "About Tact: why an AI agent needs a manager",
    description:
      "Why Tact exists, what it manages and what it leaves to your agent, the principles behind it, and how this site takes its fonts and colours from its own tools.",
  },
  contact: {
    path: "/contact",
    updated: "2026-12-22",
    title: "Contact Tact: support, sales and security",
    description:
      "Questions about your account, plans, partnerships or a security issue. Send a message and a person replies within two working days.",
  },
  security: {
    path: "/security",
    updated: "2026-12-14",
    title: "Security: how Tact protects keys and data",
    description:
      "How Tact stores API keys and passwords, keeps each account's memory and run log private, limits requests, fetches URLs safely, and how to report a vulnerability.",
  },
  admin: {
    path: "/admin",
    title: "Operator",
    description: "Private operator workspace for this deployment.",
    noindex: true,
  },
  invite: {
    path: "/invite",
    title: "A friend gave you Tact Pro",
    description: "Free days of Tact Pro from a friend, with no card. Your AI stops making the same mistake twice.",
    noindex: true,
  },
  dashboard: {
    path: "/dashboard",
    title: "Dashboard",
    description: "Your agent's setup, runs and lessons, with your plan, API key and quota.",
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
  "go",
  "redesign",
  "pricing",
  "docs",
  "agents",
  "demos",
  "references",
  "referenceButtons",
  "referenceHeadings",
  "skills",
  "prompts",
  "claudeMdChecker",
  "designSkills",
  "changelog",
  "blog",
  "answers",
  "compare",
  "benchmark",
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
 * list: every public page (including design references, the answers and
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
  /** With `noindex`: keep following links on the page. For public pages that stay open to people. */
  follow?: boolean;
  type?: "website" | "article";
  publishedTime?: string;
  modifiedTime?: string;
  keywords?: string[];
}

// New paths let link unfurlers fetch revised artwork without changing canonical page URLs.
function previewFor(path: string) {
  const card = (url: string, alt: string) => ({ url, width: 1200, height: 630, alt });
  switch (path) {
    case "/":
    case "/docs":
      return card("/share-home-v2.png", "From prompt to plan. Tact suggests reproducing a failure and tracing its cause before making a fix.");
    case "/prompts":
      return card("/share-prompts-v2.png", "Did it follow the brief? Tact flags a sample answer with two bullets instead of three and a line over the word limit.");
    case "/blog/resume-ai-coding-task-after-compaction":
      return card("/share-article-v2.png", "Resume after compaction. A sample checkpoint preserves guest checkout and leaves billing unchanged.");
    case "/redesign":
      return { url: "/design-directions.png", width: 1536, height: 864, alt: "The same headline in Tact’s Editorial, Index and Cinema website previews." };
    default:
      return card("/opengraph-image.png", `${SITE_NAME}. ${SITE_TAGLINE}.`);
  }
}

export function metadataFor(page: PageSeo, options: MetadataOptions = {}): Metadata {
  const title = options.title ?? page.title;
  const description = options.description ?? page.description;
  const path = options.path ?? page.path;
  const noindex = options.noindex ?? page.noindex ?? false;
  const ogTitle = title.includes(SITE_NAME) ? title : `${title} · ${SITE_NAME}`;
  const image = previewFor(path);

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
      images: [{ url: image.url, alt: image.alt }],
    },
    robots: noindex ? { index: false, follow: options.follow ?? false } : { index: true, follow: true },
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
    image: absoluteUrl(previewFor(input.path).url),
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
  return plansShown().map((id) => {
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
  const prices = plansShown().map((id) => PLANS[id].priceMonthly);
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
