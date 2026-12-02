BEGIN;
ALTER TABLE temporary_signed_notes DROP CONSTRAINT temporary_signed_notes_content_type_check;
ALTER TABLE temporary_signed_notes ADD CONSTRAINT temporary_signed_notes_content_type_check
  CHECK (content_type IN ('image/jpeg', 'image/png', 'application/pdf'));
COMMIT;
