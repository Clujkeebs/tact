/**
 * The Tact paid-ads plan, as code.
 *
 * One source of truth for the campaigns, budgets, copy and guardrails. The
 * export command turns this into Google Ads Editor CSVs, a Reddit setup
 * worksheet and UTM links; the decision command compares live metrics against
 * the same guardrails. Nothing here talks to an ad platform by itself: there are
 * no credentials in the repository, and the first launch is a documented manual
 * import (see ADS_PLAYBOOK.md).
 *
 * Budget discipline is the point. At $7–19/month, a paid signup that costs $100
 * does not clear a three-month payback on Pro (about 14 months at $7) or Builder
 * (about 5 months); only a CAC near $60 on Builder does. The plan therefore caps the whole test at $150, runs
 * two channels that can produce developer traffic, and stops rather than
 * "optimising" spend it cannot justify.
 */

export type AdChannel = "reddit" | "google_search";
export type KeywordMatch = "exact" | "phrase";

export interface AdsKeyword {
  text: string;
  match: KeywordMatch;
}

export interface AdsAdGroup {
  id: string;
  name: string;
  /** Share of the campaign budget this group may spend per day. */
  dailyBudgetUsd: number;
  maxCpcUsd: number;
  /** Public path on the production origin. Never an absolute URL. */
  landingPath: string;
  /** Reddit only: subreddit names without the `r/` prefix. */
  communities?: string[];
  /** Google only. */
  keywords?: AdsKeyword[];
  negatives: string[];
  /** Google responsive search ad: 5–15 items, each at most 30 characters. */
  headlines: string[];
  /** Google responsive search ad: 2–4 items, each at most 90 characters. */
  descriptions: string[];
  /** Reddit only: the ad's title and body. */
  redditTitle?: string;
  redditBody?: string;
  /** Google display path fragments, at most 15 characters each. */
  path1?: string;
  path2?: string;
  notes?: string;
}

export interface AdsCampaign {
  id: string;
  name: string;
  channel: AdChannel;
  objective: "traffic";
  dailyBudgetUsd: number;
  status: "draft" | "active" | "paused";
  adGroups: AdsAdGroup[];
  notes?: string;
}

export interface AdsGuardrails {
  /** Hard ceiling for all campaigns on any day. */
  maxDailySpendUsd: number;
  /** Hard ceiling for the test window. */
  maxMonthlySpendUsd: number;
  /** No bid in the plan may exceed this without review. */
  maxCpcUsd: number;
  /** A signup above this is losing money for a long time; pause at 2.5×. */
  targetCpaUsd: number;
  /** A paid account above this needs a long retention story to break even. */
  targetCacUsd: number;
  /** Months of gross revenue to repay acquisition. */
  paybackMonthsTarget: number;
  /** Do not judge a campaign before it has this much signal. */
  minClicksBeforeDecision: number;
  /** Spend with zero signups before a pause is justified. */
  pauseAfterSpendWithoutSignupUsd: number;
  /** Pause when CPA exceeds target × this multiple. */
  pauseCpaMultiple: number;
  /** Maximum budget increase per weekly review. */
  scalePercentPerWeek: number;
}

export interface AdsPlan {
  version: 1;
  origin: string;
  currency: "USD";
  monthlyBudgetUsd: number;
  dailyBudgetUsd: number;
  testDays: number;
  /** Google Ads language code, not a display name. */
  language: "en";
  /** Google Ads location names; each becomes a location-targeting row. */
  locations: string[];
  guardrails: AdsGuardrails;
  campaigns: AdsCampaign[];
}

/** The live production origin. Override with `--origin` for a preview test. */
export const PRODUCTION_ORIGIN = "https://tact-clujkeebs-projects.vercel.app";

/** Public pages that paid traffic may land on. Anything else is a typo. */
export const ADS_LANDING_PATHS = [
  "/",
  "/pricing",
  "/docs",
  "/font-pairing-generator",
  "/color-palette-generator",
  "/landing-page-audit",
] as const;

export const ADS_GUARDRAILS: AdsGuardrails = {
  // 14 days × $10 = $140, inside the $150 test ceiling. A higher daily cap
  // would let the test outspend its own budget (14 × $12 = $168).
  maxDailySpendUsd: 10,
  maxMonthlySpendUsd: 150,
  // Google bids are derived from the $20 CPA target and a 4.8% landing
  // conversion rate: $20 × 0.048 ≈ $0.96. Reddit can clear slightly higher.
  maxCpcUsd: 1.5,
  targetCpaUsd: 20,
  targetCacUsd: 60,
  paybackMonthsTarget: 3,
  minClicksBeforeDecision: 40,
  pauseAfterSpendWithoutSignupUsd: 60,
  pauseCpaMultiple: 2.5,
  scalePercentPerWeek: 25,
};

const GOOGLE_NEGATIVES = [
  "jobs",
  "job",
  "course",
  "tutorial",
  "pdf",
  "template",
  "internship",
  "salary",
  "meaning",
  "definition",
  "free download",
];

const HOME_HEADLINES = [
  "Design API for AI Agents",
  "Give Your Agent Taste",
  "MCP + REST, One Key",
  "50 Free Calls, No Card",
  "WCAG-Checked Design JSON",
];

const HOME_DESCRIPTIONS = [
  "Type, colour, copy, layout and CRO audits as structured JSON for coding agents.",
  "One MCP or REST key. Deterministic output, WCAG 2.2 checks, free cache hits.",
];

export const ADS_PLAN: AdsPlan = {
  version: 1,
  origin: PRODUCTION_ORIGIN,
  currency: "USD",
  monthlyBudgetUsd: 150,
  dailyBudgetUsd: 10,
  testDays: 14,
  language: "en",
  locations: ["United States"],
  guardrails: ADS_GUARDRAILS,
  campaigns: [
    {
      id: "reddit-launch",
      name: "Tact — Reddit developer launch",
      channel: "reddit",
      objective: "traffic",
      dailyBudgetUsd: 5,
      status: "draft",
      notes:
        "Reddit's minimum is $5/day. Community targeting reaches agent builders without job-title data; verify each community is ad-eligible before launch.",
      adGroups: [
        {
          id: "mcp-builders",
          name: "MCP builders",
          dailyBudgetUsd: 2.5,
          maxCpcUsd: 1.2,
          landingPath: "/",
          communities: ["mcp", "ClaudeAI", "ChatGPTCoding", "cursor", "AI_Agents"],
          negatives: ["jobs", "hiring", "course", "tutorial", "meme", "wallpaper"],
          headlines: [
            "Design API for AI Agents",
            "Give Your Agent Taste",
            "MCP + REST, One Key",
          ],
          descriptions: HOME_DESCRIPTIONS,
          redditTitle: "Your coding agent can build a page. Give it measured design decisions.",
          redditBody:
            "Tact is an API for coding agents: ranked font pairs, contrast-checked palettes, layout patterns and CRO audits as structured JSON. Deterministic, WCAG-checked, over MCP or REST. 50 free calls, no card.",
          notes: "The demo on the landing page is the ad. Do not promise a design agent that runs by itself.",
        },
        {
          id: "agent-devs",
          name: "Agent developers",
          dailyBudgetUsd: 2.5,
          maxCpcUsd: 1.2,
          landingPath: "/",
          communities: ["LocalLLaMA", "OpenAI", "LangChain", "SaaS", "webdev"],
          negatives: ["jobs", "hiring", "course", "tutorial", "meme", "crypto"],
          headlines: [
            "Design JSON for Agents",
            "Stop Re-Prompting for Taste",
            "50 Free Calls, No Card",
          ],
          descriptions: HOME_DESCRIPTIONS,
          redditTitle: "Stop prompting your agent for “make it look good”",
          redditBody:
            "Tact returns the design decision and the tokens to apply in one call: type scale, WCAG-checked palette, layout order and a scored CRO audit. Works over MCP or REST, cacheable, 50 free calls.",
          notes: "Category education, not a hard sell. The free tier is the offer.",
        },
      ],
    },
    {
      id: "google-search-launch",
      name: "Tact — high-intent search",
      channel: "google_search",
      objective: "traffic",
      dailyBudgetUsd: 5,
      status: "draft",
      notes:
        "Manual CPC, exact and phrase only. Bids are capped at $0.95 — $20 target CPA × 4.8% landing conversion — not at the market's $5+ B2B CPC. If the auction clears above that, the campaign correctly shows no delivery rather than buying a $100 signup.",
      adGroups: [
        {
          id: "design-api",
          name: "Design API",
          dailyBudgetUsd: 1.25,
          maxCpcUsd: 0.95,
          landingPath: "/",
          keywords: [
            { text: "design api for ai agents", match: "exact" },
            { text: "design api for ai agents", match: "phrase" },
            { text: "ai design api", match: "phrase" },
            { text: "design intelligence api", match: "exact" },
          ],
          negatives: GOOGLE_NEGATIVES,
          headlines: HOME_HEADLINES,
          descriptions: HOME_DESCRIPTIONS,
          path1: "design-api",
          path2: "for-agents",
        },
        {
          id: "mcp-design",
          name: "MCP design server",
          dailyBudgetUsd: 1.25,
          maxCpcUsd: 0.9,
          landingPath: "/docs",
          keywords: [
            { text: "mcp design server", match: "exact" },
            { text: "mcp ui design", match: "exact" },
            { text: "mcp server for design", match: "phrase" },
            { text: "design mcp server", match: "exact" },
          ],
          negatives: GOOGLE_NEGATIVES,
          headlines: [
            "MCP Design Server",
            "Design Tools for Agents",
            "One MCP Endpoint",
            "Structured Design JSON",
            "Docs and Live Examples",
          ],
          descriptions: [
            "A hosted MCP server for type, colour, copy, layout and CRO audits. No local install.",
            "One key, every tool, deterministic output. Read the schemas and run a call in the docs.",
          ],
          path1: "mcp",
          path2: "design-tools",
        },
        {
          id: "landing-audit",
          name: "Landing page audit",
          dailyBudgetUsd: 1.25,
          maxCpcUsd: 0.9,
          landingPath: "/landing-page-audit",
          keywords: [
            { text: "landing page audit api", match: "exact" },
            { text: "website conversion audit api", match: "exact" },
            { text: "cro audit api", match: "exact" },
            { text: "landing page audit tool", match: "phrase" },
          ],
          negatives: GOOGLE_NEGATIVES,
          headlines: [
            "Audit a Landing Page",
            "Deterministic CRO Audit",
            "Scored, Not Guessed",
            "Design API for Agents",
            "Free Audit Tool",
          ],
          descriptions: [
            "Deterministic checks scored across hierarchy, CTA, trust, clarity and mobile.",
            "Run a free audit in the browser, or call the API from your agent. 50 free calls.",
          ],
          path1: "audit",
          path2: "landing-page",
        },
        {
          id: "font-palette",
          name: "Font and palette APIs",
          dailyBudgetUsd: 1.25,
          maxCpcUsd: 0.85,
          landingPath: "/font-pairing-generator",
          keywords: [
            { text: "font pairing api", match: "exact" },
            { text: "color palette api", match: "exact" },
            { text: "wcag contrast api", match: "exact" },
            { text: "accessible color palette api", match: "exact" },
          ],
          negatives: GOOGLE_NEGATIVES,
          headlines: [
            "Font Pairing API",
            "Accessible Colour Palettes",
            "WCAG Contrast, Measured",
            "One Key, Every Tool",
            "50 Free Calls, No Card",
          ],
          descriptions: [
            "Ranked font pairings with a full type scale and a Tailwind config.",
            "Contrast-checked palettes with semantic roles and ready-to-paste tokens.",
          ],
          path1: "fonts",
          path2: "palettes",
        },
      ],
    },
  ],
};

export function campaignById(plan: AdsPlan, id: string): AdsCampaign | undefined {
  return plan.campaigns.find((campaign) => campaign.id === id);
}

export function utmMedium(channel: AdChannel): string {
  return channel === "reddit" ? "paid_social" : "cpc";
}

export function utmSource(channel: AdChannel): string {
  return channel === "reddit" ? "reddit" : "google";
}
