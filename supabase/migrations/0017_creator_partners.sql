-- Draft only. No grants, prices, accounts or historical backfill.
set local lock_timeout = '5s';
create table if not exists public.creator_partners (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid unique references public.users(id) on delete set null,
  channel varchar(200) not null,
  code uuid unique default gen_random_uuid(),
  state text not null default 'pending' check (state in ('pending','approved','declined','paused','erased')),
  created_at timestamptz not null default now(),
  revision integer not null default 0
);
create table if not exists public.partner_visits (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.creator_partners(id),
  clicked_at timestamptz not null default now(),
  expires_at timestamptz not null,
  buyer_id uuid unique references public.users(id) on delete set null,
  joined_at timestamptz,
  rate_bps integer check (rate_bps between 1 and 10000),
  months integer check (months between 1 and 60),
  hold_days integer check (hold_days between 1 and 365)
);
create index if not exists partner_visit_owner on public.partner_visits(partner_id);
create table if not exists public.partner_sales (
  invoice_hash text primary key,
  charge_hash text unique not null,
  visit_id uuid not null references public.partner_visits(id),
  paid_at timestamptz not null,
  period_start timestamptz not null,
  gross_cents integer not null check (gross_cents >= net_cents),
  unique(visit_id,period_start),
  net_cents integer not null check (net_cents > 0)
);
create index if not exists partner_sales_by_visit on public.partner_sales(visit_id,paid_at);
-- Reversals may arrive before the invoice. Never keep webhook bodies.
create table if not exists public.partner_adjustments (
  charge_hash text primary key,
  refunded integer not null default 0 check (refunded >= 0),
  disputed_cents integer check (disputed_cents >= 0),
  dispute text check (dispute in ('open','lost','won')),
  updated_at timestamptz not null default now()
);
create table if not exists public.partner_actions (
  partner_id uuid references public.creator_partners(id) not null,
  revision integer not null,
  actor uuid references public.users(id) on delete set null,
  recorded_at timestamptz not null default now(),
  action text not null check (action in ('approved','declined','paused','payout')),
  amount integer,
  receipt_hash text unique,
  primary key(partner_id,revision),
  check ((action='payout' and amount is not null and amount>0 and receipt_hash is not null)
      or (action<>'payout' and amount is null and receipt_hash is null))
);
create unique index if not exists one_partner_month on public.partner_actions
  (partner_id,date_trunc('month',recorded_at at time zone 'UTC')) where action='payout';

do $$ declare t text; begin
  foreach t in array array['creator_partners','partner_visits','partner_sales','partner_adjustments','partner_actions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- Keep de-identified ledger continuity even when an older app tombstones a user.
create or replace function public.erase_partner_identity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.creator_partners set owner_id=null, channel='', code=null, state='erased' where owner_id=old.id;
  update public.partner_visits set buyer_id=null where buyer_id=old.id;
  update public.partner_actions set actor=null where actor=old.id;
  return null;
end;
$$;
revoke all on function public.erase_partner_identity() from public;
create or replace trigger partner_on_delete after update of deleted_at on public.users
for each row when (old.deleted_at is null and new.deleted_at is not null)
execute function public.erase_partner_identity();
