-- The site's D1 schema: sessions, subscriptions, metering counters,
-- stem-separation job rows (no audio bodies) and contact messages.
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  account_email TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS shipsite_subscriptions (
  account_email TEXT PRIMARY KEY,
  tier TEXT NOT NULL DEFAULT 'free',
  status TEXT NOT NULL DEFAULT 'none',
  renews_at INTEGER
);
CREATE TABLE IF NOT EXISTS shipsite_usage_quotas (
  visitor_id TEXT NOT NULL DEFAULT '',
  account_email TEXT NOT NULL DEFAULT '',
  route TEXT NOT NULL,
  period TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_quotas_visitor ON shipsite_usage_quotas (visitor_id, route, period);
CREATE UNIQUE INDEX IF NOT EXISTS idx_quotas_account ON shipsite_usage_quotas (account_email, route, period);
CREATE TABLE IF NOT EXISTS shipsite_stem_jobs (
  id TEXT PRIMARY KEY,
  account_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processing',
  stems_json TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_jobs_account ON shipsite_stem_jobs (account_email, created_at);
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  email TEXT,
  message TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
