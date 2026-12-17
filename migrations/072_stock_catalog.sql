BEGIN;
-- Stock follows Harga acuan: a stock item may stand for one logam mulia size of the price list ("lm:<gram>", counted
-- in keping) or for fine gold ("pure", in gram). At most one item per key; other items stay free-form ("Barang lain").
ALTER TABLE stock_items ADD COLUMN catalog_key text CHECK (catalog_key ~ '^(lm:[0-9]{1,5}(\.[0-9])?|pure)$');
CREATE UNIQUE INDEX stock_items_catalog ON stock_items (catalog_key) WHERE catalog_key IS NOT NULL;

-- One stock-in or one physical count (opname) over several items, saved at once. `lines` keeps what was sent
-- (key, quantity, expected version) so a retry is recognised; each change it made is a movement linked to it.
CREATE TABLE stock_batches (
  id uuid PRIMARY KEY,
  mode text NOT NULL CHECK (mode IN ('in', 'count')),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 3 AND 500),
  lines jsonb NOT NULL CHECK (jsonb_typeof(lines) = 'array' AND jsonb_array_length(lines) BETWEEN 1 AND 100),
  actor_id text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_batches_created ON stock_batches (created_at DESC, id DESC);
ALTER TABLE stock_movements ADD COLUMN batch_id uuid REFERENCES stock_batches(id);
CREATE INDEX stock_movements_batch ON stock_movements (batch_id) WHERE batch_id IS NOT NULL;

-- Items already named exactly like a size ("Logam mulia 1 gram", "Logam mulia 0,5 gram", in keping) become that
-- size, when only one item has the name. Nothing else changes; other items stay as they are.
WITH named AS (
  SELECT id, 'lm:' || replace(substring(name FROM '^Logam mulia ([0-9]{1,5}(?:,[0-9])?) gram$'), ',', '.') AS key
  FROM stock_items WHERE unit = 'keping' AND name ~ '^Logam mulia [0-9]{1,5}(,[0-9])? gram$'
), single AS (
  SELECT key, min(id::text)::uuid AS id FROM named GROUP BY key HAVING count(*) = 1
)
UPDATE stock_items s SET catalog_key = single.key FROM single WHERE s.id = single.id;
COMMIT;
