#!/usr/bin/env tsx
/**
 * Ads operator CLI.
 *
 *   npm run ads -- plan
 *   npm run ads:check
 *   npm run ads:export
 *   npm run ads:decide -- --metrics ads/metrics.example.csv
 *
 * No network calls and no ad-account credentials: this writes the import kit and
 * turns an exported metrics CSV into decisions inside the plan's guardrails.
 * See ADS_PLAYBOOK.md for the manual account steps and ads/AGENT.md for the
 * operator loop.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { adGroupUrl, exportFiles } from "../src/lib/ads/exports";
import { parseMetricsCsv, reviewMarkdown, reviewMetrics } from "../src/lib/ads/metrics";
import { ADS_PLAN, type AdsPlan } from "../src/lib/ads/plan";
import { policyReport, validatePlan } from "../src/lib/ads/policy";

const argv = process.argv.slice(2);

function flag(name: string): boolean {
  return argv.includes(name);
}

function value(name: string): string | undefined {
  const index = argv.indexOf(name);
  if (index === -1) return undefined;
  const candidate = argv[index + 1];
  return candidate && !candidate.startsWith("--") ? candidate : undefined;
}

function planWithOrigin(): AdsPlan {
  const origin = value("--origin");
  return origin ? { ...ADS_PLAN, origin } : ADS_PLAN;
}

function usage(): void {
  console.log(`Tact ads operator

Usage:
  npm run ads -- plan [--json] [--origin https://...]
  npm run ads -- check
  npm run ads -- export [--out ads/out] [--origin https://...]
  npm run ads -- links [--origin https://...]
  npm run ads -- decide --metrics <file.csv> [--out ads/out/decisions.md] [--json]
  npm run ads -- report --metrics <file.csv> [--json]

Commands:
  plan     Show the campaigns, budgets, ad groups and guardrails.
  check    Validate budgets, landing pages, copy lengths and ad policy.
  export   Write Google Ads Editor CSVs, a Reddit worksheet, UTM links and a brief.
  links    Print one attributed destination URL per ad group.
  decide   Apply guardrails to a metrics export and write a dated decision review.
  report   Print the same review without writing a file.

The metrics CSV header is:
  date,campaign,impressions,clicks,spend_usd,signups,paid_signups,mrr_usd
Use the plan's campaign ids (for example reddit-launch), not platform display names.
`);
}

function fail(message: string, code = 1): never {
  const error = new Error(`ads: ${message}`);
  console.error(error.message);
  process.exitCode = code;
  // TypeScript's `never`: the caller must stop after this.
  throw error;
}

function printPlan(plan: AdsPlan): void {
  if (flag("--json")) {
    console.log(JSON.stringify(plan, null, 2));
    return;
  }
  console.log(
    `Tact ads plan · ${plan.testDays}-day test · $${plan.dailyBudgetUsd.toFixed(2)}/day · $${plan.monthlyBudgetUsd} total · ${plan.origin}`,
  );
  for (const campaign of plan.campaigns) {
    console.log(
      `\n${campaign.name}  [${campaign.channel}]  $${campaign.dailyBudgetUsd.toFixed(2)}/day  ${campaign.status}`,
    );
    for (const group of campaign.adGroups) {
      const targeting =
        campaign.channel === "reddit"
          ? `${(group.communities ?? []).length} communities`
          : `${(group.keywords ?? []).length} keywords`;
      console.log(
        `  - ${group.id.padEnd(16)} $${group.dailyBudgetUsd.toFixed(2)}/day planning  max CPC $${group.maxCpcUsd.toFixed(2)}  ${targeting}  ${group.landingPath}`,
      );
    }
  }
  console.log(
    `\nGuardrails: pause at $${plan.guardrails.targetCpaUsd * plan.guardrails.pauseCpaMultiple} CPA, target CAC $${plan.guardrails.targetCacUsd}, max $${plan.guardrails.maxDailySpendUsd}/day, max $${plan.guardrails.maxMonthlySpendUsd}/month.`,
  );
}

function commandCheck(plan: AdsPlan): void {
  const issues = validatePlan(plan);
  const findings = policyReport(plan);
  if (issues.length > 0) {
    console.error(`Plan check failed with ${issues.length} issue(s):`);
    for (const issue of issues) console.error(`  - ${issue}`);
    process.exitCode = 1;
    return;
  }
  const adGroups = plan.campaigns.reduce((sum, campaign) => sum + campaign.adGroups.length, 0);
  console.log(
    `Plan OK — ${plan.campaigns.length} campaigns, ${adGroups} ad groups, $${plan.dailyBudgetUsd.toFixed(2)}/day, $${plan.monthlyBudgetUsd} test budget, ${findings.length} policy findings.`,
  );
}

function commandExport(plan: AdsPlan): void {
  const issues = validatePlan(plan);
  if (issues.length > 0) {
    console.error(`Refusing to export: ${issues.length} plan issue(s). Run \`npm run ads:check\`.`);
    for (const issue of issues) console.error(`  - ${issue}`);
    process.exitCode = 1;
    return;
  }
  const out = value("--out") ?? "ads/out";
  mkdirSync(out, { recursive: true });
  const files = exportFiles(plan);
  for (const file of files) {
    mkdirSync(dirname(join(out, file.name)), { recursive: true });
    writeFileSync(join(out, file.name), file.content, "utf8");
    console.log(`  wrote ${join(out, file.name)}`);
  }
  console.log(
    `Exported ${files.length} files to ${out}. Import Google files in this order: campaigns, locations, ad groups, keywords, ads, negatives. Reddit's file is a setup worksheet.`,
  );
}

function commandLinks(plan: AdsPlan): void {
  const issues = validatePlan(plan);
  if (issues.length > 0) {
    console.error(`Plan is invalid; links would be wrong. ${issues[0]}`);
    process.exitCode = 1;
    return;
  }
  for (const campaign of plan.campaigns) {
    for (const group of campaign.adGroups) {
      console.log(`${campaign.id}/${group.id}\t${adGroupUrl(plan, campaign, group)}`);
    }
  }
}

function readDataset() {
  const metricsPath = value("--metrics");
  if (!metricsPath) fail("--metrics <file.csv> is required.");
  let text: string;
  try {
    text = readFileSync(metricsPath, "utf8");
  } catch (error) {
    fail(`cannot read ${metricsPath}: ${(error as Error).message}`, 2);
  }
  try {
    return parseMetricsCsv(text);
  } catch (error) {
    fail((error as Error).message, 2);
  }
}

function commandReview(plan: AdsPlan, write: boolean): void {
  const dataset = readDataset();
  const review = reviewMetrics(plan, dataset);
  if (flag("--json")) {
    console.log(JSON.stringify(review, null, 2));
  } else {
    const markdown = reviewMarkdown(plan, review);
    console.log(markdown);
    if (write) {
      const out = value("--out") ?? "ads/out/decisions.md";
      mkdirSync(out.includes("/") ? out.slice(0, out.lastIndexOf("/")) : ".", { recursive: true });
      writeFileSync(out, markdown, "utf8");
      console.error(`\nads: wrote ${out}`);
    }
  }
  if (review.alerts.length > 0) process.exitCode = 1;
}

function main(): void {
  const command = argv[0] ?? "help";
  const plan = planWithOrigin();

  switch (command) {
    case "plan":
      printPlan(plan);
      return;
    case "check":
      commandCheck(plan);
      return;
    case "export":
      commandExport(plan);
      return;
    case "links":
      commandLinks(plan);
      return;
    case "report":
      commandReview(plan, false);
      return;
    case "decide":
      commandReview(plan, true);
      return;
    case "help":
    case "--help":
    case "-h":
      usage();
      return;
    default:
      console.error(`ads: unknown command "${command}".`);
      usage();
      process.exitCode = 1;
  }
}

try {
  main();
} catch (error) {
  // fail() already printed the reason; anything else is a bug worth showing.
  if (!(error instanceof Error) || !error.message.startsWith("ads:")) {
    console.error("ads: unexpected failure", error);
  }
  process.exitCode = process.exitCode ?? 1;
}
