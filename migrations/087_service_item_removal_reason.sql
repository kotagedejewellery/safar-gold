BEGIN;
-- Forward-only, additive. Why an item was taken out of the session: required by the server when the customer sells
-- (Bukan emas, Pelanggan batal menjual barang ini, Salah catat or "Lainnya: …"); a buying session may leave it empty.
ALTER TABLE service_items
  ADD COLUMN removal_reason text CHECK (char_length(btrim(removal_reason)) BETWEEN 1 AND 200),
  ADD CONSTRAINT service_items_removal_reason_removed CHECK (removal_reason IS NULL OR removed_at IS NOT NULL);
COMMIT;
