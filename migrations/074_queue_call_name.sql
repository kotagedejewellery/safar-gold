BEGIN;
-- The name a customer gives at the kiosk before taking a number, so the CS can greet them. Staff only: the TV, the
-- audio and the kiosk never read it back, and it is not printed. Older tickets and tickets staff issue have none.
-- Erasing a customer's identity on request clears it too. Adding a nullable column changes no existing row.
ALTER TABLE queue_tickets
  ADD COLUMN call_name text CHECK (char_length(call_name) BETWEEN 1 AND 30 AND call_name = btrim(call_name));
COMMIT;
