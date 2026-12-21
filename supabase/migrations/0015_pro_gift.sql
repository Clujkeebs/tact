-- A single operator gift per account. No billing identifiers or renewal state.
alter table public.users
  add column if not exists pro_gift_at timestamptz,
  add column if not exists pro_gift_by text,
  add column if not exists pro_gift_ticket text;
