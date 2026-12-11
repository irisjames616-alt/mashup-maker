-- Cloud renders + usage metering (2026-12 pricing contract: free 10 exports/mo,
-- pro 40 renders/mo, studio 120 renders/mo, pack-20 one-time).
-- Replaces the empty renders table an earlier run created with a different shape.
DROP TABLE IF EXISTS renders;
CREATE TABLE renders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  tier TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  request TEXT NOT NULL,
  result_key TEXT,
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_renders_user ON renders (user_id, created_at);

DROP TABLE IF EXISTS usage_counters;
CREATE TABLE usage_counters (
  subject_id TEXT NOT NULL,
  period TEXT NOT NULL,
  exports_used INTEGER NOT NULL DEFAULT 0,
  renders_used INTEGER NOT NULL DEFAULT 0,
  packs TEXT,
  PRIMARY KEY (subject_id, period)
);
