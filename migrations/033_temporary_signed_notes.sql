BEGIN;
CREATE TABLE temporary_signed_notes (
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES service_sessions(ticket_id),
  actor_id text NOT NULL REFERENCES "user"(id),
  content_type text NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png')),
  content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 1048576),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX temporary_signed_notes_session ON temporary_signed_notes (ticket_id, created_at DESC, id DESC);
CREATE TABLE temporary_signed_note_cancellations (
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES service_sessions(ticket_id),
  actor_id text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
