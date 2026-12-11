BEGIN;
-- Forward-only, additive. The desk a number was called to: the desk the calling CS had selected at that moment,
-- so one announcement tells the customer where to go. Earlier calls keep no desk; no data changes.
ALTER TABLE queue_call_events ADD COLUMN desk_label text
  CHECK (desk_label IS NULL OR char_length(btrim(desk_label)) BETWEEN 1 AND 40);
COMMIT;
