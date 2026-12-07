BEGIN;
-- Forward-only: existing sessions keep NULL, meaning the customer has not been asked yet.
-- The latest answer per session is kept with when it was recorded and by which CS.
ALTER TABLE service_sessions
  ADD COLUMN whatsapp_consent boolean,
  ADD COLUMN whatsapp_consent_at timestamptz,
  ADD COLUMN whatsapp_consent_by text REFERENCES "user"(id),
  ADD CONSTRAINT service_sessions_whatsapp_consent_recorded CHECK (
    (whatsapp_consent IS NULL) = (whatsapp_consent_at IS NULL) AND (whatsapp_consent IS NULL) = (whatsapp_consent_by IS NULL)
  );
COMMIT;
