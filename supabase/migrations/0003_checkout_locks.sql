-- Taste — per-account Checkout lock
-- Run after 0002_stripe_events.sql.
--
-- Stripe idempotency keys collapse identical requests, but two different-plan
-- clicks can still race. This row-level lock serialises Checkout creation across
-- serverless instances. A crashed holder releases automatically after its TTL.

create table if not exists public.checkout_locks (
  user_id uuid primary key references public.users(id) on delete cascade,
  locked_until timestamptz not null
);

alter table public.checkout_locks enable row level security;
-- No policies: the lock is server-only.

create or replace function public.claim_checkout_lock(p_user_id uuid, p_ttl_seconds int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into checkout_locks (user_id, locked_until)
  values (p_user_id, now() + make_interval(secs => p_ttl_seconds))
  on conflict (user_id) do update
    set locked_until = excluded.locked_until
    where checkout_locks.locked_until < now();

  return found;
end;
$$;

-- The app uses the service role; make the privileges explicit so projects with
-- automatic grants disabled still work.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.checkout_locks to service_role;
grant execute on function public.claim_checkout_lock(uuid, int) to service_role;

revoke all on function public.claim_checkout_lock(uuid, int) from public, anon, authenticated;
