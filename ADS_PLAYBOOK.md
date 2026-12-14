# Tact ads playbook

Tact sells a $7–19/month API to developers. Paid acquisition is therefore a
narrow, budgeted experiment — not a growth engine you can leave running. This
playbook is the operating manual: what to run, what it may cost, how a signup is
attributed, when to stop, and what has to be true before a single dollar is
spent.

The code that supports it is tested and in this repository:

| Piece | Where | What it does |
| --- | --- | --- |
| Campaign plan | `src/lib/ads/plan.ts` | Campaigns, budgets, copy, keywords, communities, guardrails |
| Policy and budget checks | `src/lib/ads/policy.ts` | Rejects copy Google would reject and budgets the plan cannot afford |
| Platform exports | `src/lib/ads/exports.ts` | Google Ads Editor CSVs, Reddit worksheet, UTM links, human brief |
| Decision engine | `src/lib/ads/metrics.ts` | Joins spend to signups and paid accounts; recommends pause/hold/scale |
| CLI | `scripts/ads.ts` | `plan`, `check`, `export`, `links`, `decide`, `report` |
| Operator brief | `ads/AGENT.md` | The job description for Buffy or a scheduled agent |
| Attribution query | `ads/attribution.sql` | Signups, paying accounts and MRR by source, campaign and ad group |
| Sample metrics | `ads/metrics.example.csv` | Invented data so the engine can be exercised today |

## Who runs it: Buffy, or a dedicated ads agent?

Use Buffy. A separate always-on ads agent is the wrong first purchase at this
stage, for three concrete reasons:

1. **There is no conversion signal to optimise against.** The site sets no ad
   pixels and stores no click id. Google and Reddit cannot see a signup, so
   automated bidding would optimise for clicks. Manual CPC plus a weekly,
   written decision is the honest setup. The decision engine here is that
   "agent brain" — deterministic, auditable and tested, rather than a model
   guessing at spend.
2. **Platform API access is a project, not a checkbox.** Google Ads requires a
   developer token requested through the API Center and OAuth for the account;
   Reddit requires API access for the business account. Google's policies also
   restrict programmatic proxy access on behalf of other people — an agent may
   operate the advertiser's own account, not run ads for third parties.
3. **The budget does not support autonomy.** At $10/day, a bad automated change
   costs a meaningful fraction of the test before anyone notices. A human
   approving a short change list takes minutes.

So: `ads/AGENT.md` is the operator's job description, the CLI is its calculator,
and you approve the spend changes. When OAuth and a developer token exist, the
same brief can run on a schedule with an `--apply` path; that is a later build,
not a prerequisite for learning whether ads work.

## Before spending anything

Ads to a product that cannot take money is a donation. All four must be true:

1. **Production is the current build.** The campaign links point at
   `https://tact-clujkeebs-projects.vercel.app`. Run `npm run launch:check -- --url
   https://tact-clujkeebs-projects.vercel.app`; all 14 checks must pass.
2. **Checkout is open.** `/pricing` must not show the "checkout is not open"
   notice. That needs `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`,
   `STRIPE_PRICE_PRO` and `STRIPE_PRICE_BUILDER` on the Vercel project, both
   prices recurring monthly in USD, and the webhook pointed at
   `/api/stripe/webhook`.
3. **Attribution works on production.** Open a campaign link, allow analytics,
   sign up, and confirm `users.acquisition` holds the source/campaign labels. If
   the column is empty, stop: every dollar spent would be unmeasurable. The
   column is migration `0010_acquisition.sql`, live since 7 December;
   `npm run db:verify` proves the SQL and `npm run launch:check` proves the
   deployed origin. Attribution shares the analytics consent, so a visitor who
   declines is never counted: treat the app's signup number as a floor. The
   `tact_acq` cookie is first-party and unsigned; a visitor can only
   misattribute their own signup, never another account's. Keep Stripe and the
   platform's own report as the money source of truth.
4. **A support address you read is published.** `/terms` and `/privacy` show
   `SUPPORT_EMAIL` (default `support@tactmcp.com`). Billing replies are part of
   the product.

## The economics, without optimism

At a $20 target CPA per signup, the CAC depends entirely on how many signups
become paying accounts:

| Signup → paid | CAC per paid account | Payback at Pro $7/mo | Payback at Builder $19/mo |
| ---: | ---: | ---: | ---: |
| 10% | $200 | 28.6 months | 10.5 months |
| 20% | $100 | 14.3 months | 5.3 months |
| 30% | $67 | 9.6 months | 3.5 months |
| 50% | $40 | 5.7 months | 2.1 months |

Read that table before choosing a channel. **Paid traffic only makes sense if it
produces Builder accounts.** A $7 Pro subscriber cannot repay a realistic Google
click; a $19 Builder can, and a team on Builder can repay several. If the first
cycle produces only Pro signups, the correct decision is to stop, not to scale.

The $20 CPA / $60 CAC / 3-month payback targets in `src/lib/ads/plan.ts` come
from that arithmetic. They are not industry averages; they are the numbers this
product can survive. Read the table honestly: a 30% signup-to-paid rate produces
a **$67** CAC, above the $60 target, so 30% is a warning, not proof. At a $20 CPA,
$60 needs **33.3%**, which clears the target and a three-month payback on Builder
(about 2.1 months); 50% is the comfortable case, not the only one. Pro never
clears a three-month payback at this CAC. That is why the plan will not scale on
Pro-only evidence.

## The two channels worth testing

Benchmarks below are published industry ranges, not guarantees. Verify them
against your own account before raising anything.

**Reddit Ads — $5/day campaign minimum.** Community targeting reaches agent
builders without job-title data. The plan runs one campaign at $5/day with CBO
on, two ad groups and a $70 lifetime spend cap. Reported B2B CPCs sit roughly in
the $0.45–$1.75 range; one public $2K test reportedly produced 17 signups (about
$117 each), which is exactly the kind of result the pause rule exists for. Reddit
can overspend a daily budget by 20%, so on Reddit the campaign spend cap — not the
daily number — is the hard limit; the corresponding Google limit is the account
monthly cap in the setup checklist. Not every community is ad-eligible; confirm
each one in the ad group rather than assuming.

**Google Search — exact and phrase only, manual CPC, capped at $0.95.** Published
B2B non-brand search has averaged around $5.34 CPC; a developer-tools cut has
been reported near $7.50 with a 4.8% landing-page conversion rate and roughly
$130 per lead. At those prices a $20 signup cannot exist, so the plan does **not**
bid them: $20 × 4.8% ≈ $0.96 is the ceiling. At $5/day and a $0.95 bid the
campaign can buy about 73 clicks across 14 days, enough for the 40-click
decision threshold. If the auction clears above $0.95 it will not deliver; that
is a valid demand result, not a reason to raise the bid past the CAC maths.

**Not in this test:** Meta (its own guidance implies a daily budget around ten
times the target cost per result — $200/day at a $20 CPA), LinkedIn (higher daily
minimums and CPCs than the whole budget), X (no minimum, but purchase intent is
poor for a developer API), and display/developer networks (worth a later test
once a message converts). None of them fit $150.

## One cycle, not a campaign

The plan is **$10/day for 14 days: $140, with a $150 ceiling**. That is one
cycle. The $150 is enforced by the two platform caps, not by the CSV: set
Google's account-level monthly limit to **$80** and Reddit's lifetime spend cap
to **$70**. Their sum is the ceiling. The daily guardrail is $10, not $12: 14 ×
$12 would be $168, outside both the test budget and the ceiling. Run a second cycle only if the first produced at least one paying account
inside the CAC target; otherwise the message, the landing page or the channel is
wrong, and more spend will not tell you which.

At the end of 14 days you should be able to answer:

- Which source produced the most signups per dollar?
- Did any of them produce a paying account, and at what CAC?
- Which ad group's clicks turned into accounts (UTM `utm_content`)?
- What did the search-term and community reports say about intent?

If those answers are "no idea", the attribution is broken, not the ads.

## Setup checklist

1. Create a Reddit Ads account and a Google Ads account under the same business
   identity as the Stripe account. Add one payment method to each. Do not create
   a second account or an agency account.
2. Run `npm run ads:check`. It must print `Plan OK` and list zero policy findings.
3. Run `npm run ads:export`. It writes `ads/out/google-campaigns.csv`,
   `google-locations.csv`, `google-ad-groups.csv`, `google-keywords.csv`,
   `google-ads.csv`, `google-negatives.csv`, `reddit-ads-worksheet.csv`,
   `utm-links.csv`, a human `brief.md` and a kit `README.md`.
4. Google: import the six CSVs into Google Ads Editor **in that order**, review
   the preview and any policy warnings, apply, and leave the campaign **paused**.
   Set the account-level monthly spending limit to **$80** first. The files use
   Editor's native columns (no `Row Type`/`Action`), locations are their own rows
   (United States, ID 2840), negative keywords are campaign-level, and the campaign
   row declares no EU political advertising, targets `en`, and imports at manual
   CPC with capped bids.
5. Reddit: create the campaign from the worksheet with CBO on, $5/day and the
   $70 lifetime spend cap. Verify every community is eligible; replace one rather
   than silently running with fewer.
6. Open every destination in `utm-links.csv`. They must be the production
   origin, load the intended page, and keep the UTM parameters.
7. Enable **one** campaign. Do not start both on the same day; a shared lift in
   signups would not tell you which one worked.

## The operating loop

**Daily (5 minutes):** check spend is under the daily cap, there is no account
warning and no payment failure. Do not change bids or budgets on one day of data.

**Every 7 days:**

1. Export spend and clicks per campaign from each platform into one CSV with this
   exact header:

   ```csv
   date,campaign,impressions,clicks,spend_usd,signups,paid_signups,mrr_usd
   ```

   `campaign` is the plan id (`reddit-launch`, `google-search-launch`), not the
   display name. `signups`, `paid_signups` and `mrr_usd` come from
   `ads/attribution.sql`, which returns one row per day/source/campaign/ad group.
   Only `active` subscriptions count as paid; a trial is not revenue. First-touch
   signups may exceed clicks in the same window, and the CLI records that as a
   data note rather than rejecting the export.

2. Run the guardrails:

   ```bash
   npm run ads:decide -- --metrics ads/metrics/2026-12-15.csv
   ```

   It writes `ads/out/decisions.md` and prints the same review. Exit code 1 means
   there is a guardrail alert to read, not that the command failed.

3. Apply the pause/hold/scale decisions inside the guardrails. A scale requires
   at least two paying accounts, CAC ≤ $60 and payback ≤ 3 months. Never raise
   the total daily spend above $10 or the month above $150. At the $10 cap a
   scale is a reallocation: the engine returns `hold` with that reason rather
   than pretending a third dollar exists.

4. Read the search-term and community reports. Add irrelevant terms to negatives.
   Never add a competitor's name.

5. Log the review in `ads/log/YYYY-MM-DD.md` using the format in
   `ads/AGENT.md`.

## Stop rules

Pause a campaign immediately when any of these is true:

- It spent `pauseAfterSpendWithoutSignupUsd` ($60) with zero attributed signups.
- Its CPA is past 2.5× the $20 target.
- It has a policy rejection or a payment failure you cannot explain.
- The destination URL stops resolving, loses its UTM labels, or points at a
  preview deployment.
- Total spend reaches $150, or any day reaches $10.

Walk away from the whole test when the 14 days end without a paying account in
the CAC target. That is a result, not a failure: the product's growth has to come
from the free tools, docs, SEO and the agent ecosystem, and the $150 bought a
clear answer about paid acquisition.

## When platform credentials exist

The clean automation path, in order:

1. Google Ads: manager account → developer token (basic access) → OAuth for the
   advertiser account. Build `--apply` behind the same guardrail checks.
2. Reddit Ads: business-account API access → campaign and report endpoints.
3. Add a consent-gated conversion signal (pixel or offline conversion upload)
   before enabling any automated bidding. Without it, smart bidding is a random
   number generator with a budget.
4. Keep the human approval for any increase above `scalePercentPerWeek` (25%).

Never put ad passwords, OAuth refresh tokens or developer tokens in this
repository. They belong in the deployment's secret store, not in a file, a log or
a chat message.
