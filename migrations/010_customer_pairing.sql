BEGIN;
CREATE TABLE customer_pairings (
  desk_assignment_id uuid PRIMARY KEY REFERENCES service_desk_assignments(id),
  code_hash text UNIQUE,
  code_expires_at timestamptz,
  device_hash text UNIQUE,
  device_expires_at timestamptz,
  created_by text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((code_hash IS NULL) = (code_expires_at IS NULL)),
  CHECK ((device_hash IS NULL) = (device_expires_at IS NULL))
);
COMMIT;
