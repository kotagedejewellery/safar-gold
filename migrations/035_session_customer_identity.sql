BEGIN;
ALTER TABLE service_sessions
  ADD COLUMN customer_name text CHECK (char_length(customer_name) <= 200),
  ADD COLUMN customer_phone text CHECK (char_length(customer_phone) <= 32),
  ADD COLUMN customer_nik text CHECK (customer_nik IS NULL OR customer_nik ~ '^[0-9]{16}$'),
  ADD COLUMN identity_version integer NOT NULL DEFAULT 0 CHECK (identity_version >= 0);
COMMIT;
