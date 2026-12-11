-- Mashup Maker's full D1 schema: the union of migrations/0001_init.sql and
-- migrations/0002_shipsite_events.sql, one statement per line (the local
-- smoke checks apply this file statement-by-statement). migrations/ stays the
-- record of what has been applied to the remote databases.
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, google_sub TEXT UNIQUE, email TEXT, name TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS subscriptions (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id), tier_id TEXT NOT NULL, status TEXT NOT NULL, provider TEXT NOT NULL DEFAULT 'stripe', provider_ref TEXT, current_period_end TEXT, updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (id TEXT PRIMARY KEY, path TEXT, payload TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_subs_user ON subscriptions(user_id);
CREATE TABLE IF NOT EXISTS shipsite_events (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT, props TEXT, occurred_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_occurred ON shipsite_events (occurred_at);
-- migrations/0003_renders_metering.sql: cloud renders + usage metering.
CREATE TABLE IF NOT EXISTS renders (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, tier TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', request TEXT NOT NULL, result_key TEXT, error TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_renders_user ON renders (user_id, created_at);
CREATE TABLE IF NOT EXISTS usage_counters (subject_id TEXT NOT NULL, period TEXT NOT NULL, exports_used INTEGER NOT NULL DEFAULT 0, renders_used INTEGER NOT NULL DEFAULT 0, packs TEXT, PRIMARY KEY (subject_id, period));
