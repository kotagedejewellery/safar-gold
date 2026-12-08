BEGIN;
-- Forward-only, additive. The CS asks the customer to check the identity recorded for this visit and to
-- answer the WhatsApp question on the desk tablet. Requests and answers hold no personal data: a request
-- points at the identity version shown, so any later change to the identity makes it stale.
CREATE TABLE customer_confirmation_requests (
  sequence bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES service_sessions(ticket_id),
  identity_version integer NOT NULL CHECK (identity_version >= 0),
  wording_version text NOT NULL CHECK (char_length(wording_version) BETWEEN 1 AND 40),
  assignment_id uuid NOT NULL REFERENCES service_desk_assignments(id),
  device_hash text NOT NULL,
  created_by text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customer_confirmation_requests_session ON customer_confirmation_requests (ticket_id, sequence DESC);

-- One answer per request. "Perlu diperbaiki" records no WhatsApp answer, because the question names the
-- phone number that is wrong; a confirmed identity always comes with a WhatsApp answer.
CREATE TABLE customer_confirmation_answers (
  request_id uuid PRIMARY KEY REFERENCES customer_confirmation_requests(id),
  identity_correct boolean NOT NULL,
  whatsapp_consent boolean,
  confirmed_identity_version integer CHECK (confirmed_identity_version >= 0),
  answered_by text NOT NULL REFERENCES "user"(id),
  answered_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((identity_correct AND whatsapp_consent IS NOT NULL AND confirmed_identity_version IS NOT NULL)
    OR (NOT identity_correct AND whatsapp_consent IS NULL AND confirmed_identity_version IS NULL))
);

-- WhatsApp answers given on the tablet point at their request; answers recorded by the CS keep NULL.
ALTER TABLE whatsapp_consent_events ADD COLUMN request_id uuid REFERENCES customer_confirmation_requests(id);
COMMIT;
