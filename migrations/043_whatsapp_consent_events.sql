BEGIN;
-- Forward-only, append-only history of WhatsApp consent answers (proof for consent and withdrawal).
-- consent NULL records a reset to "not asked yet". Rows are only ever inserted by the application.
CREATE TABLE whatsapp_consent_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES service_sessions(ticket_id),
  consent boolean,
  recorded_by text NOT NULL REFERENCES "user"(id),
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX whatsapp_consent_events_session ON whatsapp_consent_events (ticket_id, recorded_at DESC);
-- Answers recorded before this history existed become its first entries; service_sessions is not changed.
INSERT INTO whatsapp_consent_events (ticket_id, consent, recorded_by, recorded_at)
SELECT ticket_id, whatsapp_consent, whatsapp_consent_by, whatsapp_consent_at FROM service_sessions WHERE whatsapp_consent IS NOT NULL;
COMMIT;
