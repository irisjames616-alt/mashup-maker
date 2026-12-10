-- Mashup Maker metering (backend-contract.md): render submissions, cloud
-- render jobs, entitlements and orders. usage_counters is shared with the
-- contact-form rate limit.
CREATE TABLE IF NOT EXISTS usage_counters (
  subject TEXT NOT NULL,
  meter TEXT NOT NULL,
  period TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (subject, meter, period)
);

CREATE TABLE IF NOT EXISTS entitlements (
  account_email TEXT PRIMARY KEY,
  tier TEXT NOT NULL,
  cloud_renders_total INTEGER NOT NULL,
  billing_period TEXT NOT NULL DEFAULT 'monthly',
  renews_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS renders (
  id TEXT PRIMARY KEY,
  account_email TEXT NOT NULL,
  prediction_id TEXT NOT NULL,
  status TEXT NOT NULL,
  result_urls TEXT,
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  account_email TEXT NOT NULL,
  tier TEXT NOT NULL,
  amount_usd REAL NOT NULL,
  provider_ref TEXT,
  status TEXT NOT NULL DEFAULT 'paid',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
