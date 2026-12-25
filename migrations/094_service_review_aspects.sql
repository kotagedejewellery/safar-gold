BEGIN;
-- Forward-only, additive (owner, 2026-12-24). No existing row changes.

-- The customer now rates three aspects on the desk tablet: Pelayanan (the existing score), Kecepatan and Penampilan.
-- Reviews made before this change keep their single score as Pelayanan and have no Kecepatan or Penampilan score.
-- A skipped review still has no score at all.
ALTER TABLE service_reviews
  ADD COLUMN speed_rating smallint CHECK (speed_rating BETWEEN 1 AND 5),
  ADD COLUMN appearance_rating smallint CHECK (appearance_rating BETWEEN 1 AND 5),
  ADD CONSTRAINT service_reviews_aspects_need_score CHECK ((speed_rating IS NULL AND appearance_rating IS NULL) OR rating IS NOT NULL);
COMMIT;
