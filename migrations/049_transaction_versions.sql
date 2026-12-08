BEGIN;
-- Forward-only, additive. The CS's transaction detail for a session, saved as numbered versions that are never
-- changed afterwards: each keeps the items, the inspection results they showed and a rupiah amount per item.
-- Until Safar's formulas are approved the amounts are typed by the CS (amount_source 'manual').
-- basis fingerprints the session's items and inspection notes when the version was saved, so a later change
-- shows the version no longer matches the recorded items.
CREATE TABLE transaction_versions (
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES service_sessions(ticket_id),
  draft_id uuid NOT NULL REFERENCES order_drafts(id),
  version integer NOT NULL CHECK (version >= 1),
  intent text NOT NULL CHECK (intent IN ('customer_buys', 'customer_sells')),
  amount_source text NOT NULL CHECK (amount_source IN ('manual')),
  total_rupiah bigint NOT NULL CHECK (total_rupiah > 0),
  basis text NOT NULL CHECK (char_length(basis) = 32),
  created_by text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ticket_id, version)
);

CREATE TABLE transaction_version_items (
  version_id uuid NOT NULL REFERENCES transaction_versions(id),
  position integer NOT NULL CHECK (position >= 1),
  item_id uuid NOT NULL REFERENCES service_items(id),
  description text NOT NULL,
  inspections jsonb NOT NULL,
  amount_rupiah bigint NOT NULL CHECK (amount_rupiah BETWEEN 1 AND 999999999999),
  PRIMARY KEY (version_id, position),
  UNIQUE (version_id, item_id)
);
COMMIT;
