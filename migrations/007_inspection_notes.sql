BEGIN;
CREATE TABLE inspection_notes (
  id uuid PRIMARY KEY,
  item_id uuid NOT NULL REFERENCES service_items(id),
  actor_id text NOT NULL REFERENCES "user"(id),
  phase text NOT NULL CHECK (phase IN ('initial', 'validation')),
  kind text NOT NULL CHECK (kind IN ('magnet', 'weight', 'water', 'xrf')),
  status text NOT NULL CHECK (status IN ('pending', 'recorded')),
  note text NOT NULL CHECK (char_length(note) <= 1000 AND (status = 'pending' OR char_length(btrim(note)) > 0)),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inspection_notes_item_order ON inspection_notes (item_id, created_at, id);
COMMIT;
