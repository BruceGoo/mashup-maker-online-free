-- The standard bridge-kit shipsite_sessions shape already exists in the live
-- databases (created by 0004_sessions_standard.sql / the platform auth
-- module's ensureTables). This migration only guarantees the shape on fresh
-- databases; it must be idempotent and never disturb existing rows.
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  user_name TEXT,
  user_picture TEXT,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_sessions_token_hash ON shipsite_sessions (token_hash);
