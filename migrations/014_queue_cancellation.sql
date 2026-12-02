BEGIN;
ALTER TABLE queue_tickets DROP CONSTRAINT queue_ticket_call_state;
ALTER TABLE queue_tickets ADD CONSTRAINT queue_ticket_call_state CHECK (
  (status IN ('waiting', 'cancelled') AND called_by IS NULL) OR (status IN ('called', 'absent') AND called_by IS NOT NULL)
);
CREATE TABLE queue_cancellation_events (
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES queue_tickets(id),
  actor_id text NOT NULL REFERENCES "user"(id),
  action text NOT NULL CHECK (action IN ('cancel', 'restore')),
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
