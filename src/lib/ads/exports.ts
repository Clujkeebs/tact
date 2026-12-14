import { BRAND_BRIEF } from "../../data/brand-brief";
import { makeCreatives } from "../tools/make-creatives";
import { MakeCreativesInput } from "../tools/schemas-brand";
import type { AdsAdGroup, AdsCampaign, AdsPlan } from "./plan";
import { utmMedium, utmSource } from "./plan";

/**
 * Platform-ready exports.
 *
 * Google gets six CSVs in Google Ads Editor's native column shape: campaigns,
 * locations, ad groups, keywords, responsive search ads and campaign negative
 * keywords. Editor infers the entity from which columns are populated; it does
 * not use a `Row Type` or `Action` column. Locations are their own rows (the
 * official import docs require this), and campaign negatives use
 * `Criterion Type=Campaign negative` with an empty ad group. The campaign row
 * carries the mandatory EU political advertising declaration.
 *
 * Reddit gets a setup worksheet rather than a bulk file, because its self-serve
 * UI has no documented CSV import. The worksheet uses campaign-level CBO with
 * the $5/day minimum and a lifetime spend cap, the only hard limit Reddit
 * offers.
 *
 * Nothing here uploads. There are no ad-account credentials in this repository;
 * ADS_PLAYBOOK.md documents the manual import and the API path once access exists.
 */

export function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: (string | number)[][]): string {
  return `${rows.map((row) => row.map(csvCell).join(",")).join("\n")}\n`;
}

export interface UtmInput {
  origin: string;
  path: string;
  source: string;
  medium: string;
  campaign: string;
  content?: string;
  term?: string;
}

export function buildUtmUrl(input: UtmInput): string {
  const base = input.origin.replace(/\/$/, "");
  const path = input.path.startsWith("/") ? input.path : `/${input.path}`;
  const url = new URL(`${base}${path}`);
  url.searchParams.set("utm_source", input.source);
  url.searchParams.set("utm_medium", input.medium);
  url.searchParams.set("utm_campaign", input.campaign);
  if (input.content) url.searchParams.set("utm_content", input.content);
  if (input.term) url.searchParams.set("utm_term", input.term);
  return url.toString();
}

export function adGroupUrl(plan: AdsPlan, campaign: AdsCampaign, group: AdsAdGroup): string {
  return buildUtmUrl({
    origin: plan.origin,
    path: group.landingPath,
    source: utmSource(campaign.channel),
    medium: utmMedium(campaign.channel),
    campaign: campaign.id,
    content: group.id,
  });
}

function googleCampaigns(plan: AdsPlan): AdsCampaign[] {
  return plan.campaigns.filter((campaign) => campaign.channel === "google_search");
}

const GOOGLE_LOCATION_IDS: Record<string, string> = {
  "United States": "2840",
};

function googleCampaignRows(plan: AdsPlan): (string | number)[][] {
  return [
    [
      "Campaign",
      "Campaign status",
      "Campaign type",
      "Networks",
      "Budget",
      "Budget type",
      "Bid strategy type",
      "Language",
      "EU political ads",
    ],
    ...googleCampaigns(plan).map((campaign) => [
      campaign.name,
      // Import paused: the operator reviews the preview and enables it.
      "Paused",
      "Search",
      "Google Search",
      campaign.dailyBudgetUsd.toFixed(2),
      "Daily",
      "Manual CPC",
      plan.language,
      "No",
    ]),
  ];
}

/** Editor requires every location on its own row; a campaign cell is not enough. */
function googleLocationRows(plan: AdsPlan): (string | number)[][] {
  const rows: (string | number)[][] = [["Campaign", "Location", "Location ID"]];
  for (const campaign of googleCampaigns(plan)) {
    for (const location of plan.locations) {
      rows.push([campaign.name, location, GOOGLE_LOCATION_IDS[location] ?? ""]);
    }
  }
  return rows;
}

function googleAdGroupRows(plan: AdsPlan): (string | number)[][] {
  const rows: (string | number)[][] = [["Campaign", "Ad group", "Ad group status", "Max CPC"]];
  for (const campaign of googleCampaigns(plan)) {
    for (const group of campaign.adGroups) {
      rows.push([campaign.name, group.name, "Enabled", group.maxCpcUsd.toFixed(2)]);
    }
  }
  return rows;
}

function googleKeywordRows(plan: AdsPlan): (string | number)[][] {
  const rows: (string | number)[][] = [
    ["Campaign", "Ad group", "Keyword", "Match Type", "Status", "Final URL"],
  ];
  for (const campaign of googleCampaigns(plan)) {
    for (const group of campaign.adGroups) {
      for (const keyword of group.keywords ?? []) {
        rows.push([
          campaign.name,
          group.name,
          keyword.text,
          keyword.match === "exact" ? "Exact" : "Phrase",
          "Enabled",
          adGroupUrl(plan, campaign, group),
        ]);
      }
    }
  }
  return rows;
}

function googleAdRows(plan: AdsPlan): (string | number)[][] {
  const rows: (string | number)[][] = [
    [
      "Campaign",
      "Ad group",
      "Ad type",
      "Ad status",
      "Headline 1",
      "Headline 2",
      "Headline 3",
      "Headline 4",
      "Headline 5",
      "Description 1",
      "Description 2",
      "Path 1",
      "Path 2",
      "Final URL",
    ],
  ];
  for (const campaign of googleCampaigns(plan)) {
    for (const group of campaign.adGroups) {
      const headlines = [...group.headlines];
      while (headlines.length < 5) headlines.push("");
      rows.push([
        campaign.name,
        group.name,
        "Responsive search ad",
        "Enabled",
        ...headlines.slice(0, 5),
        group.descriptions[0] ?? "",
        group.descriptions[1] ?? "",
        group.path1 ?? "",
        group.path2 ?? "",
        adGroupUrl(plan, campaign, group),
      ]);
    }
  }
  return rows;
}

/**
 * Negative keywords are campaign-level and broad: every group's list is
 * merged, deduplicated and applied before the campaign can spend. That is the
 * conservative direction for a small test; a query one group would want is
 * better lost than paid for by all of them.
 */
function googleNegativeRows(plan: AdsPlan): (string | number)[][] {
  const rows: (string | number)[][] = [
    ["Campaign", "Ad group", "Keyword", "Criterion Type"],
  ];
  for (const campaign of googleCampaigns(plan)) {
    const negatives = [...new Set(campaign.adGroups.flatMap((group) => group.negatives))].sort();
    for (const negative of negatives) {
      rows.push([campaign.name, "", negative, "Campaign negative"]);
    }
  }
  return rows;
}

function redditRows(plan: AdsPlan): (string | number)[][] {
  const rows: (string | number)[][] = [
    [
      "Row Type",
      "Action",
      "Campaign",
      "Objective",
      "Campaign Daily Budget",
      "Campaign Spend Cap",
      "Bid Strategy",
      "Status",
      "Ad Group",
      "Communities",
      "Title",
      "Body",
      "Destination URL",
      "Note",
    ],
  ];
  for (const campaign of plan.campaigns.filter((item) => item.channel === "reddit")) {
    const spendCap = Math.round(campaign.dailyBudgetUsd * plan.testDays * 100) / 100;
    rows.push([
      "Campaign",
      "Add",
      campaign.name,
      "Traffic",
      campaign.dailyBudgetUsd.toFixed(2),
      spendCap.toFixed(2),
      "Lowest cost",
      "Paused",
      "",
      "",
      "",
      "",
      "",
      "CBO on; reddit's minimum is $5/day and the spend cap is the only hard limit (daily can overspend ~20%). Planning ceiling: $1.20 CPC; pause above $1.50.",
    ]);
    for (const group of campaign.adGroups) {
      rows.push([
        "Ad group",
        "Add",
        campaign.name,
        "",
        "",
        "",
        "",
        "Paused",
        group.name,
        (group.communities ?? []).map((community) => `r/${community}`).join("; "),
        group.redditTitle ?? "",
        group.redditBody ?? "",
        adGroupUrl(plan, campaign, group),
        "Campaign budget and bid strategy with CBO; this ad group has no separate budget or bid.",
      ]);
    }
  }
  return rows;
}

function linkRows(plan: AdsPlan): (string | number)[][] {
  const rows: (string | number)[][] = [["Campaign", "Ad Group", "Channel", "Destination URL"]];
  for (const campaign of plan.campaigns) {
    for (const group of campaign.adGroups) {
      rows.push([campaign.id, group.id, campaign.channel, adGroupUrl(plan, campaign, group)]);
    }
  }
  return rows;
}

export function briefMarkdown(plan: AdsPlan): string {
  const reddit = plan.campaigns.find((campaign) => campaign.channel === "reddit");
  const redditCap = (reddit?.dailyBudgetUsd ?? 0) * plan.testDays;
  const googleCap = plan.guardrails.maxMonthlySpendUsd - redditCap;
  const campaignSections = plan.campaigns
    .map((campaign) => {
      const groups = campaign.adGroups
        .map((group) => {
          const targeting =
            campaign.channel === "reddit"
              ? `Communities: ${(group.communities ?? []).map((community) => `r/${community}`).join(", ")}`
              : [
                  `Keywords: ${(group.keywords ?? []).map((keyword) => `${keyword.match === "exact" ? `[${keyword.text}]` : `"${keyword.text}"`}`).join(", ")}`,
                  `Negatives: ${group.negatives.join(", ")}`,
                ].join("\n");

          const copy =
            campaign.channel === "reddit"
              ? `Title: **${group.redditTitle ?? ""}**\n\nBody: ${group.redditBody ?? ""}`
              : `Headlines:\n${group.headlines.map((headline) => `- ${headline}`).join("\n")}\n\nDescriptions:\n${group.descriptions.map((description) => `- ${description}`).join("\n")}`;

          const budget =
            campaign.channel === "google_search"
              ? `$${group.dailyBudgetUsd.toFixed(2)}/day planning allocation (Google budgets are campaign-level)`
              : `$${campaign.dailyBudgetUsd.toFixed(2)}/day campaign budget with CBO; ad group has no separate budget`;

          return `### ${group.name} · ${budget} · max CPC $${group.maxCpcUsd.toFixed(2)}\n\n${targeting}\n\n${copy}\n\nDestination: ${adGroupUrl(plan, campaign, group)}\n\n${group.notes ?? ""}`;
        })
        .join("\n\n");

      return `## ${campaign.name}\n\nChannel: **${campaign.channel}** · $${campaign.dailyBudgetUsd.toFixed(2)}/day · objective: ${campaign.objective}\n\n${campaign.notes ?? ""}\n\n${groups}`;
    })
    .join("\n\n");

  return `# Tact ads operator — launch plan

Generated from \`src/lib/ads/plan.ts\` by \`npm run ads:export\`. This file is the human brief; the CSVs beside it are the import material. Nothing in this repository spends money by itself.

## Budget

| | |
| --- | --- |
| Test window | ${plan.testDays} days |
| Daily cap | $${plan.dailyBudgetUsd.toFixed(2)} |
| Test budget | $${plan.monthlyBudgetUsd.toFixed(2)} |
| Planned spend | ${plan.testDays} × $${plan.dailyBudgetUsd.toFixed(2)} = $${(plan.testDays * plan.dailyBudgetUsd).toFixed(2)} |
| Hard daily guardrail | $${plan.guardrails.maxDailySpendUsd.toFixed(2)} |
| Hard monthly guardrail | $${plan.guardrails.maxMonthlySpendUsd.toFixed(2)} |
| Google account monthly limit | $${googleCap.toFixed(2)} |
| Reddit lifetime spend cap | $${redditCap.toFixed(2)} |
| Combined platform caps | $${(googleCap + redditCap).toFixed(2)} |

At $7–19 per month, a $100 signup does not clear a ${plan.guardrails.paybackMonthsTarget}-month payback on Pro (about 14 months at $7); on Builder ($19) it is about 5 months. Paid traffic only works if it produces Builder accounts. The only result that justifies more spend is paying accounts, not clicks, and $${plan.guardrails.targetCacUsd} CAC with a ${plan.guardrails.paybackMonthsTarget}-month payback is the bar. Neither platform is billed exactly: Google can exceed a daily budget on a given day and Reddit can overspend its daily budget by about 20%. The $${plan.guardrails.maxMonthlySpendUsd.toFixed(2)} ceiling is therefore enforced by the two platform caps — $${googleCap.toFixed(2)} on Google and $${redditCap.toFixed(2)} on Reddit — not by this file. Set both before enabling anything.

## Guardrails

| Rule | Value |
| --- | --- |
| Target CPA per signup | $${plan.guardrails.targetCpaUsd} |
| Pause CPA multiple | ${plan.guardrails.pauseCpaMultiple}× |
| Target CAC per paid account | $${plan.guardrails.targetCacUsd} |
| Payback target | ${plan.guardrails.paybackMonthsTarget} months |
| Minimum clicks before judging | ${plan.guardrails.minClicksBeforeDecision} |
| Pause after spend with no signup | $${plan.guardrails.pauseAfterSpendWithoutSignupUsd} |
| Maximum weekly budget increase | ${plan.guardrails.scalePercentPerWeek}% |
| Maximum bid | $${plan.guardrails.maxCpcUsd} |

## Copy and targeting

${campaignSections}

## Measurement

1. The app stores first-touch UTM labels on the account at signup (\`users.acquisition\`), but only when the visitor allowed analytics. Run \`ads/attribution.sql\` for daily signups and **active** paying accounts by source, campaign and ad group. Trialing accounts are deliberately not counted as paid.
2. Export the platform's spend/clicks for the same days into the metrics CSV, with \`campaign\` set to the plan's campaign id, then run \`npm run ads:decide -- --metrics <file>\`.
3. Platform-reported conversions and app-attributed signups will differ. Platforms count a click; the app counts an account. First-touch signups in a window can even exceed that window's clicks, because the click may be older. Judge money on the app's number and delivery on the platform's.
4. Attribution is consent-gated, so the app's signup count is a floor. If consent rates are low, use the platform's click volume for delivery decisions and the app's paid-account count for the keep/stop decision.

## Launch sequence

1. Create the accounts and add a payment method. Do not add a second ad account or a manager account yet. Set Google's account-level monthly spending limit to $${googleCap.toFixed(2)}; Reddit's $${redditCap.toFixed(2)} lifetime cap is set in step 3. Together they are the $${plan.guardrails.maxMonthlySpendUsd.toFixed(2)} ceiling.
2. Google Ads Editor: import \`google-campaigns.csv\`, then \`google-locations.csv\`, then \`google-ad-groups.csv\`, then \`google-keywords.csv\`, then \`google-ads.csv\`, then \`google-negatives.csv\`. Review the preview and policy warnings, apply, and keep the campaign **paused**. Locations are their own rows (United States, ID 2840), ads and keywords reference the ad groups created in the prior files, negative keywords are campaign-level, and the campaign row declares no EU political advertising and targets \`${plan.language}\`.
3. Reddit: create one campaign from \`reddit-ads-worksheet.csv\` with CBO on, a $${(reddit?.dailyBudgetUsd ?? 5).toFixed(2)}/day budget and a $${redditCap.toFixed(2)} lifetime spend cap. Verify every community is ad-eligible in the ad group; substituted communities are fine, silent removal is not.
4. Open each destination URL and confirm it lands on the intended page with the UTM labels intact.
5. Enable one campaign at a time. Do not enable both on the same day; a shared jump in signups would not tell you which one worked.

## What this kit cannot do

- It cannot import itself. The files use Google Ads Editor's own column headers (no \`Row Type\` or \`Action\` column), with locations on separate rows and campaign negatives declared as \`Campaign negative\`. The operator must still review the proposed changes in Editor; a schema change on the platform's side is always possible.
- It cannot make a $0.95 Google bid clear a market whose CPC is $5. If the campaign gets no impressions, that is a valid demand result, not a reason to raise the bid past the CAC maths.
- It cannot raise the total daily budget inside the test. A scale recommendation that would exceed $${plan.guardrails.maxDailySpendUsd}/day is returned as \`hold\`; reallocate from the weaker campaign or start a new approved cycle.

## Not in this plan

- Meta, LinkedIn and X: at this budget the minimum viable daily spend is larger than the whole test, and the audience fit is weaker.
- Competitor trademark keywords: policy risk with no proven demand.
- Automated bidding: there is no conversion signal from the ad platforms (no pixels), so smart bidding would optimise on clicks. Manual CPC plus weekly decisions is the honest setup.
- An always-on autonomous bidder: the decision engine in \`src/lib/ads/metrics.ts\` is the agent's brain; applying a change is a reviewed step until there is enough volume.
`;
}

export interface AdsExportFile {
  name: string;
  content: string;
}

const KIT_README = `# Generated ads kit

Generated by \`npm run ads:export\` from \`src/lib/ads/plan.ts\`. Do not hand-edit these files; change the plan and re-export.

- Google imports in this order: \`google-campaigns.csv\`, \`google-locations.csv\`, \`google-ad-groups.csv\`, \`google-keywords.csv\`, \`google-ads.csv\`, \`google-negatives.csv\`. Every file uses Editor's own column headers; there is no \`Row Type\` or \`Action\` column.
- \`reddit-ads-worksheet.csv\` is a setup worksheet, not a bulk-import file.
- \`utm-links.csv\` is the destination for every ad group.
- \`creatives/\` holds the image for each Reddit ad group (1200×628 feed and 1080×1080 square) plus a 1200×630 social card, drawn by \`make_creatives\` from the site's own brand brief. Rasterise each SVG to PNG at its size with Instrument Serif and Inter installed before uploading.
- \`decisions.md\` is produced by \`npm run ads:decide\`, not by \`ads:export\`. The checked-in copy was generated from \`ads/metrics.example.csv\`, which is **invented sample data** — it is not a real spend review.

Read \`ADS_PLAYBOOK.md\` before importing anything. Checkout must be open and a real UTM signup must be attributable before the first dollar.
`;

/**
 * Image creatives for each Reddit ad group, from the site's own brand brief.
 * No mark is passed, so each one carries the name in type only: make_creatives
 * draws no mark of its own.
 */
export function creativeFiles(plan: AdsPlan): AdsExportFile[] {
  const brand = { vibe: BRAND_BRIEF.vibe, industry: BRAND_BRIEF.industry, scheme: "dark" as const };
  const files: AdsExportFile[] = [];
  for (const campaign of plan.campaigns.filter((item) => item.channel === "reddit")) {
    for (const group of campaign.adGroups) {
      const output = makeCreatives(
        MakeCreativesInput.parse({
          ...brand,
          product: "Tact",
          headline: group.headlines[1] ?? group.headlines[0],
          benefit: "fonts, colour, copy, logo reviews and audits as JSON your agent applies",
          cta: "Start free",
          proof: "50 free calls a month, no card",
          url: "MCP + REST",
          formats: ["reddit_feed", "instagram_square"],
        }),
      );
      for (const creative of output.creatives) {
        files.push({ name: `creatives/reddit-${group.id}-${creative.width}x${creative.height}.svg`, content: creative.svg });
      }
    }
  }
  const social = makeCreatives(
    MakeCreativesInput.parse({
      ...brand,
      product: "Tact",
      headline: "Design judgement for AI agents",
      benefit: "fonts, colour, copy, logo reviews and audits as JSON your agent applies",
      cta: "Start free",
      formats: ["og"],
    }),
  );
  files.push({ name: "creatives/social-card-1200x630.svg", content: social.creatives[0].svg });
  return files;
}

export function exportFiles(plan: AdsPlan): AdsExportFile[] {
  return [
    { name: "google-campaigns.csv", content: toCsv(googleCampaignRows(plan)) },
    { name: "google-locations.csv", content: toCsv(googleLocationRows(plan)) },
    { name: "google-ad-groups.csv", content: toCsv(googleAdGroupRows(plan)) },
    { name: "google-keywords.csv", content: toCsv(googleKeywordRows(plan)) },
    { name: "google-ads.csv", content: toCsv(googleAdRows(plan)) },
    { name: "google-negatives.csv", content: toCsv(googleNegativeRows(plan)) },
    { name: "reddit-ads-worksheet.csv", content: toCsv(redditRows(plan)) },
    { name: "utm-links.csv", content: toCsv(linkRows(plan)) },
    { name: "brief.md", content: briefMarkdown(plan) },
    { name: "README.md", content: KIT_README },
    ...creativeFiles(plan),
  ];
}
