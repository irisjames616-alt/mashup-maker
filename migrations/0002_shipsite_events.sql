-- The site's event record (owner-accounts.md "Events"): one row per reported
-- visit or key action, written by POST /api/_site/events.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_occurred ON shipsite_events (occurred_at);
