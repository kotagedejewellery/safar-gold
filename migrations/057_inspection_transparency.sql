BEGIN;
-- Forward-only, additive. Transparency of the checks on the customer tablet.
-- 1. An item photo may be the evidence of one recorded weight, water-scale or XRF note (note_id); source tells a
--    photo uploaded by the CS from one taken from a device camera (later). Existing photos stay item photos.
ALTER TABLE item_photos
  ADD COLUMN note_id uuid REFERENCES inspection_notes(id),
  ADD COLUMN source text NOT NULL DEFAULT 'upload' CHECK (source IN ('upload', 'camera'));
CREATE INDEX item_photos_note ON item_photos (note_id) WHERE note_id IS NOT NULL;

-- 2. The payout account the customer saw when asked to sign (customer sells). A request stops counting once the
--    session's account differs. Existing requests take the session's present account, so nothing signed so far
--    becomes invalid by this migration.
ALTER TABLE sale_agreement_requests
  ADD COLUMN payout_bank text,
  ADD COLUMN payout_account_number text,
  ADD COLUMN payout_account_name text;
UPDATE sale_agreement_requests r SET payout_bank = s.payout_bank, payout_account_number = s.payout_account_number, payout_account_name = s.payout_account_name
  FROM service_sessions s WHERE s.ticket_id = r.ticket_id;

-- 3. The check report may be shared by link like the agreement and the invoice (document_id is the session's ticket).
ALTER TABLE document_share_links DROP CONSTRAINT document_share_links_kind_check;
ALTER TABLE document_share_links ADD CONSTRAINT document_share_links_kind_check CHECK (kind IN ('agreement', 'invoice', 'report'));
COMMIT;
