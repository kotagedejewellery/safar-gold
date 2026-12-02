BEGIN;
CREATE TABLE session_transfer_events (
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES service_sessions(ticket_id),
  previous_owner_id text NOT NULL REFERENCES "user"(id),
  new_owner_id text NOT NULL REFERENCES "user"(id),
  actor_id text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (previous_owner_id <> new_owner_id)
);
CREATE INDEX session_transfer_events_ticket_order ON session_transfer_events (ticket_id, created_at, id);
COMMIT;
