BEGIN;
-- The agreement the customer signs names how the money moves (cash or transfer), chosen by the CS before sending;
-- Finance confirms with that method. Earlier requests have none and keep their behaviour.
-- A customer who answers "Perlu diperbaiki" on the tablet marks which fields are wrong (name, phone, NIK).
-- Additive only: existing requests and answers keep their values (both new columns are nullable).

ALTER TABLE sale_agreement_requests ADD COLUMN payment_method text CHECK (payment_method IN ('cash', 'transfer'));

ALTER TABLE customer_confirmation_answers ADD COLUMN fix_fields text[]
  CHECK (fix_fields IS NULL OR (cardinality(fix_fields) BETWEEN 1 AND 3 AND fix_fields <@ ARRAY['name', 'phone', 'nik']::text[]));
COMMIT;
