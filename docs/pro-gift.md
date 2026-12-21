# One-time Pro gift (plain Postgres only)

Requires migration 0015 and a deployed gift-aware account resolver. Do not run
against local-file or Supabase accounts. No Stripe objects, card, scheduled
charge, paid renewal or notification are created.

1. Independently confirm the exact signup address and account ID with the
   owner in a private approval record. A password, name fragment or signup
   time alone does not verify ownership. Check the account is Free, has no
   pending checkout or billing history, and is outside the admin list.
2. Use a named, authenticated operator connection with users table ownership
   privileges over a verified secure connection. Never use a shared application
   login. Supply GIFT_OPERATOR_DATABASE_URL via the operator secret manager
   and match the deployment's ADMIN_EMAILS configuration.
3. From the reviewed checkout run `node_modules/.bin/tsx scripts/pro-gift.ts --apply`
   with a secure pipe on standard input containing a JSON object with exactly
   `id` (UUID), `email` (exact address), and `ticket` (non-personal approval
   reference, 3–64 letters, digits, hyphens or underscores). Keep these out
   of shell history and logs. The database records session_user, ticket and
   start time on the account until deletion. Keep the approval separately.
4. The command prints UTC start and expiry only after account readback.
   If interrupted or unsuccessful, check the three pro_gift fields privately
   by account ID before any retry. A grant can commit before readback fails.
   A repeat cannot extend a gift, even after expiry.

Expiry is three calendar months from the database timestamp in UTC, clamped
to the last day of the target month. Access returns to Free at expiry unless
another entitlement applies. Paid access takes precedence and the gift clock
keeps running. Check the dashboard label and end time with the account holder
without signing in as them.
