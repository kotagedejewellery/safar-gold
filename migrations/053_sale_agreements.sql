BEGIN;
-- Forward-only, additive. Admin-managed texts now come in three kinds, each with its own publication chain:
-- the inspection consent text (all existing rows), the sale agreement (akad) the CS reads to the customer, and
-- the customer's declaration that the gold they sell is lawfully theirs.
ALTER TABLE inspection_consent_drafts ADD COLUMN kind text NOT NULL DEFAULT 'inspection' CHECK (kind IN ('inspection', 'akad', 'declaration'));
ALTER TABLE inspection_consent_publications ADD COLUMN kind text NOT NULL DEFAULT 'inspection' CHECK (kind IN ('inspection', 'akad', 'declaration'));
CREATE INDEX inspection_consent_publications_kind ON inspection_consent_publications (kind, sequence DESC);

-- The CS sends one saved transaction version to the desk tablet with the akad (and, when the customer sells, the
-- declaration) in force at that moment. Only the session's newest request counts.
CREATE TABLE sale_agreement_requests (
  sequence bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES service_sessions(ticket_id),
  version_id uuid NOT NULL REFERENCES transaction_versions(id),
  akad_publication_id uuid NOT NULL REFERENCES inspection_consent_publications(id),
  declaration_publication_id uuid REFERENCES inspection_consent_publications(id),
  assignment_id uuid NOT NULL REFERENCES service_desk_assignments(id),
  device_hash text NOT NULL,
  created_by text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sale_agreement_requests_session ON sale_agreement_requests (ticket_id, sequence DESC);

-- The customer's answer on the tablet. Agreeing needs a drawn signature (strokes of [x, y] points on a 1000 x 400
-- pad) and, when the request carries a declaration, the declaration ticked.
CREATE TABLE sale_agreement_decisions (
  request_id uuid PRIMARY KEY REFERENCES sale_agreement_requests(id),
  decision text NOT NULL CHECK (decision IN ('agree', 'decline')),
  declared boolean NOT NULL DEFAULT false,
  signature jsonb CHECK (signature IS NULL OR (jsonb_typeof(signature) = 'array' AND octet_length(signature::text) <= 60000)),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((decision = 'agree') = (signature IS NOT NULL))
);
COMMIT;
