-- Tact — first-touch campaign attribution
--
-- Paid traffic cannot be judged without knowing which campaign produced an
-- account. On signup the application stores one small snapshot of the campaign
-- labels that first brought the visitor to the site (utm_source, medium,
-- campaign, content and term), the referring host and the landing path.
--
-- What this is not:
--   * no identifier, and no third-party or advertising cookie;
--   * one snapshot per account, written only on creation, never updated by a
--     later visit (first touch wins);
--   * cleared to null when the account is deleted, alongside the tombstone.
--
-- Null means the account predates this column or arrived without a campaign
-- label or referrer. Reports should treat null as "direct / unknown" rather than
-- dropping those accounts.

alter table public.users
  add column if not exists acquisition jsonb;

comment on column public.users.acquisition is
  'First-touch campaign attribution: {source, medium?, campaign?, content?, term?, referrer?, landing_path?, captured_at?}. No identifier; cleared on account deletion.';
