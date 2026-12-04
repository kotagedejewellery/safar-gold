CREATE TABLE kiosk_pending_tickets (
  user_id text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  ticket_id uuid NOT NULL UNIQUE REFERENCES queue_tickets(id),
  lane text NOT NULL CHECK (lane IN ('lm', 'perhiasan')),
  created_at timestamptz NOT NULL DEFAULT now()
);
