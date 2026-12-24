-- Sessions: both live databases (preview and production) already carry the
-- platform sign-in bridge's shipsite_sessions schema (id, token_hash,
-- user_sub, user_email, user_name, user_picture, ISO expires_at). An earlier
-- draft of this migration rebuilt the table from this site's retired legacy
-- shape (id, account_email, INTEGER expires_at) and failed on the live
-- tables, which no longer have account_email; the rebuild is therefore not
-- repeated here. Existing rows stay valid untouched. Only this site's
-- Stripe event dedupe table, shared by /api/pay/webhook and /api/pay/relay,
-- is added.
CREATE TABLE IF NOT EXISTS shipsite_processed_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  processed_at_ms INTEGER NOT NULL
);
