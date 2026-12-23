-- Nullable metadata only. Existing clients and rows keep their current behavior.
set local lock_timeout = '5s';
alter table public.users
  add column if not exists pro_gift_at timestamptz,
  add column if not exists pro_gift_by uuid,
  add column if not exists pro_gift_ticket uuid,
  add column if not exists pro_gift_revoked_at timestamptz,
  add column if not exists pro_gift_revoked_by uuid;
