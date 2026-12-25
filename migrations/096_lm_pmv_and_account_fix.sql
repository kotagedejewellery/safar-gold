BEGIN;
-- Forward-only, additive (owner, 2026-12-25). No existing row changes: both constraints only accept more than before.

-- Logam mulia the customer sells is checked once, by XRF and by PMV (Precious Metal Verifier), without cutting or
-- validation. PMV gives a verdict, kept as the check's customer result; the server only accepts it for logam mulia.
ALTER TABLE inspection_notes DROP CONSTRAINT inspection_notes_kind_check;
ALTER TABLE inspection_notes ADD CONSTRAINT inspection_notes_kind_check CHECK (kind IN ('magnet', 'weight', 'water', 'xrf', 'pmv'));
ALTER TABLE inspection_notes ADD CONSTRAINT inspection_pmv_verdict CHECK (kind <> 'pmv' OR status = 'pending' OR
  (customer_result IS NOT NULL AND customer_result IN ('Sesuai', 'Tidak sesuai')));

-- The tablet's identity confirmation also shows the bank account Safar pays to, and the customer may mark it as wrong.
ALTER TABLE customer_confirmation_answers DROP CONSTRAINT customer_confirmation_answers_fix_fields_check;
ALTER TABLE customer_confirmation_answers ADD CONSTRAINT customer_confirmation_answers_fix_fields_check
  CHECK (fix_fields IS NULL OR (cardinality(fix_fields) BETWEEN 1 AND 4 AND fix_fields <@ ARRAY['name', 'phone', 'nik', 'account']::text[]));
COMMIT;
