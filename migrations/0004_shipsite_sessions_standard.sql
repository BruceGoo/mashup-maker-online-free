-- Bring shipsite_sessions to the standard bridge-kit shape.
-- 0001 created the site's legacy direct-sign-in shape (id, account_email NOT
-- NULL, expires_at in ms). The live preview/production databases already
-- carry the standard shape (created by the platform auth module's
-- ensureTables) and recorded this migration when it first shipped, so this
-- rebuild only ever runs on databases still at the legacy shape. Existing
-- rows are carried over and stay valid: backend/util.mjs reads legacy rows by
-- their row id (the mm_session cookie) and tolerates ms expiries, so their
-- token_hash holds the row id as a harmless non-conflicting placeholder.
CREATE TABLE shipsite_sessions_standard (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  user_name TEXT,
  user_picture TEXT,
  expires_at TEXT NOT NULL
);
INSERT INTO shipsite_sessions_standard (id, token_hash, user_sub, user_email, expires_at)
  SELECT id, id, 'direct:' || account_email, account_email, expires_at
  FROM shipsite_sessions;
DROP TABLE shipsite_sessions;
ALTER TABLE shipsite_sessions_standard RENAME TO shipsite_sessions;
CREATE INDEX IF NOT EXISTS idx_shipsite_sessions_token_hash ON shipsite_sessions (token_hash);
