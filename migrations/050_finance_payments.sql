BEGIN;
-- Forward-only, additive. Finance's manual payment confirmation (decisions of 8 December 2026).
-- The session's CS submits one transaction version to Finance; the request gets an internal invoice number:
-- J-YYYYMMDD-001 when the customer buys (Safar receives money), BB-YYYYMMDD-001 when the customer sells
-- (Safar pays the customer), numbered per prefix and Jakarta date. Requests and events are never changed or deleted.
CREATE TABLE payment_requests (
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES service_sessions(ticket_id),
  version_id uuid NOT NULL UNIQUE REFERENCES transaction_versions(id),
  invoice_number text NOT NULL UNIQUE CHECK (invoice_number ~ '^(J|BB)-[0-9]{8}-[0-9]{3,}$'),
  direction text NOT NULL CHECK (direction IN ('receive', 'pay')),
  total_rupiah bigint NOT NULL CHECK (total_rupiah > 0),
  submitted_by text NOT NULL REFERENCES "user"(id),
  submitted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payment_requests_ticket_idx ON payment_requests (ticket_id, submitted_at DESC, id DESC);
CREATE INDEX payment_requests_submitted_idx ON payment_requests (submitted_at DESC, id DESC);

CREATE TABLE invoice_counters (
  prefix text NOT NULL CHECK (prefix IN ('J', 'BB')),
  invoice_date date NOT NULL,
  last_number integer NOT NULL CHECK (last_number >= 1),
  PRIMARY KEY (prefix, invoice_date)
);

-- Confirmation and cancellation of a confirmation. The latest event decides: confirmed means paid; a cancelled
-- confirmation returns the request to waiting. A transfer needs a reference or a note; cash needs neither.
-- No partial payments: a confirmation always covers the request's total.
CREATE TABLE payment_events (
  id uuid PRIMARY KEY,
  request_id uuid NOT NULL REFERENCES payment_requests(id),
  sequence integer NOT NULL CHECK (sequence >= 1),
  action text NOT NULL CHECK (action IN ('confirmed', 'cancelled')),
  method text CHECK (method IN ('cash', 'transfer')),
  reference text CHECK (reference IS NULL OR char_length(reference) BETWEEN 1 AND 100),
  note text CHECK (note IS NULL OR char_length(note) BETWEEN 1 AND 500),
  reason text CHECK (reason IS NULL OR char_length(reason) BETWEEN 3 AND 500),
  actor_id text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, sequence),
  CHECK (
    (action = 'confirmed' AND method IS NOT NULL AND reason IS NULL AND (method = 'cash' OR reference IS NOT NULL OR note IS NOT NULL))
    OR (action = 'cancelled' AND method IS NULL AND reference IS NULL AND note IS NULL AND reason IS NOT NULL)
  )
);
CREATE INDEX payment_events_created_idx ON payment_events (created_at);
COMMIT;
