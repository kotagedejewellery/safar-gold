BEGIN;
-- Fine gold leaves the store (sold to a refinery, traded with a supplier, used in production) as a stock batch of its
-- own kind. Only the allowed values widen; every saved batch already satisfies the new check.
ALTER TABLE stock_batches DROP CONSTRAINT stock_batches_mode_check;
ALTER TABLE stock_batches ADD CONSTRAINT stock_batches_mode_check CHECK (mode IN ('in', 'count', 'out'));

-- The Harga acuan buyback row (logam mulia) a customer's item was bought under, chosen by the CS. The label is kept as
-- it read then, so renaming a row in Harga acuan does not change past items. Both stay empty for older items and for
-- jewelry.
ALTER TABLE service_items
  ADD COLUMN buyback_key text CHECK (buyback_key ~ '^[a-z0-9-]{1,30}$'),
  ADD COLUMN buyback_label text CHECK (char_length(btrim(buyback_label)) BETWEEN 1 AND 60),
  ADD CONSTRAINT service_items_buyback_pair CHECK ((buyback_key IS NULL) = (buyback_label IS NULL));

-- An admin completing an item in Barang masuk may set or change its buyback row too.
ALTER TABLE stock_intake_fixes
  ADD COLUMN buyback_key text CHECK (buyback_key ~ '^[a-z0-9-]{1,30}$'),
  ADD COLUMN buyback_label text CHECK (char_length(btrim(buyback_label)) BETWEEN 1 AND 60),
  ADD CONSTRAINT stock_intake_fixes_buyback_pair CHECK ((buyback_key IS NULL) = (buyback_label IS NULL));
COMMIT;
