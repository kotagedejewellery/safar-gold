BEGIN;
-- Forward-only, additive. Before the customer agrees, the CS may take an item out of the session. The row stays, with
-- its checks, photos and consents as evidence, marked with who removed it and when; the session's lists, readiness,
-- versions, prices and stock no longer count it.
ALTER TABLE service_items
  ADD COLUMN removed_at timestamptz,
  ADD COLUMN removed_by text REFERENCES "user"(id),
  ADD CONSTRAINT service_items_removed_pair CHECK ((removed_at IS NULL) = (removed_by IS NULL));
COMMIT;
