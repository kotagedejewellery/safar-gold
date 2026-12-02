BEGIN;
CREATE TABLE inspection_consent_publications (
  sequence bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  id uuid PRIMARY KEY,
  draft_id uuid NOT NULL REFERENCES inspection_consent_drafts(id),
  body text NOT NULL CHECK (char_length(btrim(body)) > 0 AND char_length(body) <= 6000),
  published_by text NOT NULL REFERENCES "user"(id),
  previous_id uuid REFERENCES inspection_consent_publications(id),
  published_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
