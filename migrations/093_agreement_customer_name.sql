BEGIN;
-- Forward-only, additive (owner, 2026-12-24). No existing row changes.

-- The akad names the customer in full ("Bapak Ahmad Fauzi"), from the name saved in the Pelanggan tab as on the KTP.
-- The name is kept on the request when it is sent, so what the CS reads, the tablet shows and the signed PDF prints
-- stay the same even if the customer's data changes later. Older requests have none: their akad reads the salutation
-- alone, as it was signed.
ALTER TABLE sale_agreement_requests
  ADD COLUMN customer_name text CHECK (customer_name IS NULL OR char_length(btrim(customer_name)) BETWEEN 1 AND 200);
COMMIT;
