CREATE TABLE kiosk_completed_tickets (
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  ticket_id uuid NOT NULL REFERENCES queue_tickets(id),
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, ticket_id)
);
