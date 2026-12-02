BEGIN;
CREATE TABLE service_sessions (
  ticket_id uuid PRIMARY KEY REFERENCES queue_tickets(id),
  owner_id text NOT NULL REFERENCES "user"(id),
  started_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
