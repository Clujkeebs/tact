-- Taste — Stripe webhook idempotency
-- Run after 0001_init.sql.
--
-- Stripe delivers events at least once and does not guarantee ordering. An event
-- is claimed as `processing`, the handler runs, then it is marked `done`. A
-- handler failure deletes the row so Stripe's retry can run; a row stuck in
-- `processing` for more than five minutes is reclaimable after a crash.

create table if not exists public.stripe_events (
  id text primary key,
  type text not null,
  status text not null default 'processing' check (status in ('processing', 'done')),
  claimed_at timestamptz not null default now(),
  processed_at timestamptz
);

create index if not exists stripe_events_claimed_idx on public.stripe_events (claimed_at desc);

alter table public.stripe_events enable row level security;
-- No policies on purpose: only the service role (server code) may read or write.
