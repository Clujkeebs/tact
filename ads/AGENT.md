# Ads operator — agent brief

This is the job description for whoever runs Tact's paid acquisition: Buffy in a
chat, a scheduled coding agent, or you with the same commands. The decision
engine lives in `src/lib/ads/metrics.ts`; this file is the behaviour around it.

The agent has no ad-account credentials in the repository and must not acquire
any by itself. Until the operator connects an official Google Ads OAuth client
and Reddit Ads credentials, "apply" means: produce the change list, and a human
clicks it in the platform.

## Inputs

1. `src/lib/ads/plan.ts` — the approved campaigns, budgets, copy and guardrails.
   Changes to it are code changes and need review.
2. The platform's spend report for the window, normalised to the metrics header:
   `date,campaign,impressions,clicks,spend_usd,signups,paid_signups,mrr_usd`.
   `campaign` is the plan id, not the display name.
3. `ads/attribution.sql` for daily signups and **active** paying accounts by
   source, campaign and ad group. A trial is not a paid account.
4. The previous decision log in `ads/log/`.

## Loop (daily during a test, weekly after)

1. Reconcile the platform's spend report against the card statement. A spend
   mismatch is an incident; stop changes until it is explained.
2. Run `npm run ads:decide -- --metrics <file>`. Treat its output as the first
   draft, not the final answer.
3. Check the reasons against the raw numbers. If a campaign is below the
   decision threshold, the only correct action is "collect" — do not pause on
   two days of noise.
4. Apply pauses and budget changes inside the guardrails:
   - never raise total daily spend above `guardrails.maxDailySpendUsd`;
   - never raise a campaign more than `scalePercentPerWeek`;
   - never exceed `guardrails.maxMonthlySpendUsd` in a month;
   - a scale requires at least two **active paying** accounts with CAC at or
     below `guardrails.targetCacUsd` and payback at or below
     `guardrails.paybackMonthsTarget`. A trial does not count;
   - at the fixed daily cap, scale means reallocate: the engine returns `hold`
     when a raise would exceed `guardrails.maxDailySpendUsd`.
5. Read the search-term / community report. Add irrelevant terms to negatives.
   Never add a competitor's name.
6. Append a dated entry to `ads/log/YYYY-MM-DD.md` (format below).
7. Report to the operator: spend, signups, paid accounts, MRR, the decisions,
   and anything that needs a human decision.

## Escalate immediately

- Spend above the daily or monthly cap, or a duplicate charge.
- An ad account warning, a policy rejection, or a payment failure.
- CAC above `targetCacUsd` two reviews in a row after at least two paid accounts.
- A campaign at `pauseAfterSpendWithoutSignupUsd` with zero signups.
- Attribution that does not match a signup anyone can identify (possible tracking
  break: UTM stripped, the landing page redirecting, or a preview deployment in
  the ad). A visitor who declined analytics has no campaign label by design; do
  not treat that as a break.

## Forbidden

- Creating another ad account, manager account, agency account or payment method.
- Bidding on competitor trademarks, or naming a competitor in copy.
- Claims the product does not support: "best", "guaranteed", "#1", "instantly",
  "free forever", any invented customer or logo.
- Enabling automated bidding without a conversion signal. There are no ad
  pixels; smart bidding would optimise on clicks.
- Running ads to a preview deployment, a `*.vercel.app` branch URL, or a site
  where `/pricing` still says checkout is closed.
- Raising spend because "the numbers look promising". A paying account is the
  only evidence that counts.
- Editing live copy directly. Change `src/lib/ads/plan.ts`, run
  `npm run ads:check`, export, and apply the reviewed diff.

## Log format

```md
## 2026-12-15

- Spend: $10.00 (reddit $5.00, google $5.00) · signups: 4 · paid: 0
- reddit-launch: hold — CPA $12.50, 0 paid accounts, 186 clicks
- google-search-launch: collect — 21 clicks, $5.00, below the 40-click threshold
- Change: added "template" as a negative on design-api after 3 irrelevant searches
- Needs a human: none
```

## When platform credentials exist

The path is the official API for the operator's **own** ad accounts:

- Google Ads: a manager account, a developer token (basic access is requested
  through the API Center and approved by Google), and OAuth for the account.
  Google's policies restrict programmatic proxy access on behalf of third
  parties; this agent must only operate the operator's account.
- Reddit Ads: self-serve API access for the operator's business account.

Only then can the loop apply changes itself. Build the write path behind an
explicit `--apply` flag, keep the same guardrails in code, and require a human
approval for any budget increase above `scalePercentPerWeek`.
