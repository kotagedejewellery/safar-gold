BEGIN;
-- Gross profit (GP) an admin records by hand for a paid transaction (payment request). Only ever added to: the
-- newest entry of a request is its GP, the earlier ones are its history. GP may be negative (a loss).
CREATE TABLE payment_gp_entries (
  id uuid PRIMARY KEY,
  request_id uuid NOT NULL REFERENCES payment_requests(id),
  sequence integer NOT NULL CHECK (sequence >= 1),
  gp_rupiah bigint NOT NULL CHECK (gp_rupiah BETWEEN -999999999999 AND 999999999999),
  note text CHECK (note IS NULL OR char_length(btrim(note)) BETWEEN 1 AND 300),
  actor_id text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, sequence)
);
COMMIT;
