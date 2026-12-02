BEGIN;
CREATE TABLE inspection_consent_drafts (
  id uuid PRIMARY KEY,
  body text NOT NULL CHECK (char_length(btrim(body)) > 0 AND char_length(body) <= 6000),
  created_by text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inspection_consent_drafts_recent ON inspection_consent_drafts (created_at DESC, id DESC);
COMMIT;
