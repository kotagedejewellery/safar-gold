BEGIN;
CREATE TABLE photo_request_cancellations (
  id uuid PRIMARY KEY,
  item_id uuid NOT NULL REFERENCES service_items(id),
  actor_id text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
