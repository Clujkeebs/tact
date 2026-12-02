-- Taste — initial schema
-- Run in the Supabase SQL editor, or with `supabase db push`.
--
-- Security model:
--   * The application talks to Postgres with the service-role key from server code
--     only (route handlers, webhooks). The service role bypasses RLS.
--   * RLS is enabled everywhere and grants authenticated users read access to
--     their own rows, so a leaked anon key cannot read another tenant's data even
--     if a future client-side query is added.
--   * Users are read-only to clients. The service role owns every write: a
--     client-writable row could retarget `stripe_customer_id` (billing takeover)
--     or change `email` (pre-hijacking a future sign-up).
--   * `cache` has RLS enabled with no policies: only the service role can touch it.

create extension if not exists "pgcrypto";

-- --------------------------------------------------------------------------- --
-- users
-- --------------------------------------------------------------------------- --
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  stripe_customer_id text unique,
  created_at timestamptz not null default now()
);

comment on table public.users is 'One row per human account. id matches auth.users.id when Supabase Auth is used.';

-- --------------------------------------------------------------------------- --
-- api_keys (only the HMAC digest is stored)
-- --------------------------------------------------------------------------- --
create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null default 'default',
  key_hash text not null unique,
  key_prefix text not null,
  last_four text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

create index if not exists api_keys_user_idx on public.api_keys (user_id);
create index if not exists api_keys_active_idx on public.api_keys (user_id) where revoked_at is null;

comment on column public.api_keys.key_hash is 'HMAC-SHA256(key, pepper). The plaintext key is never persisted.';

-- --------------------------------------------------------------------------- --
-- subscriptions
-- --------------------------------------------------------------------------- --
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'pro', 'builder')),
  status text not null default 'active' check (
    status in ('active', 'trialing', 'past_due', 'canceled', 'incomplete', 'incomplete_expired', 'unpaid', 'paused')
  ),
  stripe_customer_id text,
  stripe_subscription_id text,
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists subscriptions_customer_idx on public.subscriptions (stripe_customer_id);

-- --------------------------------------------------------------------------- --
-- usage_logs (one row per tool call; billable=false for cache hits)
-- --------------------------------------------------------------------------- --
create table if not exists public.usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  api_key_id uuid references public.api_keys(id) on delete set null,
  tool text not null,
  tokens_in integer not null default 0,
  tokens_out integer not null default 0,
  latency_ms integer not null default 0,
  cached boolean not null default false,
  billable boolean not null default true,
  period_month text not null,
  created_at timestamptz not null default now()
);

create index if not exists usage_logs_quota_idx on public.usage_logs (user_id, period_month, billable);
create index if not exists usage_logs_user_created_idx on public.usage_logs (user_id, created_at desc);

-- --------------------------------------------------------------------------- --
-- cache (deterministic tool output, TTL enforced on read)
-- --------------------------------------------------------------------------- --
create table if not exists public.cache (
  key text primary key,
  tool text not null,
  output jsonb not null,
  hits integer not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists cache_expires_idx on public.cache (expires_at);

-- --------------------------------------------------------------------------- --
-- Row Level Security
-- --------------------------------------------------------------------------- --
alter table public.users enable row level security;
alter table public.api_keys enable row level security;
alter table public.subscriptions enable row level security;
alter table public.usage_logs enable row level security;
alter table public.cache enable row level security;

drop policy if exists users_select_own on public.users;
create policy users_select_own on public.users for select using (auth.uid() = id);

drop policy if exists users_update_own on public.users;
-- No update/insert/delete policy for clients. Revoke the privilege as well, so
-- the intent survives a future policy added by mistake.
revoke update on public.users from anon, authenticated;

drop policy if exists api_keys_select_own on public.api_keys;
create policy api_keys_select_own on public.api_keys for select using (auth.uid() = user_id);

drop policy if exists subscriptions_select_own on public.subscriptions;
create policy subscriptions_select_own on public.subscriptions for select using (auth.uid() = user_id);

drop policy if exists usage_logs_select_own on public.usage_logs;
create policy usage_logs_select_own on public.usage_logs for select using (auth.uid() = user_id);

-- cache: no policies on purpose. service_role only.

-- --------------------------------------------------------------------------- --
-- Optional: keep updated_at honest on subscriptions
-- --------------------------------------------------------------------------- --
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists subscriptions_touch_updated_at on public.subscriptions;
create trigger subscriptions_touch_updated_at
  before update on public.subscriptions
  for each row execute function public.touch_updated_at();
