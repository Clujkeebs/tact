-- Taste — atomic monthly quota reservation
-- Run after 0005_analytics.sql.
--
-- Check-then-insert in application code lets two concurrent calls both pass at
-- the last unit of quota. This function serialises the count and the insert on
-- a per-account, per-month advisory lock, so exactly one caller can take the
-- final unit.
--
-- The row is inserted before the tool runs and carries the real token and
-- latency numbers once the call succeeds. A failed call is released by the
-- application, restoring the unit.

create or replace function public.reserve_usage(
  p_user_id uuid,
  p_period text,
  p_limit integer,
  p_tool text,
  p_api_key_id uuid,
  p_created_at timestamptz
)
returns table (id uuid, allowed boolean, used integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_used integer;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext(p_user_id::text || ':' || p_period));

  select count(*) into v_used
    from usage_logs
    where user_id = p_user_id
      and period_month = p_period
      and billable;

  if v_used >= p_limit then
    return query select null::uuid, false, v_used;
    return;
  end if;

  insert into usage_logs (user_id, api_key_id, tool, period_month, created_at, billable)
    values (p_user_id, p_api_key_id, p_tool, p_period, p_created_at, true)
    returning usage_logs.id into v_id;

  return query select v_id, true, v_used + 1;
end;
$$;

grant execute on function public.reserve_usage(uuid, text, integer, text, uuid, timestamptz) to service_role;
revoke all on function public.reserve_usage(uuid, text, integer, text, uuid, timestamptz)
  from public, anon, authenticated;
