BEGIN;
CREATE TABLE queue_recall_events (
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES queue_tickets(id),
  actor_id text NOT NULL REFERENCES "user"(id),
  called_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX queue_recall_events_ticket_time ON queue_recall_events (ticket_id, called_at DESC);
COMMIT;
