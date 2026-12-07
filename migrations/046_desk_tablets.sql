BEGIN;
-- Forward-only: fixed service desks, the customer tablet installed at each desk and the desk
-- each CS works at today. A session placed at a desk shows on that desk's tablet without a code.
CREATE TABLE service_desks (
  id uuid PRIMARY KEY,
  label text NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 40),
  created_by text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX service_desks_label ON service_desks (lower(btrim(label)));
CREATE TABLE customer_tablets (
  user_id text PRIMARY KEY REFERENCES "user"(id),
  desk_id uuid NOT NULL UNIQUE REFERENCES service_desks(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE cs_desk_selections (
  user_id text PRIMARY KEY REFERENCES "user"(id),
  desk_id uuid NOT NULL UNIQUE REFERENCES service_desks(id),
  selected_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
