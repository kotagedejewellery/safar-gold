BEGIN;
ALTER TABLE inspection_notes ADD COLUMN purity_percent numeric;
ALTER TABLE inspection_notes ADD CONSTRAINT inspection_purity_valid CHECK (
  purity_percent IS NULL OR (kind = 'xrf' AND status = 'recorded' AND purity_percent >= 0 AND purity_percent <= 100)
);
COMMIT;
