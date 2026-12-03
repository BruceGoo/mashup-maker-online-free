-- The site's full D1 schema (the combined schema the site's tools and the QA
-- smoke environments read). The deploy record stays in migrations/*.sql:
-- every statement here is also a migration applied with wrangler, and any new
-- migration must be mirrored here.

-- 0001_init.sql — sessions, subscriptions, metering counters,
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

-- 0002_events.sql — Shipsite's event record: one row per site event the site
-- reports through its one analytics helper (task_start, task_complete,
-- export, page_view, checkout when the site sells). Rows are anonymous event
-- counts: analytics runs in aggregate mode, so sid stays empty and rows older
-- than 90 days are purged by the Worker.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  props TEXT,
  occurred_at TEXT NOT NULL,
  sid TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_shipsite_events_occurred_at
  ON shipsite_events (occurred_at);
