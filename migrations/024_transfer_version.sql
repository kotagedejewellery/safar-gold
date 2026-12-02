BEGIN;
ALTER TABLE session_transfer_events ADD COLUMN expected_version integer CHECK (expected_version >= 0);
COMMIT;
