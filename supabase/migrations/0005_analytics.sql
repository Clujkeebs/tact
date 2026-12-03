-- Taste — consent-gated product analytics
--
-- The site records four first-party product events, and only after the account
-- holder has granted analytics consent in the banner:
--   signup, first_api_call, upgrade_click, upgrade_success.
--
-- Security model:
--   * Consent lives on public.users so server-side events (an agent's API call
--     carries no browser cookie) can be gated by the same choice.
--   * analytics_events has RLS enabled with no policies: service role only.
--   * dedupe_key is unique, so retries and repeated dashboard loads cannot
--     double count "once per account" funnel steps.

alter table public.users
  add column if not exists analytics_consent boolean not null default false;

comment on column public.users.analytics_consent is
  'Set only by the consent banner. Server-side analytics events are skipped unless true.';

create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name in ('signup', 'first_api_call', 'upgrade_click', 'upgrade_success')),
  user_id uuid references public.users(id) on delete set null,
  dedupe_key text unique,
  properties jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists analytics_events_name_created_idx
  on public.analytics_events (name, created_at desc);
create index if not exists analytics_events_user_idx
  on public.analytics_events (user_id);

alter table public.analytics_events enable row level security;

-- No policies on purpose: service_role only. Nothing in the product reads these
-- rows at request time, and the anon key must never see funnel data.

comment on table public.analytics_events is
  'Consent-gated first-party product events. Service-role only.';
