-- Tact — waitlist and contact leads
--
-- Two public forms write here: the paid-plan waitlist on /pricing (while
-- checkout is closed) and the contact form on /contact. The operator reads them
-- on /admin (ADMIN_EMAILS) or exports CSV.
--
-- Security model:
--   * server-only: RLS enabled with no policies; the anon key never sees a lead;
--   * one waitlist row per address (partial unique index on the lowercased
--     email), so a repeat sign-up is a no-op rather than a duplicate;
--   * bounded columns, so a form cannot be used to store arbitrary blobs;
--   * a lead whose address belongs to a deleted account is removed with it.

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('waitlist', 'contact')),
  email text not null check (char_length(email) between 3 and 254),
  name text check (char_length(name) <= 80),
  topic text check (topic in ('support', 'sales', 'partnership', 'press', 'security', 'other')),
  plan text check (plan in ('pro', 'builder')),
  message text check (char_length(message) <= 4000),
  source text check (char_length(source) <= 200),
  status text not null default 'new' check (status in ('new', 'done')),
  created_at timestamptz not null default now()
);

create unique index if not exists leads_waitlist_email_idx
  on public.leads (email) where kind = 'waitlist';
create index if not exists leads_kind_created_idx
  on public.leads (kind, created_at desc);

alter table public.leads enable row level security;
-- No policies: server-only.

grant select, insert, update, delete on public.leads to service_role;

comment on table public.leads is
  'Waitlist sign-ups and contact messages from public forms. Service-role only; emails are stored lowercased.';
