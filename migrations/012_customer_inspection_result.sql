BEGIN;
ALTER TABLE inspection_notes ADD COLUMN customer_result text;
ALTER TABLE inspection_notes ADD CONSTRAINT customer_result_valid CHECK (
  customer_result IS NULL OR (status = 'recorded' AND char_length(btrim(customer_result)) BETWEEN 1 AND 1000)
);
COMMIT;
