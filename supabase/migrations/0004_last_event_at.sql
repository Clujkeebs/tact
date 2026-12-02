-- Taste — subscription event watermark
-- Run after 0003_checkout_locks.sql.
--
-- Webhook handlers compare Stripe's event.created against this column, not
-- against updated_at (which is processing time). A newer but delayed event must
-- still be applied; an older event for a replaced subscription must not be.

alter table public.subscriptions
  add column if not exists last_event_at timestamptz;
