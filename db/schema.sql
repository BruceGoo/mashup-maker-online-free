-- The site's full D1 schema in one file: the mirror of migrations/0001_init.sql
-- and migrations/0002_events.sql. Every statement is idempotent, so applying
-- this file to a database the migrations already built changes nothing.
-- The site's own deploys apply migrations/ (npx wrangler d1 migrations apply);
-- this file exists for environments that build their D1 from the schema alone.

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

-- The site's event record: page_view and the task funnel rows the browser
-- reports (task_start, task_complete, export, task_error), plus the funnel
-- events the Worker writes itself (checkout_started, checkout_completed,
-- purchase, refund). See "Events" in .shipsite/plan/owner-accounts.md.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL DEFAULT '',
  props TEXT NOT NULL DEFAULT '{}',
  occurred_at TEXT NOT NULL,
  sid TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_events_time ON shipsite_events (occurred_at);
