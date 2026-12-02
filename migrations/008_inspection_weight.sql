BEGIN;
ALTER TABLE inspection_notes ADD COLUMN weight_grams numeric;
ALTER TABLE inspection_notes ADD CONSTRAINT inspection_weight_valid CHECK (
  weight_grams IS NULL OR (kind = 'weight' AND status = 'recorded' AND weight_grams > 0 AND weight_grams < 'Infinity'::numeric)
);
COMMIT;
