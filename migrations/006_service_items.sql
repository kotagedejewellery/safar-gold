BEGIN;
CREATE TABLE service_items (
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES service_sessions(ticket_id),
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX service_items_ticket_order ON service_items (ticket_id, created_at, id);
COMMIT;
