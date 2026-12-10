-- Funnel events: visit (entrance page_view), task_start, task_complete, export.
-- The Worker also self-creates this exact table on first write, so a database
-- that missed this migration still records.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL DEFAULT '',
  props TEXT,
  occurred_at TEXT NOT NULL,
  sid TEXT NOT NULL DEFAULT ''
);
