BEGIN;
ALTER TABLE queue_tickets ADD COLUMN status text NOT NULL DEFAULT 'waiting';
ALTER TABLE queue_tickets ADD COLUMN called_by text;
ALTER TABLE queue_tickets ADD CONSTRAINT queue_ticket_call_state CHECK (
  (status = 'waiting' AND called_by IS NULL) OR (status = 'called' AND called_by IS NOT NULL)
);
CREATE TABLE queue_call_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_id uuid NOT NULL UNIQUE REFERENCES queue_tickets(id),
  actor_id text NOT NULL,
  called_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
