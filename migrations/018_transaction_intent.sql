BEGIN;
ALTER TABLE service_sessions ADD COLUMN transaction_intent text
  CHECK (transaction_intent IS NULL OR transaction_intent IN ('customer_buys', 'customer_sells'));
COMMIT;
