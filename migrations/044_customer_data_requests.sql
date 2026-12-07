BEGIN;
-- Forward-only. Existing consent events keep NULL: they were recorded before a fixed wording existed.
ALTER TABLE whatsapp_consent_events ADD COLUMN wording_version text CHECK (wording_version IS NULL OR char_length(wording_version) BETWEEN 1 AND 40);
-- Audit of customer-requested identity erasure: which sessions were cleared, why, by whom and when.
-- It holds no personal data; the cleared identity columns are not copied anywhere.
CREATE TABLE identity_erasure_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_ids uuid[] NOT NULL CHECK (cardinality(ticket_ids) > 0),
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 3 AND 200),
  erased_by text NOT NULL REFERENCES "user"(id),
  erased_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
