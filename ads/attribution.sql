-- Tact — paid-attribution report
--
-- Run against the production database (Neon) after ads have produced signups.
-- It reads the first-touch snapshot stored at signup, so a campaign keeps credit
-- even if the person returns through a different link later.
--
-- Grain: one row per day, source, medium, campaign and ad group. That is the same
-- grain the platform metrics CSV uses, so the two can be joined on `date` and
-- `campaign`. Signups are first-touch and can legitimately exceed a platform's
-- clicks in the same window: the click may be older than the reporting window.
--
-- `paid_accounts` and `mrr_usd` count only subscriptions with status = 'active'.
-- A trial is not revenue, and `past_due` is not a paying account either; the
-- decision engine requires paid proof before it will recommend a budget increase.
--
-- Prices mirror src/lib/plans.ts at the time this file was written. Update them
-- when prices change; otherwise the MRR column is wrong.
--
-- Read-only. Safe to run from a SQL console or `psql "$DATABASE_URL" -f ads/attribution.sql`.

with attributed as (
  select
    date_trunc('day', u.created_at)::date                       as date,
    u.id                                                        as user_id,
    coalesce(nullif(u.acquisition->>'source', ''), '(direct or unknown)') as source,
    coalesce(nullif(u.acquisition->>'medium', ''), '(none)')    as medium,
    coalesce(nullif(u.acquisition->>'campaign', ''), '(none)')  as campaign,
    coalesce(nullif(u.acquisition->>'content', ''), '(none)')   as ad_group
  from public.users u
  where u.deleted_at is null
    and u.created_at >= now() - interval '30 days'
),
billing as (
  select
    s.user_id,
    count(*) filter (
      where s.status = 'active' and s.plan in ('pro', 'builder')
    )::int                                                      as paid_accounts,
    coalesce(sum(
      case
        when s.status = 'active' and s.plan = 'pro' then 9
        when s.status = 'active' and s.plan = 'builder' then 29
        else 0
      end
    ), 0)::numeric                                              as mrr_usd
  from public.subscriptions s
  group by s.user_id
)
select
  a.date,
  a.source,
  a.medium,
  a.campaign,
  a.ad_group,
  count(*)::int                                                 as signups,
  coalesce(sum(b.paid_accounts), 0)::int                        as paid_accounts,
  coalesce(sum(b.mrr_usd), 0)::numeric                          as mrr_usd
from attributed a
left join billing b on b.user_id = a.user_id
group by 1, 2, 3, 4, 5
order by 1 desc, paid_accounts desc, signups desc;
