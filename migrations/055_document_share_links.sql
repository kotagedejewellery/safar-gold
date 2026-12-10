BEGIN;
-- Forward-only, additive. A private link to one PDF (signed agreement or customer invoice) that the session's CS
-- puts in a WhatsApp message. Only the SHA-256 of the token is stored; the link stops working at expires_at.
-- A row means the CS opened WhatsApp with the message, not that the message was delivered.
CREATE TABLE document_share_links (
  id uuid PRIMARY KEY,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  kind text NOT NULL CHECK (kind IN ('agreement', 'invoice')),
  document_id uuid NOT NULL,
  ticket_id uuid NOT NULL REFERENCES service_sessions(ticket_id),
  created_by text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL CHECK (expires_at > created_at),
  access_count integer NOT NULL DEFAULT 0 CHECK (access_count >= 0),
  last_accessed_at timestamptz
);
CREATE INDEX document_share_links_session ON document_share_links (ticket_id, created_at DESC);
COMMIT;
