-- Shipsite's event record: one row per site event the site reports through
-- its one analytics helper (task_start, task_complete, export, page_view,
-- checkout when the site sells). Rows are anonymous event counts: analytics
-- runs in aggregate mode, so sid stays empty and rows older than 90 days are
-- purged by the Worker.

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
