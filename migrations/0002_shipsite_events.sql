-- The site's event record: one anonymous row per measured visitor action
-- (page_view, task_start, task_complete, task_error, export, tool_job). The
-- Worker's own payment code writes purchase, refund, checkout_started and
-- checkout_completed with "evs_" ids once the site sells; the client route
-- refuses those names. See .shipsite/plan/owner-accounts.md, "Events".
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL DEFAULT '',
  props TEXT,
  occurred_at TEXT NOT NULL,
  sid TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_events_occurred_at ON shipsite_events (occurred_at);
