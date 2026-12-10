-- Mashup Maker's full D1 schema: the union of migrations/0001_init.sql and
-- migrations/0002_shipsite_events.sql, one statement per line (the local
-- smoke checks apply this file statement-by-statement). migrations/ stays the
-- record of what has been applied to the remote databases.
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, google_sub TEXT UNIQUE, email TEXT, name TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS subscriptions (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id), tier_id TEXT NOT NULL, status TEXT NOT NULL, provider TEXT NOT NULL DEFAULT 'stripe', provider_ref TEXT, current_period_end TEXT, updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_subs_user ON subscriptions(user_id);
CREATE TABLE IF NOT EXISTS shipsite_events (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT, props TEXT, occurred_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_occurred ON shipsite_events (occurred_at);
CREATE TABLE IF NOT EXISTS usage_counters (subject TEXT NOT NULL, meter TEXT NOT NULL, period TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (subject, meter, period));
CREATE TABLE IF NOT EXISTS entitlements (account_email TEXT PRIMARY KEY, tier TEXT NOT NULL, cloud_renders_total INTEGER NOT NULL, billing_period TEXT NOT NULL DEFAULT 'monthly', renews_at TEXT, updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS renders (id TEXT PRIMARY KEY, account_email TEXT NOT NULL, prediction_id TEXT NOT NULL, status TEXT NOT NULL, result_urls TEXT, expires_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, account_email TEXT NOT NULL, tier TEXT NOT NULL, amount_usd REAL NOT NULL, provider_ref TEXT, status TEXT NOT NULL DEFAULT 'paid', created_at TEXT NOT NULL DEFAULT (datetime('now')));
