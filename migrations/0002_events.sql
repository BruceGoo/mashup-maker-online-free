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
