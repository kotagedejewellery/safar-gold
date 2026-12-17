BEGIN;
-- Forward-only, additive (owner's decision of 17 December 2026). Existing rows keep their values.
--
-- Barang masuk is not stored: it is read from the items of the paid transaction version of each completed
-- "customer sells" session. What is stored here:
--   - stock_intake_fixes: an admin's completion or correction of an item's weight and purity (XRF) before it is
--     handed over, with a reason; the latest fix of an item applies. Never changed or deleted.
--   - processing_handovers and their items: a handover of items for processing (pemurnian, lebur, ...), numbered
--     ST-YYYY-0001 per Jakarta year, with a fixed copy of each item's data at publication. Never changed or deleted.
--   - processing_handover_results: the result recorded once (finish date, fine weight, note), optionally taken into
--     a stock item as an "in" movement linked to the handover.
--   - processing_handover_cancellations: a cancellation before any result, with a reason; its items return to
--     the store.
CREATE TABLE stock_intake_fixes (
  id uuid PRIMARY KEY,
  item_id uuid NOT NULL REFERENCES service_items(id),
  weight_grams numeric NOT NULL CHECK (weight_grams > 0 AND weight_grams < 100000),
  purity_percent numeric NOT NULL CHECK (purity_percent > 0 AND purity_percent <= 100),
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 3 AND 500),
  actor_id text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_intake_fixes_item ON stock_intake_fixes (item_id, created_at DESC, id DESC);

CREATE TABLE processing_handover_counters (
  year integer PRIMARY KEY CHECK (year BETWEEN 2000 AND 9999),
  last_number integer NOT NULL CHECK (last_number >= 1)
);

CREATE TABLE processing_handovers (
  id uuid PRIMARY KEY,
  number text NOT NULL UNIQUE CHECK (number ~ '^ST-[0-9]{4}-[0-9]{4,}$'),
  purpose text NOT NULL CHECK (char_length(btrim(purpose)) BETWEEN 1 AND 100),
  giver_name text NOT NULL CHECK (char_length(btrim(giver_name)) BETWEEN 1 AND 120),
  receiver_name text NOT NULL CHECK (char_length(btrim(receiver_name)) BETWEEN 1 AND 120),
  seal_number text CHECK (seal_number IS NULL OR char_length(btrim(seal_number)) BETWEEN 1 AND 100),
  package_count integer CHECK (package_count IS NULL OR package_count BETWEEN 1 AND 999),
  note text CHECK (note IS NULL OR char_length(btrim(note)) BETWEEN 1 AND 500),
  created_by text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX processing_handovers_created ON processing_handovers (created_at DESC, id DESC);

CREATE TABLE processing_handover_items (
  handover_id uuid NOT NULL REFERENCES processing_handovers(id),
  position integer NOT NULL CHECK (position >= 1),
  item_id uuid NOT NULL REFERENCES service_items(id),
  source_label text NOT NULL CHECK (char_length(source_label) BETWEEN 1 AND 100),
  description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 500),
  weight_grams numeric NOT NULL CHECK (weight_grams > 0),
  purity_percent numeric NOT NULL CHECK (purity_percent > 0 AND purity_percent <= 100),
  amount_rupiah bigint NOT NULL CHECK (amount_rupiah >= 1),
  estimate_grams numeric NOT NULL CHECK (estimate_grams >= 0),
  PRIMARY KEY (handover_id, position),
  UNIQUE (handover_id, item_id)
);
CREATE INDEX processing_handover_items_item ON processing_handover_items (item_id);

CREATE TABLE processing_handover_cancellations (
  handover_id uuid PRIMARY KEY REFERENCES processing_handovers(id),
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 3 AND 500),
  actor_id text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- The result's stock movement is linked to its handover; like a sale, it is not corrected in the Stock menu.
ALTER TABLE stock_movements ADD COLUMN handover_id uuid REFERENCES processing_handovers(id);
CREATE UNIQUE INDEX stock_movements_processing ON stock_movements (handover_id) WHERE handover_id IS NOT NULL;

CREATE TABLE processing_handover_results (
  handover_id uuid PRIMARY KEY REFERENCES processing_handovers(id),
  finished_on date NOT NULL,
  fine_weight_grams numeric NOT NULL CHECK (fine_weight_grams > 0 AND fine_weight_grams < 100000),
  note text CHECK (note IS NULL OR char_length(btrim(note)) BETWEEN 1 AND 500),
  stock_movement_id uuid UNIQUE REFERENCES stock_movements(id),
  actor_id text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
