BEGIN;
-- Forward-only, additive (decisions of 9 December 2026).
-- Market data fetched for administrators: world gold from MetalpriceAPI and the Antam price per gram from
-- logammulia.com. Every attempt is kept, successful or not; a failed attempt stores only a short error type, never
-- a provider message or key. Market data is reference material for the admin and is never published by itself.
CREATE TABLE market_price_snapshots (
  id uuid PRIMARY KEY,
  source text NOT NULL CHECK (source IN ('metalpriceapi', 'antam')),
  trigger text NOT NULL CHECK (trigger IN ('schedule', 'manual')),
  requested_by text REFERENCES "user"(id),
  fetched_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL CHECK (status IN ('ok', 'failed')),
  data jsonb CHECK (data IS NULL OR jsonb_typeof(data) = 'object'),
  error_type text CHECK (error_type IS NULL OR error_type ~ '^[a-z_]{1,40}$'),
  CHECK ((status = 'ok') = (data IS NOT NULL AND error_type IS NULL)),
  CHECK ((trigger = 'manual') = (requested_by IS NOT NULL))
);
CREATE INDEX market_price_snapshots_latest ON market_price_snapshots (source, fetched_at DESC, id DESC);
COMMIT;
