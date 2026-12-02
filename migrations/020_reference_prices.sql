BEGIN;
CREATE TABLE reference_price_publications (
  id uuid PRIMARY KEY,
  published_by text NOT NULL REFERENCES "user"(id),
  published_at timestamptz NOT NULL DEFAULT now(),
  entries jsonb NOT NULL CHECK (jsonb_typeof(entries) = 'array' AND jsonb_array_length(entries) BETWEEN 1 AND 20)
);
CREATE INDEX reference_prices_latest ON reference_price_publications (published_at DESC, id DESC);
COMMIT;
