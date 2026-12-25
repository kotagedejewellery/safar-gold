BEGIN;
-- Forward-only, additive (owner, 2026-12-24). No existing row changes.

-- The Kadar final of a jewelry item is picked as a karat (Murni, K24 down to K6, the jewelry rows of Harga acuan), not
-- typed as a percent. An assessment keeps either a percent (Estimasi kadar awal, logam mulia, every older row) or a
-- karat, never both. Every saved row has a percent and no karat, so it still meets the new rule.
ALTER TABLE item_purity_assessments
  ADD COLUMN karat text CHECK (karat IN ('pure', 'K24', 'K23', 'K22', 'K21', 'K20', 'K19', 'K18', 'K17', 'K16', 'K15',
    'K14', 'K13', 'K12', 'K11', 'K10', 'K9', 'K8', 'K7', 'K6')),
  ALTER COLUMN purity_percent DROP NOT NULL,
  ADD CONSTRAINT item_purity_assessments_one_value CHECK (num_nonnulls(purity_percent, karat) = 1);

-- A version keeps the karat its amount rests on when it was picked, beside the percent it was priced from (the lower
-- bound of that karat), so the documents name the karat and not a percent nobody measured. Empty for older versions.
ALTER TABLE transaction_version_items
  ADD COLUMN karat text CHECK (karat IN ('pure', 'K24', 'K23', 'K22', 'K21', 'K20', 'K19', 'K18', 'K17', 'K16', 'K15',
    'K14', 'K13', 'K12', 'K11', 'K10', 'K9', 'K8', 'K7', 'K6'));
COMMIT;
