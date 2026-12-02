BEGIN;
CREATE TABLE session_transfer_cancellations (
  id uuid PRIMARY KEY,
  actor_id text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
