BEGIN;
ALTER TABLE service_sessions ADD COLUMN discovery_source text CHECK (char_length(discovery_source) <= 200);
ALTER TABLE service_sessions ADD COLUMN gold_ownership text CHECK (char_length(gold_ownership) <= 200);
ALTER TABLE service_sessions ADD COLUMN item_count integer CHECK (item_count BETWEEN 0 AND 10000);
ALTER TABLE service_sessions ADD COLUMN intake_version integer NOT NULL DEFAULT 0 CHECK (intake_version >= 0);
COMMIT;
