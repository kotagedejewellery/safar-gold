BEGIN;
CREATE TABLE inspection_consent_requests (
  sequence bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES service_sessions(ticket_id),
  item_id uuid NOT NULL REFERENCES service_items(id),
  item_description text NOT NULL CHECK (char_length(btrim(item_description)) BETWEEN 1 AND 200),
  action_description text NOT NULL CHECK (char_length(btrim(action_description)) BETWEEN 1 AND 500),
  publication_id uuid NOT NULL REFERENCES inspection_consent_publications(id),
  assignment_id uuid NOT NULL REFERENCES service_desk_assignments(id),
  device_hash text NOT NULL,
  created_by text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inspection_consent_requests_session ON inspection_consent_requests (ticket_id, sequence DESC);
COMMIT;
