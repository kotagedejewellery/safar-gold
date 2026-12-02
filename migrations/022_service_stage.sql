BEGIN;
ALTER TABLE service_sessions ADD COLUMN service_stage text CHECK (service_stage IN ('welcome', 'inspection', 'validation', 'review'));
ALTER TABLE service_sessions ADD COLUMN stage_version integer NOT NULL DEFAULT 0 CHECK (stage_version >= 0);
CREATE TABLE service_stage_events (
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES service_sessions(ticket_id),
  actor_id text NOT NULL REFERENCES "user"(id),
  stage text NOT NULL CHECK (stage IN ('welcome', 'inspection', 'validation', 'review')),
  expected_version integer NOT NULL CHECK (expected_version >= 0),
  result_version integer NOT NULL CHECK (result_version = expected_version + 1),
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
