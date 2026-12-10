-- Contact messages: one row per message with an opaque id, the page it was
-- sent from and a JSON payload (name, email, message), so the owner's inbox
-- tooling reads one stable shape.
DROP TABLE IF EXISTS shipsite_contact_messages;
CREATE TABLE shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
