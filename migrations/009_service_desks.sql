BEGIN;
CREATE TABLE service_desk_assignments (
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES service_sessions(ticket_id),
  desk_label text NOT NULL CHECK (char_length(btrim(desk_label)) BETWEEN 1 AND 40),
  assigned_by text NOT NULL REFERENCES "user"(id),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  released_at timestamptz
);
CREATE UNIQUE INDEX service_desk_active_label ON service_desk_assignments (lower(btrim(desk_label))) WHERE released_at IS NULL;
CREATE UNIQUE INDEX service_desk_active_ticket ON service_desk_assignments (ticket_id) WHERE released_at IS NULL;
COMMIT;
