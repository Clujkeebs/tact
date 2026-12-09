import type { AdsAdGroup, AdsCampaign, AdsPlan } from "./plan";
import { ADS_LANDING_PATHS, ADS_PLAN } from "./plan";

/**
 * Plan validation and ad-copy policy.
 *
 * These checks run before an export is written, so a headline that Google will
 * reject — or a claim that would fail review — is a test failure, not a wasted
 * launch. The rules are deliberately conservative: Google's editorial policy is
 * the floor, not the ceiling.
 */

/** Phrases that promise an outcome a deterministic API cannot guarantee. */
const BANNED_CLAIMS: { pattern: RegExp; reason: string }[] = [
  { pattern: /\bbest\b/i, reason: "superlative" },
  { pattern: /\bguarantee(d|s)?\b/i, reason: "guarantee" },
  { pattern: /\b#1\b/, reason: "superlative" },
  { pattern: /\bnumber one\b/i, reason: "superlative" },
  { pattern: /\bworld'?s\b/i, reason: "superlative" },
  { pattern: /\bleading\b/i, reason: "superlative" },
  { pattern: /\btop[- ]rated\b/i, reason: "superlative" },
  { pattern: /\b100%\b/, reason: "absolute claim" },
  { pattern: /\binstantly\b/i, reason: "unsupportable speed claim" },
  { pattern: /\bmiracle\b/i, reason: "unsupportable claim" },
  { pattern: /\brisk[- ]free\b/i, reason: "unsupportable claim" },
  { pattern: /\bfree forever\b/i, reason: "claim not in the plan terms" },
];

/** Competitor and partner names must not appear in ad copy or keywords. */
const TRADEMARKS = [
  "figma",
  "openai",
  "anthropic",
  "claude",
  "cursor",
  "supabase",
  "stripe",
  "vercel",
  "google",
  "reddit",
];

const ALLOWED_ACRONYMS = new Set([
  "API",
  "CRO",
  "CSV",
  "JSON",
  "MCP",
  "REST",
  "UTM",
  "WCAG",
  "AI",
  "CTA",
  "SEO",
]);

export interface PolicyFinding {
  where: string;
  text: string;
  reason: string;
}

function policyFindingsFor(where: string, text: string): PolicyFinding[] {
  const findings: PolicyFinding[] = [];
  if (!text.trim()) return [{ where, text, reason: "empty" }];
  for (const rule of BANNED_CLAIMS) {
    if (rule.pattern.test(text)) findings.push({ where, text, reason: rule.reason });
  }
  for (const name of TRADEMARKS) {
    if (new RegExp(`\\b${name}\\b`, "i").test(text)) {
      findings.push({ where, text, reason: `competitor or partner name: ${name}` });
    }
  }
  const caps = text.match(/\b[A-Z]{3,}\b/g) ?? [];
  for (const word of caps) {
    if (!ALLOWED_ACRONYMS.has(word)) {
      findings.push({ where, text, reason: `all-caps word: ${word}` });
    }
  }
  return findings;
}

function googleCopyIssues(where: string, group: AdsAdGroup): string[] {
  const issues: string[] = [];
  if (group.headlines.length < 5 || group.headlines.length > 15) {
    issues.push(`${where}: Google needs 5–15 headlines for a responsive search ad (has ${group.headlines.length}).`);
  }
  for (const headline of group.headlines) {
    if (headline.length > 30) {
      issues.push(`${where}: headline is ${headline.length} characters (max 30): "${headline}"`);
    }
  }
  if (group.descriptions.length < 2 || group.descriptions.length > 4) {
    issues.push(`${where}: Google needs 2–4 descriptions (has ${group.descriptions.length}).`);
  }
  for (const description of group.descriptions) {
    if (description.length > 90) {
      issues.push(
        `${where}: description is ${description.length} characters (max 90): "${description}"`,
      );
    }
  }
  for (const [label, value] of [
    ["path1", group.path1],
    ["path2", group.path2],
  ] as const) {
    if (value && value.length > 15) {
      issues.push(`${where}: ${label} is ${value.length} characters (max 15).`);
    }
  }
  if (!group.keywords || group.keywords.length === 0) {
    issues.push(`${where}: Google ad group has no keywords.`);
  }
  return issues;
}

function redditCopyIssues(where: string, group: AdsAdGroup): string[] {
  const issues: string[] = [];
  if (!group.communities || group.communities.length === 0) {
    issues.push(`${where}: Reddit ad group has no communities.`);
  }
  if (!group.redditTitle) issues.push(`${where}: Reddit ad is missing a title.`);
  if (!group.redditBody) issues.push(`${where}: Reddit ad is missing a body.`);
  if (group.redditTitle && group.redditTitle.length > 300) {
    issues.push(`${where}: Reddit title is ${group.redditTitle.length} characters (max 300).`);
  }
  if (group.redditBody && group.redditBody.length > 500) {
    issues.push(`${where}: Reddit body is ${group.redditBody.length} characters (max 500).`);
  }
  return issues;
}

function budgetIssues(campaign: AdsCampaign): string[] {
  const issues: string[] = [];
  const groups = campaign.adGroups.reduce((sum, group) => sum + group.dailyBudgetUsd, 0);
  if (groups > campaign.dailyBudgetUsd + 0.001) {
    issues.push(
      `${campaign.id}: ad-group budgets total $${groups.toFixed(2)}/day, above the campaign's $${campaign.dailyBudgetUsd.toFixed(2)}.`,
    );
  }
  for (const group of campaign.adGroups) {
    if (group.dailyBudgetUsd < 1) {
      issues.push(`${group.id}: daily budget is below $1.`);
    }
    if (group.maxCpcUsd <= 0) issues.push(`${group.id}: max CPC must be positive.`);
  }
  return issues;
}

/** Everything that must be true before an export is written. */
export function validatePlan(plan: AdsPlan): string[] {
  const issues: string[] = [];

  let origin: URL | null = null;
  try {
    origin = new URL(plan.origin);
  } catch {
    issues.push(`origin is not a URL: ${plan.origin}`);
  }
  if (origin && origin.protocol !== "https:") issues.push("origin must be HTTPS.");

  if (plan.guardrails.maxDailySpendUsd > plan.monthlyBudgetUsd) {
    issues.push("guardrail maxDailySpendUsd exceeds the monthly budget.");
  }
  if (plan.dailyBudgetUsd > plan.guardrails.maxDailySpendUsd) {
    issues.push("plan daily budget exceeds the daily guardrail.");
  }
  if (plan.monthlyBudgetUsd > plan.guardrails.maxMonthlySpendUsd) {
    issues.push("plan monthly budget exceeds the monthly guardrail.");
  }
  if (plan.testDays < 7 || plan.testDays > 30) {
    issues.push("testDays must be between 7 and 30.");
  }
  // A daily cap that multiplies past the monthly ceiling is not a guardrail.
  if (plan.guardrails.maxDailySpendUsd * plan.testDays > plan.guardrails.maxMonthlySpendUsd + 0.001) {
    issues.push(
      `guardrail ${plan.testDays} days × $${plan.guardrails.maxDailySpendUsd}/day = $${plan.guardrails.maxDailySpendUsd * plan.testDays}, above the $${plan.guardrails.maxMonthlySpendUsd} monthly ceiling.`,
    );
  }
  if (plan.dailyBudgetUsd * plan.testDays > plan.monthlyBudgetUsd + 0.001) {
    issues.push(
      `plan ${plan.testDays} days × $${plan.dailyBudgetUsd}/day = $${plan.dailyBudgetUsd * plan.testDays}, above the $${plan.monthlyBudgetUsd} test budget.`,
    );
  }
  if (!plan.language || !/^[a-z]{2}$/.test(plan.language)) {
    issues.push("language must be a two-letter Google Ads language code.");
  }
  if (plan.locations.length === 0) issues.push("locations must name at least one Google Ads location.");

  const campaignDaily = plan.campaigns.reduce((sum, campaign) => sum + campaign.dailyBudgetUsd, 0);
  if (campaignDaily > plan.dailyBudgetUsd + 0.001) {
    issues.push(
      `campaign budgets total $${campaignDaily.toFixed(2)}/day, above the plan's $${plan.dailyBudgetUsd.toFixed(2)}.`,
    );
  }

  const seen = new Set<string>();
  for (const campaign of plan.campaigns) {
    if (seen.has(campaign.id)) issues.push(`duplicate campaign id: ${campaign.id}`);
    seen.add(campaign.id);
    issues.push(...budgetIssues(campaign));

    if (campaign.channel === "reddit" && campaign.dailyBudgetUsd < 5) {
      issues.push(`${campaign.id}: Reddit campaigns need at least $5/day (has $${campaign.dailyBudgetUsd}).`);
    }
    if (campaign.adGroups.length === 0) issues.push(`${campaign.id}: no ad groups.`);

    for (const group of campaign.adGroups) {
      if (seen.has(group.id)) issues.push(`duplicate ad-group id: ${group.id}`);
      seen.add(group.id);

      const where = `${campaign.id}/${group.id}`;
      if (!(ADS_LANDING_PATHS as readonly string[]).includes(group.landingPath)) {
        issues.push(`${where}: landing path is not a known public page: ${group.landingPath}`);
      }
      if (group.maxCpcUsd > plan.guardrails.maxCpcUsd) {
        issues.push(
          `${where}: max CPC $${group.maxCpcUsd} exceeds the $${plan.guardrails.maxCpcUsd} guardrail.`,
        );
      }

      if (campaign.channel === "google_search") {
        issues.push(...googleCopyIssues(where, group));
      } else {
        issues.push(...redditCopyIssues(where, group));
      }

      const copy = [
        ...group.headlines,
        ...group.descriptions,
        ...(campaign.channel === "reddit"
          ? [group.redditTitle ?? "", group.redditBody ?? ""]
          : []),
        ...(group.keywords ?? []).map((keyword) => keyword.text),
      ];
      for (const text of copy) {
        for (const finding of policyFindingsFor(where, text)) {
          issues.push(`${finding.where}: ${finding.reason}: "${finding.text}"`);
        }
      }
    }
  }

  return issues;
}

/** Readable copy findings without the structural checks (used by the CLI). */
export function policyReport(plan: AdsPlan = ADS_PLAN): PolicyFinding[] {
  const findings: PolicyFinding[] = [];
  for (const campaign of plan.campaigns) {
    for (const group of campaign.adGroups) {
      const where = `${campaign.id}/${group.id}`;
      const copy =
        campaign.channel === "reddit"
          ? [...group.headlines, ...group.descriptions, group.redditTitle ?? "", group.redditBody ?? ""]
          : [...group.headlines, ...group.descriptions];
      for (const text of copy) {
        findings.push(...policyFindingsFor(where, text));
      }
    }
  }
  return findings;
}
