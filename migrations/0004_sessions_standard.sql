-- shipsite_sessions moves to the standard schema the platform's auth module
-- writes (lib/shipsite-auth.mjs): id UUID, token_hash = SHA-256 hex of the
-- shipsite_session cookie token, user_sub, user_email, user_name,
-- user_picture, expires_at ISO string. The legacy mm_session rows (id =
-- cookie value, expires_at = ms epoch) are copied across with a
-- 'legacy:<id>' token_hash marker so existing sessions stay valid;
-- backend/util.mjs's readSessionRow serves them and deletes them on expiry.
ALTER TABLE shipsite_sessions RENAME TO shipsite_sessions_legacy;
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  user_name TEXT,
  user_picture TEXT,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON shipsite_sessions (token_hash);
INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, user_name, user_picture, expires_at)
  SELECT id, 'legacy:' || id, account_email, account_email, NULL, NULL,
         strftime('%Y-%m-%dT%H:%M:%fZ', expires_at / 1000.0, 'unixepoch')
  FROM shipsite_sessions_legacy;
DROP TABLE shipsite_sessions_legacy;
-- Cross-route fulfillment dedupe (site webhook + platform relay): one row
-- per applied business effect or Stripe event id.
CREATE TABLE IF NOT EXISTS shipsite_fulfillments (
  key TEXT PRIMARY KEY,
  fulfilled_at TEXT NOT NULL
);
