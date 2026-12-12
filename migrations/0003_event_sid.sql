-- The event record keeps the visit's id the page sent (lib/track.ts sid),
-- so a visitor's download/checkout can be traced to the visit that made it.
ALTER TABLE shipsite_events ADD COLUMN sid TEXT;
