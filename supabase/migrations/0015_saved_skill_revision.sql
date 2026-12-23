set local lock_timeout = '2s';
-- Optional fencing token for direct PostgreSQL saved-skill writers.
-- Legacy documents keep their original key, body and expiry. No backfill.
alter table public.cache add column if not exists skill_revision uuid;
