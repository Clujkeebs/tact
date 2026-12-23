import type { Feature } from "./types";

/**
 * What a content pack carries beyond its landing copy, so every page kind
 * belongs to the pack's subject: a restaurant's "docs" page is what to know
 * before you visit, its "changelog" is what is on this season, and its prices
 * are per person and never per month.
 *
 * Rules for this copy: plain words, no customer names, no results, no counts of
 * users or ratings. The house brand is always written in full, so a template
 * can swap in its own name.
 */

export type HeadKind = "pricing" | "features" | "about" | "portfolio" | "blog" | "changelog" | "careers" | "integrations" | "docs" | "dashboard" | "thank_you" | "waitlist";

export interface PackExtra {
  /** What each tier's price is per: "/month", "per person", or "" for a one-off price. */
  periods: [string, string, string];
  /** The step a thank-you page starts from: 1 when the first step is the sign-up the visitor has just done. */
  after: 0 | 1;
  /** Headline and subhead for each page kind that is not the landing page. */
  heads: Record<HeadKind, [headline: string, subhead: string]>;
  /** Portfolio: kinds of work, never named clients or results. */
  work: Feature[];
  /** Blog: articles the business could really write. */
  articles: Feature[];
  /** Changelog or news, newest first. */
  updates: Feature[];
  /** Open roles: the job, then hours and place. */
  roles: Feature[];
}

export const f = (title: string, body: string): Feature => ({ title, body });

type Head = [headline: string, subhead: string];

export function extra(
  periods: [string, string, string],
  after: 0 | 1,
  heads: [pricing: Head, features: Head, about: Head, portfolio: Head, blog: Head, changelog: Head, careers: Head, integrations: Head, docs: Head, dashboard: Head, thankYou: Head, waitlist: Head],
  work: Feature[],
  articles: Feature[],
  updates: Feature[],
  roles: Feature[],
): PackExtra {
  const [hPricing, hFeatures, hAbout, hPortfolio, hBlog, hChangelog, hCareers, hIntegrations, hDocs, hDashboard, hThanks, hWaitlist] = heads;
  return {
    periods,
    after,
    heads: {
      pricing: hPricing,
      features: hFeatures,
      about: hAbout,
      portfolio: hPortfolio,
      blog: hBlog,
      changelog: hChangelog,
      careers: hCareers,
      integrations: hIntegrations,
      docs: hDocs,
      dashboard: hDashboard,
      thank_you: hThanks,
      waitlist: hWaitlist,
    },
    work,
    articles,
    updates,
    roles,
  };
}
