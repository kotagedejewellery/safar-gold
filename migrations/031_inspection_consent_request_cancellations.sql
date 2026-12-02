BEGIN;
CREATE TABLE inspection_consent_request_cancellations (
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES service_sessions(ticket_id),
  actor_id text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
