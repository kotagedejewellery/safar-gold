BEGIN;
CREATE TABLE inspection_consent_decisions (
  request_id uuid PRIMARY KEY REFERENCES inspection_consent_requests(id),
  decision text NOT NULL CHECK (decision IN ('agree', 'decline')),
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
