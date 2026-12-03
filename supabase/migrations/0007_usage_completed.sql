-- Taste — mark completed calls
-- Run after 0006_reserve_usage.sql.
--
-- A billable usage row is inserted as a quota hold before the tool runs. That
-- row is not a successful call: a failed handler releases it. Activation and
-- the recent-calls list must only count work that finished, so completion is
-- recorded explicitly.
--
-- Rows written before this migration are backfilled: failures were released, so
-- the surviving rows are the calls that completed. A row stranded by a crash
-- between reservation and release is counted as completed by this backfill; it
-- is the one documented conservative inaccuracy (G8).

alter table public.usage_logs add column if not exists completed_at timestamptz;

update public.usage_logs
  set completed_at = created_at
  where completed_at is null;

create index if not exists usage_logs_user_completed_idx
  on public.usage_logs (user_id, created_at desc)
  where completed_at is not null;
