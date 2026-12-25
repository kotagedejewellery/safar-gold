BEGIN;
-- Forward-only, additive (owner, 2026-12-24). No existing row changes.

-- Kadar final may now be picked as "Di bawah K6": Safar does not buy such an item, its price is Rp 0 and the item has
-- to leave the transaction before the details can be saved. The karat list of an assessment gains that value; every
-- saved row keeps meeting the rule. A version never holds such an item, so transaction_version_items keeps its list.
ALTER TABLE item_purity_assessments
  DROP CONSTRAINT item_purity_assessments_karat_check,
  ADD CONSTRAINT item_purity_assessments_karat_check CHECK (karat IN ('pure', 'K24', 'K23', 'K22', 'K21', 'K20', 'K19', 'K18',
    'K17', 'K16', 'K15', 'K14', 'K13', 'K12', 'K11', 'K10', 'K9', 'K8', 'K7', 'K6', 'below'));
COMMIT;
