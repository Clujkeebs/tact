-- Tact — password sign-in for plain Postgres deployments
--
-- Supabase deployments sign in with an emailed one-time code and never set this
-- column. A deployment on any other Postgres (Neon, RDS, a self-hosted server)
-- has no identity provider, so accounts are protected by a password instead.
--
-- Only a scrypt digest is stored (`scrypt$N$r$p$salt$hash`); the plaintext never
-- reaches the database. On plain Postgres the application connects as the
-- database owner and no client role exists. On Supabase the column stays null.

alter table public.users
  add column if not exists password_hash text;

comment on column public.users.password_hash is
  'scrypt digest for password sign-in on non-Supabase Postgres. Null under Supabase Auth.';
