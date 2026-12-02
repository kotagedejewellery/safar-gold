BEGIN;
CREATE TABLE item_photos (
  id uuid PRIMARY KEY,
  item_id uuid NOT NULL REFERENCES service_items(id),
  actor_id text NOT NULL REFERENCES "user"(id),
  content_type text NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png')),
  content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 1048576),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX item_photos_item_order ON item_photos (item_id, created_at, id);
COMMIT;
