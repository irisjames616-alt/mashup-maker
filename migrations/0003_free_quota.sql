-- Free visitors' monthly export count (cookieless visitor hash) and paid
-- accounts' monthly mashup count, per the backend contract's data store.
CREATE TABLE IF NOT EXISTS free_quota (
  visitor_hash TEXT NOT NULL,
  period TEXT NOT NULL,
  exports INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (visitor_hash, period)
);
