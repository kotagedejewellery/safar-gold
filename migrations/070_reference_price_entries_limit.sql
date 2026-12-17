BEGIN;
-- Forward-only (decision of 17 December 2026): the website may show every reference price, not at most 20, so a
-- publication stores its whole website list. Widening the check keeps every stored row valid; nothing is removed.
ALTER TABLE reference_price_publications
  DROP CONSTRAINT reference_price_publications_entries_check,
  ADD CONSTRAINT reference_price_publications_entries_check CHECK (jsonb_typeof(entries) = 'array' AND jsonb_array_length(entries) BETWEEN 1 AND 100);
COMMIT;
