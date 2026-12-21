BEGIN;
-- Forward-only, additive (P9). How the customer came to own the gold they sell (Beli, Warisan or "Lainnya: …"), and
-- where and in which year it was bought, recorded by the CS with the Pernyataan asal barang. Empty for older sessions.
ALTER TABLE service_sessions
  ADD COLUMN gold_origin text CHECK (char_length(btrim(gold_origin)) BETWEEN 1 AND 200),
  ADD COLUMN purchase_place text CHECK (char_length(btrim(purchase_place)) BETWEEN 1 AND 100),
  ADD COLUMN purchase_year integer CHECK (purchase_year BETWEEN 1900 AND 2100);
COMMIT;
