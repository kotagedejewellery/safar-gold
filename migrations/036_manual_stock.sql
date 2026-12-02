BEGIN;
CREATE TABLE stock_items (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  unit text NOT NULL CHECK (char_length(unit) BETWEEN 1 AND 40),
  balance numeric NOT NULL DEFAULT 0 CHECK (balance >= 0),
  version bigint NOT NULL DEFAULT 0 CHECK (version >= 0),
  created_by text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE stock_movements (
  id uuid PRIMARY KEY,
  item_id uuid NOT NULL REFERENCES stock_items(id),
  actor_id text NOT NULL REFERENCES "user"(id),
  direction text NOT NULL CHECK (direction IN ('in', 'out')),
  quantity numeric NOT NULL CHECK (quantity > 0),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 500),
  resulting_balance numeric NOT NULL CHECK (resulting_balance >= 0),
  sequence bigint NOT NULL CHECK (sequence > 0),
  UNIQUE (item_id, sequence),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_movements_item_history ON stock_movements (item_id, sequence DESC);
CREATE TABLE stock_movement_cancellations (
  id uuid PRIMARY KEY,
  item_id uuid NOT NULL REFERENCES stock_items(id),
  actor_id text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
