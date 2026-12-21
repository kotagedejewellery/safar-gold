BEGIN;
-- Forward-only, additive (specs/modul-cs-pelanggan.md, bagian 8): the customer's address, optional, typed by the CS for
-- the invoice. It is part of the customer's identity: only the session's owner reads it and erasure clears it.
ALTER TABLE service_sessions ADD COLUMN customer_address text CHECK (char_length(customer_address) <= 300);
COMMIT;
