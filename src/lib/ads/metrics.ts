import type { AdsCampaign, AdsPlan } from "./plan";

/**
 * Paid-ads measurement and decisioning.
 *
 * Platforms report clicks and spend; the app reports signups and paid accounts
 * (via the first-touch attribution column). This module joins two small CSVs,
 * computes the only numbers that decide whether to keep spending, and applies
 * fixed rules — so a weekly review is arithmetic and a written reason, not a
 * feeling.
 *
 * It is intentionally not an autonomous bidder. It recommends an action inside
 * the plan's guardrails; a human (or the operator agent in ads/AGENT.md) applies
 * it in the platform. That is the honest boundary until the accounts have API
 * access and enough conversion volume for automated bidding.
 */

export const METRICS_COLUMNS = [
  "date",
  "campaign",
  "impressions",
  "clicks",
  "spend_usd",
  "signups",
  "paid_signups",
  "mrr_usd",
] as const;

export interface CampaignMetrics {
  campaign: string;
  impressions: number;
  clicks: number;
  spendUsd: number;
  signups: number;
  paidSignups: number;
  mrrUsd: number;
}

export interface CampaignReport extends CampaignMetrics {
  ctr: number;
  cpcUsd: number | null;
  cvr: number | null;
  paidCvr: number | null;
  cpaUsd: number | null;
  cacUsd: number | null;
  arpuUsd: number | null;
  /** Gross-revenue months needed to repay acquisition. Null without paid accounts. */
  paybackMonths: number | null;
  /** First-month recurring revenue divided by spend. */
  roas: number | null;
}

export interface MetricsDataset {
  campaigns: CampaignMetrics[];
  firstDate: string | null;
  lastDate: string | null;
  days: number;
  rows: number;
  /** Non-fatal data notes, such as first-touch signups exceeding clicks. */
  warnings: string[];
}

export type DecisionAction = "scale" | "hold" | "pause" | "collect" | "no_data" | "review";

export interface CampaignDecision {
  campaign: string;
  action: DecisionAction;
  reason: string;
  suggestedDailyBudgetUsd?: number;
}

export interface PlanReview {
  reports: CampaignReport[];
  decisions: CampaignDecision[];
  alerts: string[];
  warnings: string[];
  totals: CampaignReport;
  period: { firstDate: string | null; lastDate: string | null; days: number };
}

function round(value: number, places = 2): number {
  const factor = 10 ** places;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator > 0 ? round(numerator / denominator, 4) : null;
}

function earlier(current: string | null, candidate: string): string {
  return current === null || candidate < current ? candidate : current;
}

function later(current: string | null, candidate: string): string {
  return current === null || candidate > current ? candidate : current;
}

/** RFC-4180 enough: quoted fields, doubled quotes, CRLF and a BOM. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const input = text.replace(/^\uFEFF/, "");

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (quoted) {
      if (character === '"') {
        if (input[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += character;
      }
      continue;
    }
    if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ""));
    rows.push(row);
  }
  return rows.filter((row) => row.some((cell) => cell.trim() !== ""));
}

function numberField(raw: string | undefined, column: string, rowNumber: number): number {
  const value = Number((raw ?? "").trim());
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Row ${rowNumber}: "${column}" must be a non-negative number (got "${raw ?? ""}").`);
  }
  return value;
}

function integerField(raw: string | undefined, column: string, rowNumber: number): number {
  const value = numberField(raw, column, rowNumber);
  if (!Number.isInteger(value)) {
    throw new Error(`Row ${rowNumber}: "${column}" must be a whole number (got "${raw ?? ""}").`);
  }
  return value;
}

/**
 * Read the operator's metrics export.
 *
 * Required header (order does not matter, extra columns are rejected so a
 * mislabelled export cannot silently zero a metric): date, campaign,
 * impressions, clicks, spend_usd, signups, paid_signups, mrr_usd.
 * `campaign` must be the plan's campaign id, not the platform display name.
 */
export function parseMetricsCsv(text: string): MetricsDataset {
  const rows = parseCsv(text);
  if (rows.length === 0) throw new Error("The metrics CSV is empty.");
  const header = rows[0].map((cell) => cell.trim().toLowerCase());
  const missing = METRICS_COLUMNS.filter((column) => !header.includes(column));
  if (missing.length > 0) {
    throw new Error(`The metrics CSV is missing: ${missing.join(", ")}. Expected header: ${METRICS_COLUMNS.join(",")}.`);
  }
  const extra = header.filter((column) => !(METRICS_COLUMNS as readonly string[]).includes(column));
  if (extra.length > 0) {
    throw new Error(`The metrics CSV has unknown columns: ${extra.join(", ")}.`);
  }
  const index = Object.fromEntries(METRICS_COLUMNS.map((column) => [column, header.indexOf(column)])) as Record<
    (typeof METRICS_COLUMNS)[number],
    number
  >;

  const aggregated = new Map<string, CampaignMetrics>();
  const warnings: string[] = [];
  let firstDate: string | null = null;
  let lastDate: string | null = null;
  let dataRows = 0;

  for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex];
    const rowNumber = rowIndex + 1;
    const date = (row[index.date] ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
      throw new Error(`Row ${rowNumber}: "date" must be YYYY-MM-DD (got "${date}").`);
    }
    const campaign = (row[index.campaign] ?? "").trim();
    if (!campaign || campaign.length > 64) {
      throw new Error(`Row ${rowNumber}: "campaign" must be a non-empty plan campaign id.`);
    }

    const metrics: CampaignMetrics = {
      campaign,
      impressions: integerField(row[index.impressions], "impressions", rowNumber),
      clicks: integerField(row[index.clicks], "clicks", rowNumber),
      spendUsd: round(numberField(row[index.spend_usd], "spend_usd", rowNumber), 2),
      signups: integerField(row[index.signups], "signups", rowNumber),
      paidSignups: integerField(row[index.paid_signups], "paid_signups", rowNumber),
      mrrUsd: round(numberField(row[index.mrr_usd], "mrr_usd", rowNumber), 2),
    };
    if (metrics.clicks > metrics.impressions) {
      throw new Error(`Row ${rowNumber}: clicks (${metrics.clicks}) exceed impressions (${metrics.impressions}).`);
    }
    // First-touch credit is not confined to the reporting window: a click in
    // the previous week can produce a signup today, so signups can legitimately
    // exceed clicks in a short window. Surface it, do not reject the export.
    if (metrics.signups > metrics.clicks) {
      warnings.push(
        `Row ${rowNumber} (${date}, ${campaign}): signups (${metrics.signups}) exceed clicks (${metrics.clicks}). Expected with first-touch attribution and mismatched windows; check the join before scaling.`,
      );
    }
    if (metrics.paidSignups > metrics.signups) {
      throw new Error(
        `Row ${rowNumber}: paid_signups (${metrics.paidSignups}) exceed signups (${metrics.signups}).`,
      );
    }

    const existing = aggregated.get(campaign);
    if (existing) {
      existing.impressions += metrics.impressions;
      existing.clicks += metrics.clicks;
      existing.spendUsd = round(existing.spendUsd + metrics.spendUsd, 2);
      existing.signups += metrics.signups;
      existing.paidSignups += metrics.paidSignups;
      existing.mrrUsd = round(existing.mrrUsd + metrics.mrrUsd, 2);
    } else {
      aggregated.set(campaign, { ...metrics });
    }

    firstDate = earlier(firstDate, date);
    lastDate = later(lastDate, date);
    dataRows += 1;
  }

  if (dataRows === 0) throw new Error("The metrics CSV has a header but no data rows.");

  return {
    campaigns: [...aggregated.values()].sort((a, b) => a.campaign.localeCompare(b.campaign)),
    firstDate,
    lastDate,
    days: firstDate && lastDate ? Math.round((Date.parse(lastDate) - Date.parse(firstDate)) / 86_400_000) + 1 : 0,
    rows: dataRows,
    warnings,
  };
}

export function readMetrics(metrics: CampaignMetrics): CampaignReport {
  return {
    ...metrics,
    ctr: ratio(metrics.clicks, metrics.impressions) ?? 0,
    cpcUsd: ratio(metrics.spendUsd, metrics.clicks),
    cvr: ratio(metrics.signups, metrics.clicks),
    paidCvr: ratio(metrics.paidSignups, metrics.clicks),
    cpaUsd: ratio(metrics.spendUsd, metrics.signups),
    cacUsd: ratio(metrics.spendUsd, metrics.paidSignups),
    arpuUsd: ratio(metrics.mrrUsd, metrics.paidSignups),
    paybackMonths:
      metrics.paidSignups > 0 && metrics.mrrUsd > 0
        ? ratio(metrics.spendUsd / metrics.paidSignups, metrics.mrrUsd / metrics.paidSignups)
        : null,
    roas: ratio(metrics.mrrUsd, metrics.spendUsd),
  };
}

function sumMetrics(metrics: CampaignMetrics[]): CampaignMetrics {
  return metrics.reduce<CampaignMetrics>(
    (total, item) => ({
      campaign: "all",
      impressions: total.impressions + item.impressions,
      clicks: total.clicks + item.clicks,
      spendUsd: round(total.spendUsd + item.spendUsd, 2),
      signups: total.signups + item.signups,
      paidSignups: total.paidSignups + item.paidSignups,
      mrrUsd: round(total.mrrUsd + item.mrrUsd, 2),
    }),
    {
      campaign: "all",
      impressions: 0,
      clicks: 0,
      spendUsd: 0,
      signups: 0,
      paidSignups: 0,
      mrrUsd: 0,
    },
  );
}

function decide(
  plan: AdsPlan,
  campaign: AdsCampaign | undefined,
  report: CampaignReport | null,
  allCampaignsDailyUsd: number,
): CampaignDecision {
  const guardrails = plan.guardrails;
  const id = campaign?.id ?? report?.campaign ?? "unknown";

  if (!campaign) {
    return {
      campaign: id,
      action: "review",
      reason: "Metrics name a campaign that is not in the plan; check the export's campaign id.",
    };
  }
  if (!report || (report.spendUsd === 0 && report.clicks === 0)) {
    return { campaign: id, action: "no_data", reason: "No spend or clicks in this export." };
  }

  if (
    report.clicks < guardrails.minClicksBeforeDecision &&
    report.spendUsd < guardrails.pauseAfterSpendWithoutSignupUsd
  ) {
    return {
      campaign: id,
      action: "collect",
      reason: `${report.clicks} clicks and $${report.spendUsd.toFixed(2)} spent — below the ${guardrails.minClicksBeforeDecision}-click / $${guardrails.pauseAfterSpendWithoutSignupUsd} decision threshold. Keep the budget flat.`,
    };
  }

  if (report.signups === 0 && report.spendUsd >= guardrails.pauseAfterSpendWithoutSignupUsd) {
    return {
      campaign: id,
      action: "pause",
      reason: `$${report.spendUsd.toFixed(2)} spent with no signups (threshold $${guardrails.pauseAfterSpendWithoutSignupUsd}).`,
    };
  }

  if (report.cpaUsd !== null && report.cpaUsd > guardrails.targetCpaUsd * guardrails.pauseCpaMultiple) {
    return {
      campaign: id,
      action: "pause",
      reason: `CPA $${report.cpaUsd.toFixed(2)} is ${(report.cpaUsd / guardrails.targetCpaUsd).toFixed(1)}× the $${guardrails.targetCpaUsd} target.`,
    };
  }

  if (
    report.paidSignups >= 2 &&
    report.cacUsd !== null &&
    report.paybackMonths !== null &&
    report.cacUsd <= guardrails.targetCacUsd &&
    report.paybackMonths <= guardrails.paybackMonthsTarget
  ) {
    const suggested = round(campaign.dailyBudgetUsd * (1 + guardrails.scalePercentPerWeek / 100), 2);
    const projectedTotal = allCampaignsDailyUsd - campaign.dailyBudgetUsd + suggested;
    if (projectedTotal > guardrails.maxDailySpendUsd) {
      return {
        campaign: id,
        action: "hold",
        reason: `CAC $${report.cacUsd.toFixed(2)} and ${report.paybackMonths.toFixed(1)}-month payback qualify, but scaling to $${suggested.toFixed(2)}/day would exceed the $${guardrails.maxDailySpendUsd}/day cap. Reallocate from the weaker campaign or approve a new cycle; do not raise the total.`,
      };
    }
    return {
      campaign: id,
      action: "scale",
      reason: `CAC $${report.cacUsd.toFixed(2)} (target $${guardrails.targetCacUsd}) and ${report.paybackMonths.toFixed(1)}-month payback (target ${guardrails.paybackMonthsTarget}). Raise the daily budget ${guardrails.scalePercentPerWeek}%.`,
      suggestedDailyBudgetUsd: suggested,
    };
  }

  if (report.cpaUsd !== null && report.cpaUsd <= guardrails.targetCpaUsd) {
    return {
      campaign: id,
      action: "hold",
      reason:
        report.paidSignups < 2
          ? `CPA $${report.cpaUsd.toFixed(2)} is on target, but ${report.paidSignups} paid account(s) is not enough evidence to scale.`
          : `CPA is on target; CAC $${report.cacUsd?.toFixed(2) ?? "—"} is not yet inside the $${guardrails.targetCacUsd} target.`,
    };
  }

  return {
    campaign: id,
    action: "hold",
    reason: `CPA $${report.cpaUsd?.toFixed(2) ?? "—"} is above the $${guardrails.targetCpaUsd} target but not yet at the ${guardrails.pauseCpaMultiple}× pause line. Review search terms and creative.`,
  };
}

/** Apply the guardrails to a metrics export. Pure and deterministic. */
export function reviewMetrics(plan: AdsPlan, dataset: MetricsDataset): PlanReview {
  const reports = dataset.campaigns.map(readMetrics);
  const reportByCampaign = new Map(reports.map((report) => [report.campaign, report]));
  const allCampaignsDailyUsd = plan.campaigns.reduce((sum, campaign) => sum + campaign.dailyBudgetUsd, 0);
  const alerts: string[] = [];

  const decisions: CampaignDecision[] = plan.campaigns.map((campaign) =>
    decide(plan, campaign, reportByCampaign.get(campaign.id) ?? null, allCampaignsDailyUsd),
  );
  for (const report of reports) {
    if (!plan.campaigns.some((campaign) => campaign.id === report.campaign)) {
      decisions.push(decide(plan, undefined, report, allCampaignsDailyUsd));
    }
  }

  const totals = readMetrics(sumMetrics(dataset.campaigns));

  if (totals.spendUsd > plan.guardrails.maxMonthlySpendUsd) {
    alerts.push(
      `Spend $${totals.spendUsd.toFixed(2)} exceeds the $${plan.guardrails.maxMonthlySpendUsd} monthly cap. Pause everything and review.`,
    );
  } else if (totals.spendUsd >= plan.monthlyBudgetUsd * 0.9) {
    alerts.push(
      `$${totals.spendUsd.toFixed(2)} of the $${plan.monthlyBudgetUsd} test budget is spent. Do not top up without a paid-signup result.`,
    );
  }

  // Project only to the end of this test, not to a generic 30 days: a full
  // $10/day test would always exceed a 30-day view and train the operator to
  // ignore the alert. Once the window is over, the spent total is the total.
  const observedDays = Math.max(1, dataset.days);
  const projectedTestSpend = round(
    (totals.spendUsd / observedDays) * Math.max(observedDays, plan.testDays),
    2,
  );
  if (projectedTestSpend > plan.monthlyBudgetUsd) {
    alerts.push(
      `At the current pace this ${plan.testDays}-day test projects $${projectedTestSpend.toFixed(2)}, above the $${plan.monthlyBudgetUsd} budget.`,
    );
  }

  for (const report of reports) {
    if (report.cpcUsd !== null && report.cpcUsd > plan.guardrails.maxCpcUsd * 1.5) {
      alerts.push(
        `${report.campaign}: CPC $${report.cpcUsd.toFixed(2)} is far above the $${plan.guardrails.maxCpcUsd} bid cap. Lower bids.`,
      );
    }
  }

  if (reports.length === 0) alerts.push("No campaign rows were found in the export.");

  return {
    reports,
    decisions,
    alerts,
    warnings: dataset.warnings,
    totals,
    period: { firstDate: dataset.firstDate, lastDate: dataset.lastDate, days: dataset.days },
  };
}

function money(value: number | null): string {
  return value === null ? "—" : `$${value.toFixed(2)}`;
}

function percent(value: number | null): string {
  return value === null ? "—" : `${(value * 100).toFixed(1)}%`;
}

/** A written review the operator can paste into a log or read in a terminal. */
export function reviewMarkdown(plan: AdsPlan, review: PlanReview): string {
  const rows = plan.campaigns.map((campaign) => {
    const report = review.reports.find((item) => item.campaign === campaign.id);
    const decision = review.decisions.find((item) => item.campaign === campaign.id);
    return `| ${campaign.id} | ${campaign.channel} | ${money(report?.spendUsd ?? 0)} | ${report?.clicks ?? 0} | ${report?.signups ?? 0} | ${report?.paidSignups ?? 0} | ${money(report?.cpaUsd ?? null)} | ${money(report?.cacUsd ?? null)} | **${decision?.action ?? "no_data"}** |`;
  });

  const reasons = review.decisions
    .map((decision) => `- **${decision.campaign} — ${decision.action}:** ${decision.reason}`)
    .join("\n");

  const alerts = review.alerts.length > 0 ? review.alerts.map((alert) => `- ${alert}`).join("\n") : "- None.";
  const warnings = review.warnings.length > 0 ? review.warnings.map((warning) => `- ${warning}`).join("\n") : "- None.";

  return `# Ads review${review.period.firstDate ? ` — ${review.period.firstDate} to ${review.period.lastDate}` : ""}

_Generated by \`npm run ads:decide\` from the metrics CSV and \`src/lib/ads/plan.ts\`. The platform report and the app's attribution are separate sources; reconcile them before scaling._

## Totals

| Metric | Value |
| --- | --- |
| Spend | ${money(review.totals.spendUsd)} |
| Impressions | ${review.totals.impressions.toLocaleString("en-US")} |
| Clicks | ${review.totals.clicks.toLocaleString("en-US")} |
| CTR | ${percent(review.totals.ctr)} |
| CPC | ${money(review.totals.cpcUsd)} |
| Signups | ${review.totals.signups} |
| Paid accounts | ${review.totals.paidSignups} |
| CPA per signup | ${money(review.totals.cpaUsd)} |
| CAC per paid account | ${money(review.totals.cacUsd)} |
| Payback | ${review.totals.paybackMonths === null ? "—" : `${review.totals.paybackMonths.toFixed(1)} months`} |

## By campaign

| Campaign | Channel | Spend | Clicks | Signups | Paid | CPA | CAC | Decision |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
${rows.join("\n")}

## Why

${reasons || "- No decisions."}

## Guardrail alerts

${alerts}

## Data notes

${warnings}

## Apply

1. Apply the pause and budget changes in the platform, not in this file.
2. Log the decision and the date in \`ads/log/\`.
3. Re-export metrics after at least ${plan.guardrails.minClicksBeforeDecision} new clicks per campaign; do not judge a change in less than 7 days.
4. Never raise the total daily budget above $${plan.guardrails.maxDailySpendUsd} or the test above $${plan.monthlyBudgetUsd} without a paid-signup result.
`;
}
