BEGIN;
-- Forward-only, additive. When the customer buys logam mulia, they pick sizes and quantities on the desk tablet
-- (prices of the session's Harga acuan publication). The CS sees the newest pick and turns it into the session's items;
-- applied_at marks a pick already used. Nothing is removed or changed in existing data.
CREATE TABLE purchase_picks (
  sequence bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES service_sessions(ticket_id),
  assignment_id uuid NOT NULL REFERENCES service_desk_assignments(id),
  device_hash text NOT NULL,
  price_publication_id uuid NOT NULL REFERENCES reference_price_publications(id),
  lines jsonb NOT NULL CHECK (jsonb_typeof(lines) = 'array' AND jsonb_array_length(lines) BETWEEN 1 AND 20),
  created_at timestamptz NOT NULL DEFAULT now(),
  applied_at timestamptz,
  applied_by text REFERENCES "user"(id),
  CHECK ((applied_at IS NULL) = (applied_by IS NULL))
);
CREATE INDEX purchase_picks_session ON purchase_picks (ticket_id, sequence DESC);
COMMIT;
