BEGIN;
-- Forward-only, additive. Marks the announcements a CS made by recalling a number, so the TV can say
-- "Panggilan ulang". Earlier announcements stay unmarked (false); no data changes.
ALTER TABLE queue_audio_events ADD COLUMN recall boolean NOT NULL DEFAULT false;
COMMIT;
