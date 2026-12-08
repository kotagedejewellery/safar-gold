BEGIN;
-- Forward-only, additive (decisions of 8 December 2026).
-- The session's CS completes a paid service. A completed session stays readable but accepts no new service data,
-- like a cancelled one; a session is never both completed and cancelled.
ALTER TABLE service_sessions
  ADD COLUMN completed_at timestamptz,
  ADD COLUMN completed_by text REFERENCES "user"(id),
  ADD CONSTRAINT service_sessions_completion_check CHECK (num_nonnulls(completed_at, completed_by) IN (0, 2)),
  ADD CONSTRAINT service_sessions_single_end_check CHECK (completed_at IS NULL OR cancelled_at IS NULL);

-- Finance closes the cash day once: a fixed record of the confirmations counted on that Jakarta date. A closing is
-- never changed, deleted or reopened; after it, no confirmation is recorded on or cancelled from that date.
CREATE TABLE cash_closings (
  id uuid PRIMARY KEY,
  closing_date date NOT NULL UNIQUE,
  receive_count integer NOT NULL CHECK (receive_count >= 0),
  pay_count integer NOT NULL CHECK (pay_count >= 0),
  receive_cash bigint NOT NULL CHECK (receive_cash >= 0),
  receive_transfer bigint NOT NULL CHECK (receive_transfer >= 0),
  pay_cash bigint NOT NULL CHECK (pay_cash >= 0),
  pay_transfer bigint NOT NULL CHECK (pay_transfer >= 0),
  pending_count integer NOT NULL CHECK (pending_count >= 0),
  lines jsonb NOT NULL CHECK (jsonb_typeof(lines) = 'array'),
  note text CHECK (note IS NULL OR char_length(note) <= 500),
  closed_by text NOT NULL REFERENCES "user"(id),
  closed_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
