BEGIN;
-- Forward-only: existing call and recall events keep a NULL desk; desk assignments add an event that names the desk.
ALTER TABLE queue_audio_events ADD COLUMN desk_label text CHECK (desk_label IS NULL OR char_length(btrim(desk_label)) BETWEEN 1 AND 40);
COMMIT;
