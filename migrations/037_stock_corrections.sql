BEGIN;
CREATE TABLE stock_corrections (
  id uuid PRIMARY KEY,
  item_id uuid NOT NULL REFERENCES stock_items(id),
  original_id uuid NOT NULL UNIQUE REFERENCES stock_movements(id),
  reversal_id uuid NOT NULL UNIQUE REFERENCES stock_movements(id),
  replacement_id uuid NOT NULL UNIQUE REFERENCES stock_movements(id),
  actor_id text NOT NULL REFERENCES "user"(id),
  replacement_quantity numeric NOT NULL CHECK (replacement_quantity > 0),
  expected_version bigint NOT NULL CHECK (expected_version >= 0),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE stock_correction_cancellations (
  id uuid PRIMARY KEY,
  item_id uuid NOT NULL REFERENCES stock_items(id),
  actor_id text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
