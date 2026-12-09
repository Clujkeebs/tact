import { describe, expect, it } from "vitest";
import { buildUtmUrl, csvCell, exportFiles, toCsv } from "../src/lib/ads/exports";
import { parseCsv, parseMetricsCsv, readMetrics, reviewMetrics } from "../src/lib/ads/metrics";
import { ADS_PLAN, type AdsPlan } from "../src/lib/ads/plan";
import { validatePlan } from "../src/lib/ads/policy";

function clonePlan(): AdsPlan {
  return structuredClone(ADS_PLAN);
}

function file(files: ReturnType<typeof exportFiles>, name: string): string {
  return files.find((item) => item.name === name)!.content;
}

const SAMPLE_METRICS = `date,campaign,impressions,clicks,spend_usd,signups,paid_signups,mrr_usd
2026-12-08,reddit-launch,1200,40,5.00,2,0,0
2026-12-09,reddit-launch,800,20,4.00,1,0,0
2026-12-08,google-search-launch,300,10,5.00,0,0,0
`;

describe("ads plan", () => {
  it("passes its own budget, landing and policy checks", () => {
    expect(validatePlan(ADS_PLAN)).toEqual([]);
  });

  it("keeps every budget and bid inside the hard guardrails", () => {
    const campaignDaily = ADS_PLAN.campaigns.reduce((sum, campaign) => sum + campaign.dailyBudgetUsd, 0);
    expect(campaignDaily).toBeLessThanOrEqual(ADS_PLAN.dailyBudgetUsd);
    expect(ADS_PLAN.dailyBudgetUsd).toBeLessThanOrEqual(ADS_PLAN.guardrails.maxDailySpendUsd);
    expect(ADS_PLAN.monthlyBudgetUsd).toBeLessThanOrEqual(ADS_PLAN.guardrails.maxMonthlySpendUsd);
    // A daily cap that multiplies past the test budget is not a cap.
    expect(ADS_PLAN.guardrails.maxDailySpendUsd * ADS_PLAN.testDays).toBeLessThanOrEqual(
      ADS_PLAN.monthlyBudgetUsd,
    );
    expect(ADS_PLAN.dailyBudgetUsd * ADS_PLAN.testDays).toBeLessThanOrEqual(ADS_PLAN.monthlyBudgetUsd);
    for (const campaign of ADS_PLAN.campaigns) {
      const groups = campaign.adGroups.reduce((sum, group) => sum + group.dailyBudgetUsd, 0);
      expect(groups).toBeLessThanOrEqual(campaign.dailyBudgetUsd);
      for (const group of campaign.adGroups) {
        expect(group.maxCpcUsd).toBeLessThanOrEqual(ADS_PLAN.guardrails.maxCpcUsd);
      }
    }
  });

  it("rejects an ad group that spends more than its campaign", () => {
    const plan = clonePlan();
    plan.campaigns[0].adGroups[0].dailyBudgetUsd = 99;
    expect(validatePlan(plan).join("\n")).toMatch(/above the campaign/);
  });

  it("rejects an unknown landing page", () => {
    const plan = clonePlan();
    plan.campaigns[0].adGroups[0].landingPath = "/secret-admin";
    expect(validatePlan(plan).join("\n")).toMatch(/not a known public page/);
  });

  it("rejects unsupportable copy and competitor names", () => {
    const plan = clonePlan();
    plan.campaigns[0].adGroups[0].headlines[0] = "Best guaranteed design API";
    plan.campaigns[0].adGroups[0].redditTitle = "A Figma plugin replacement";
    const issues = validatePlan(plan).join("\n");
    expect(issues).toMatch(/superlative/);
    expect(issues).toMatch(/guarantee/);
    expect(issues).toMatch(/figma/);
  });

  it("rejects a headline that Google would truncate", () => {
    const plan = clonePlan();
    plan.campaigns[1].adGroups[0].headlines[0] = "A".repeat(31);
    expect(validatePlan(plan).join("\n")).toMatch(/headline is 31 characters/);
  });

  it("rejects a daily cap that multiplies past the monthly ceiling", () => {
    const plan = clonePlan();
    plan.guardrails.maxDailySpendUsd = 12;
    expect(validatePlan(plan).join("\n")).toMatch(/14 days × \$12\/day = \$168/);
  });

  it("rejects a Reddit campaign below the platform's $5/day minimum", () => {
    const plan = clonePlan();
    plan.campaigns[0].dailyBudgetUsd = 4;
    expect(validatePlan(plan).join("\n")).toMatch(/Reddit campaigns need at least \$5\/day/);
  });

  it("rejects a Google ad with fewer than five headlines", () => {
    const plan = clonePlan();
    plan.campaigns[1].adGroups[0].headlines.pop();
    expect(validatePlan(plan).join("\n")).toMatch(/5–15 headlines/);
  });
});

describe("ads exports", () => {
  const googleFiles = [
    "google-campaigns.csv",
    "google-locations.csv",
    "google-ad-groups.csv",
    "google-keywords.csv",
    "google-ads.csv",
    "google-negatives.csv",
  ];

  it("writes the complete Google Ads Editor kit and a Reddit worksheet", () => {
    const files = exportFiles(ADS_PLAN);
    expect(files.map((item) => item.name)).toEqual([
      ...googleFiles,
      "reddit-ads-worksheet.csv",
      "utm-links.csv",
      "brief.md",
      "README.md",
      "creatives/reddit-mcp-builders-1200x628.svg",
      "creatives/reddit-mcp-builders-1080x1080.svg",
      "creatives/reddit-agent-devs-1200x628.svg",
      "creatives/reddit-agent-devs-1080x1080.svg",
      "creatives/social-card-1200x630.svg",
    ]);
    expect(file(files, "creatives/reddit-agent-devs-1200x628.svg")).toContain("Stop Re-Prompting for Taste");
    expect(file(files, "README.md")).toContain("invented sample data");
    expect(file(files, "README.md")).toContain("google-locations.csv");
  });

  it("uses Editor's native columns, not a bulk-upload Row Type/Action header", () => {
    const files = exportFiles(ADS_PLAN);
    for (const name of googleFiles) {
      const content = file(files, name);
      expect(content).not.toMatch(/Row Type|^Action|,Action,/m);
    }

    const campaigns = parseCsv(file(files, "google-campaigns.csv"));
    expect(campaigns[0]).toEqual([
      "Campaign",
      "Campaign status",
      "Campaign type",
      "Networks",
      "Budget",
      "Budget type",
      "Bid strategy type",
      "Language",
      "EU political ads",
    ]);
    expect(campaigns).toHaveLength(2);
    expect(campaigns[1]).toMatchObject({
      0: "Tact — high-intent search",
      1: "Paused",
      2: "Search",
      3: "Google Search",
      4: "5.00",
      5: "Daily",
      6: "Manual CPC",
      7: "en",
      8: "No",
    });
  });

  it("targets each location on its own Editor row", () => {
    const locations = parseCsv(file(exportFiles(ADS_PLAN), "google-locations.csv"));
    expect(locations[0]).toEqual(["Campaign", "Location", "Location ID"]);
    expect(locations).toHaveLength(2);
    expect(locations[1]).toEqual(["Tact — high-intent search", "United States", "2840"]);
  });

  it("creates the ad-group parents before keywords and ads reference them", () => {
    const files = exportFiles(ADS_PLAN);
    const groups = parseCsv(file(files, "google-ad-groups.csv"));
    expect(groups[0]).toEqual(["Campaign", "Ad group", "Ad group status", "Max CPC"]);
    const groupCount = ADS_PLAN.campaigns
      .filter((campaign) => campaign.channel === "google_search")
      .reduce((sum, campaign) => sum + campaign.adGroups.length, 0);
    expect(groups).toHaveLength(groupCount + 1);
    const parents = new Set<string>();
    for (const row of groups.slice(1)) {
      expect(row[2]).toBe("Enabled");
      expect(Number(row[3])).toBeGreaterThan(0);
      expect(Number(row[3])).toBeLessThanOrEqual(1);
      parents.add(`${row[0]}\u0000${row[1]}`);
    }

    const keywords = parseCsv(file(files, "google-keywords.csv"));
    expect(keywords[0]).toEqual(["Campaign", "Ad group", "Keyword", "Match Type", "Status", "Final URL"]);
    const expectedKeywords = ADS_PLAN.campaigns
      .filter((campaign) => campaign.channel === "google_search")
      .reduce(
        (sum, campaign) =>
          sum + campaign.adGroups.reduce((groupSum, group) => groupSum + (group.keywords?.length ?? 0), 0),
        0,
      );
    expect(keywords).toHaveLength(expectedKeywords + 1);
    for (const row of keywords.slice(1)) {
      expect(["Exact", "Phrase"]).toContain(row[3]);
      expect(row[4]).toBe("Enabled");
      expect(row[5]).toContain("utm_source=google");
      expect(row[5]).toContain("utm_campaign=google-search-launch");
      expect(parents.has(`${row[0]}\u0000${row[1]}`)).toBe(true);
    }
  });

  it("writes responsive search ads with five headlines and no comment rows", () => {
    const rows = parseCsv(file(exportFiles(ADS_PLAN), "google-ads.csv"));
    expect(rows[0]).toEqual([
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
    ]);
    expect(rows[0][0]).not.toContain("#");
    const groupCount = ADS_PLAN.campaigns
      .filter((campaign) => campaign.channel === "google_search")
      .reduce((sum, campaign) => sum + campaign.adGroups.length, 0);
    expect(rows).toHaveLength(groupCount + 1);
    for (const row of rows.slice(1)) {
      expect(row[2]).toBe("Responsive search ad");
      expect(row[3]).toBe("Enabled");
      expect(row.slice(4, 9).every((headline) => headline.length > 0)).toBe(true);
      expect(row[13]).toContain("utm_source=google");
      expect(row[13]).toContain("utm_campaign=google-search-launch");
    }
  });

  it("writes campaign-level negative keywords with one criterion column", () => {
    const rows = parseCsv(file(exportFiles(ADS_PLAN), "google-negatives.csv"));
    expect(rows[0]).toEqual(["Campaign", "Ad group", "Keyword", "Criterion Type"]);
    expect(rows.length).toBeGreaterThan(5);
    for (const row of rows.slice(1)) {
      expect(row[0]).toBe("Tact — high-intent search");
      expect(row[1]).toBe("");
      expect(row[3]).toBe("Campaign negative");
    }
    const words = rows.slice(1).map((row) => row[2]);
    expect(words).toContain("jobs");
    expect(words).toContain("free download");
  });

  it("uses Reddit's $5 campaign minimum, CBO and a lifetime spend cap", () => {
    const rows = parseCsv(file(exportFiles(ADS_PLAN), "reddit-ads-worksheet.csv"));
    const campaign = rows.find((row) => row[0] === "Campaign")!;
    const adGroups = rows.filter((row) => row[0] === "Ad group");
    expect(campaign[4]).toBe("5.00");
    expect(campaign[5]).toBe("70.00");
    expect(campaign[6]).toBe("Lowest cost");
    expect(campaign[7]).toBe("Paused");
    expect(campaign[13]).toMatch(/CBO on/);
    expect(adGroups).toHaveLength(2);
    for (const row of adGroups) {
      expect(row[4]).toBe("");
      expect(row[9]).toContain("r/");
      expect(row[13]).toMatch(/no separate budget or bid/);
    }
  });

  it("briefs the operator on the split platform caps, native import order and consent caveat", () => {
    const brief = file(exportFiles(ADS_PLAN), "brief.md");
    expect(brief).toContain("$150.00");
    expect(brief).toContain("$140.00");
    expect(brief).toContain("$80.00");
    expect(brief).toContain("$70.00");
    expect(brief).toContain("google-locations.csv");
    expect(brief).toContain("google-negatives.csv");
    expect(brief).toContain("Campaign negative");
    expect(brief).toContain("consent-gated");
    expect(brief).toContain("EU political");
    expect(brief).toContain("Not in this plan");
  });

  it("builds attributed destinations with only the four campaign labels", () => {
    expect(
      buildUtmUrl({
        origin: "https://tact.test/",
        path: "/pricing",
        source: "reddit",
        medium: "paid_social",
        campaign: "reddit-launch",
        content: "mcp-builders",
      }),
    ).toBe(
      "https://tact.test/pricing?utm_source=reddit&utm_medium=paid_social&utm_campaign=reddit-launch&utm_content=mcp-builders",
    );
  });

  it("escapes commas, quotes and newlines in CSV cells", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell(29)).toBe("29");
    expect(toCsv([["a", "b,c"], ["d", 'e"f']])).toBe('a,"b,c"\nd,"e""f"\n');
  });

  it("parses quoted fields without splitting them", () => {
    expect(parseCsv('a,b\n"one, two","say ""hi"""\n')).toEqual([
      ["a", "b"],
      ["one, two", 'say "hi"'],
    ]);
  });
});

describe("metrics", () => {
  it("aggregates rows by campaign and computes the economics", () => {
    const dataset = parseMetricsCsv(SAMPLE_METRICS);
    expect(dataset.days).toBe(2);
    expect(dataset.rows).toBe(3);
    expect(dataset.warnings).toEqual([]);
    const reddit = dataset.campaigns.find((campaign) => campaign.campaign === "reddit-launch")!;
    expect(reddit).toMatchObject({ clicks: 60, spendUsd: 9, signups: 3, paidSignups: 0 });

    const report = readMetrics({
      campaign: "sample",
      impressions: 1000,
      clicks: 50,
      spendUsd: 100,
      signups: 5,
      paidSignups: 1,
      mrrUsd: 29,
    });
    expect(report.cpcUsd).toBe(2);
    expect(report.cpaUsd).toBe(20);
    expect(report.cacUsd).toBe(100);
    expect(report.arpuUsd).toBe(29);
    expect(report.paybackMonths).toBe(3.4483);
    expect(report.roas).toBe(0.29);
  });

  it("rejects malformed or impossible numbers", () => {
    expect(() => parseMetricsCsv("date,campaign\n2026-12-08,x\n")).toThrow(/missing: impressions/);
    expect(() =>
      parseMetricsCsv(
        "date,campaign,impressions,clicks,spend_usd,signups,paid_signups,mrr_usd\n2026-12-08,x,10,11,1,0,0,0\n",
      ),
    ).toThrow(/clicks .* exceed impressions/);
    expect(() =>
      parseMetricsCsv(
        "date,campaign,impressions,clicks,spend_usd,signups,paid_signups,mrr_usd\n2026-12-08,x,10,5,-1,0,0,0\n",
      ),
    ).toThrow(/non-negative/);
    expect(() =>
      parseMetricsCsv(
        "date,campaign,impressions,clicks,spend_usd,signups,paid_signups,mrr_usd\n08/12/2026,x,10,5,1,0,0,0\n",
      ),
    ).toThrow(/YYYY-MM-DD/);
  });

  it("accepts first-touch signups above clicks and records a data note", () => {
    const dataset = parseMetricsCsv(
      "date,campaign,impressions,clicks,spend_usd,signups,paid_signups,mrr_usd\n2026-12-08,reddit-launch,100,2,1,3,0,0\n",
    );
    expect(dataset.warnings[0]).toMatch(/signups \(3\) exceed clicks \(2\)/);
    const review = reviewMetrics(ADS_PLAN, dataset);
    expect(review.warnings[0]).toMatch(/first-touch/i);
    expect(review.reports[0].signups).toBe(3);
  });

  it("collects early, pauses waste and holds a good CPA without paid proof", () => {
    const early = reviewMetrics(ADS_PLAN, parseMetricsCsv(SAMPLE_METRICS));
    expect(early.decisions.find((decision) => decision.campaign === "google-search-launch")?.action).toBe("collect");
    expect(early.decisions.find((decision) => decision.campaign === "reddit-launch")?.action).toBe("hold");
    expect(early.totals).toMatchObject({ spendUsd: 14, clicks: 70, signups: 3, paidSignups: 0 });
  });

  it("pauses a campaign that spent with no signups", () => {
    const csv = `date,campaign,impressions,clicks,spend_usd,signups,paid_signups,mrr_usd
2026-12-08,reddit-launch,2000,80,61.00,0,0,0
`;
    const review = reviewMetrics(ADS_PLAN, parseMetricsCsv(csv));
    const decision = review.decisions.find((item) => item.campaign === "reddit-launch")!;
    expect(decision.action).toBe("pause");
    expect(decision.reason).toMatch(/no signups/);
  });

  it("pauses a campaign whose CPA is far past the target", () => {
    const csv = `date,campaign,impressions,clicks,spend_usd,signups,paid_signups,mrr_usd
2026-12-08,reddit-launch,3000,120,200.00,2,0,0
`;
    const review = reviewMetrics(ADS_PLAN, parseMetricsCsv(csv));
    expect(review.decisions.find((item) => item.campaign === "reddit-launch")?.action).toBe("pause");
  });

  it("scales only with paying accounts and only when the total cap allows it", () => {
    const csv = `date,campaign,impressions,clicks,spend_usd,signups,paid_signups,mrr_usd
2026-12-08,reddit-launch,2500,100,20.00,10,2,58.00
2026-12-21,reddit-launch,0,0,0,0,0,0
`;
    // The default $10/day cap covers the plan's two $5 campaigns, so a raise
    // must be a reallocation, not a third dollar.
    const held = reviewMetrics(ADS_PLAN, parseMetricsCsv(csv));
    const heldDecision = held.decisions.find((item) => item.campaign === "reddit-launch")!;
    expect(heldDecision.action).toBe("hold");
    expect(heldDecision.reason).toMatch(/exceed the \$10\/day cap/);
    expect(heldDecision.reason).toMatch(/Reallocate/);

    // With an explicitly raised cap, the same evidence produces a scale.
    const roomy = clonePlan();
    roomy.guardrails.maxDailySpendUsd = 11.25;
    roomy.guardrails.maxMonthlySpendUsd = 160;
    const scaled = reviewMetrics(roomy, parseMetricsCsv(csv));
    const decision = scaled.decisions.find((item) => item.campaign === "reddit-launch")!;
    expect(decision.action).toBe("scale");
    expect(decision.suggestedDailyBudgetUsd).toBe(6.25);
    expect(scaled.alerts).toEqual([]);
  });

  it("flags an unknown campaign and an over-cap month", () => {
    const csv = `date,campaign,impressions,clicks,spend_usd,signups,paid_signups,mrr_usd
2026-12-08,unknown-campaign,100,10,400.00,5,1,29.00
`;
    const review = reviewMetrics(ADS_PLAN, parseMetricsCsv(csv));
    expect(review.decisions.some((decision) => decision.action === "review")).toBe(true);
    expect(review.alerts.join("\n")).toMatch(/exceeds the \$150 monthly cap/);
  });
});
