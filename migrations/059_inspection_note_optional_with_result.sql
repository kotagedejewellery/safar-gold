BEGIN;
-- Forward-only. A recorded check needs an internal CS note only when it carries no result of its own (weight,
-- purity or the result shown to the customer). Every existing row met the stricter rule, so it meets this one;
-- no data changes.
ALTER TABLE inspection_notes ADD CONSTRAINT inspection_note_or_result CHECK (
  char_length(note) <= 1000 AND (
    status = 'pending' OR char_length(btrim(note)) > 0
    OR weight_grams IS NOT NULL OR purity_percent IS NOT NULL OR customer_result IS NOT NULL
  )
);
ALTER TABLE inspection_notes DROP CONSTRAINT inspection_notes_check;
COMMIT;
