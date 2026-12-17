BEGIN;
-- Forward-only, additive (decision of 17 December 2026): which prices the website and the queue TV show is kept apart
-- from the formula, so choosing them never changes the formula an admin is publishing with. Each save is a new row; the
-- latest is in force. Before the first save the choice comes from the formula's own lists (website and TV), with the
-- market data on the website and off on the TV.
CREATE TABLE price_display_settings (
  id uuid PRIMARY KEY,
  saved_by text NOT NULL REFERENCES "user"(id),
  saved_at timestamptz NOT NULL DEFAULT now(),
  settings jsonb NOT NULL CHECK (jsonb_typeof(settings) = 'object')
);
CREATE INDEX price_display_settings_latest ON price_display_settings (saved_at DESC, id DESC);
COMMIT;
