-- Tact — account deletion tombstone
--
-- Self-serve deletion removes the account's data (API keys, usage, subscription)
-- but keeps one row so the same address cannot silently register again and
-- inherit a former customer's billing history. Application code rejects a
-- session or API key whose account has `deleted_at` set; support clears the
-- column to restore an account that was deleted by mistake.

alter table public.users
  add column if not exists deleted_at timestamptz;

comment on column public.users.deleted_at is
  'Set when the account holder deletes their account. Data rows are removed; this tombstone blocks silent re-registration and is the restore switch.';

create index if not exists users_deleted_idx
  on public.users (deleted_at)
  where deleted_at is not null;
