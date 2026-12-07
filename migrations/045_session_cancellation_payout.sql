BEGIN;
-- A CS can close a session the customer will not continue, with a reason. A cancelled session stays readable but accepts no new service data.
-- The customer's bank account for payouts (customer sells) is recorded by the session owner; all three fields are set together or not at all.
ALTER TABLE service_sessions
  ADD COLUMN cancelled_at timestamptz,
  ADD COLUMN cancelled_by text REFERENCES "user"(id),
  ADD COLUMN cancel_reason text CHECK (cancel_reason IS NULL OR char_length(btrim(cancel_reason)) BETWEEN 3 AND 200),
  ADD COLUMN payout_bank text CHECK (payout_bank IS NULL OR char_length(payout_bank) BETWEEN 2 AND 100),
  ADD COLUMN payout_account_number text CHECK (payout_account_number IS NULL OR payout_account_number ~ '^[0-9]{5,30}$'),
  ADD COLUMN payout_account_name text CHECK (payout_account_name IS NULL OR char_length(payout_account_name) BETWEEN 1 AND 200),
  ADD COLUMN payout_version integer NOT NULL DEFAULT 0 CHECK (payout_version >= 0),
  ADD CONSTRAINT service_sessions_cancellation_check CHECK (num_nonnulls(cancelled_at, cancelled_by, cancel_reason) IN (0, 3)),
  ADD CONSTRAINT service_sessions_payout_check CHECK (num_nonnulls(payout_bank, payout_account_number, payout_account_name) IN (0, 3));
COMMIT;
