-- When the customer buys, each session item is a stock item and a quantity; the stock leaves when the CS completes
-- the paid service, as one movement per stock item linked to the session. A stage correction by hand carries the
-- CS's reason. Additive only: existing items, movements and stage events keep their values (all new columns are
-- NULL for them).
BEGIN;
ALTER TABLE service_items
  ADD COLUMN stock_item_id uuid REFERENCES stock_items(id),
  ADD COLUMN quantity numeric CHECK (quantity > 0 AND quantity <= 1000000),
  ADD CONSTRAINT service_items_stock_quantity CHECK ((stock_item_id IS NULL) = (quantity IS NULL));
CREATE INDEX service_items_stock_item ON service_items (stock_item_id) WHERE stock_item_id IS NOT NULL;

ALTER TABLE stock_movements ADD COLUMN ticket_id uuid REFERENCES queue_tickets(id);
CREATE UNIQUE INDEX stock_movements_sale ON stock_movements (ticket_id, item_id) WHERE ticket_id IS NOT NULL;

ALTER TABLE service_stage_events ADD COLUMN reason text CHECK (reason IS NULL OR char_length(btrim(reason)) BETWEEN 3 AND 200);
COMMIT;
