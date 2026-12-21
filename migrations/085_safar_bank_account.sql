BEGIN;
-- Forward-only, additive. The account a customer who buys transfers to, set by an admin; the newest row is in force
-- and earlier rows stay as history. A transfer agreement request keeps the account in force when it was sent, so what
-- the customer signed and the documents keep that account after it changes.
CREATE TABLE safar_bank_accounts (
  id uuid PRIMARY KEY,
  bank text NOT NULL CHECK (char_length(bank) BETWEEN 1 AND 60),
  account_number text NOT NULL CHECK (account_number ~ '^[0-9]{5,20}$'),
  account_name text NOT NULL CHECK (char_length(account_name) BETWEEN 1 AND 100),
  saved_by text NOT NULL REFERENCES "user"(id),
  saved_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX safar_bank_accounts_latest ON safar_bank_accounts (saved_at DESC, id DESC);

ALTER TABLE sale_agreement_requests
  ADD COLUMN safar_bank text,
  ADD COLUMN safar_account_number text,
  ADD COLUMN safar_account_name text,
  ADD CONSTRAINT sale_agreement_requests_safar_account CHECK ((safar_bank IS NULL) = (safar_account_number IS NULL) AND (safar_bank IS NULL) = (safar_account_name IS NULL));
COMMIT;
