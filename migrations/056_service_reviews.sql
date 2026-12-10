BEGIN;
-- Forward-only, additive (decisions of 10 December 2026).
-- After the CS completes a service, the customer may rate it once on the desk tablet: a score of 1 to 5 with an
-- optional comment, or skip. A skipped review has no score and no comment. Only admins read the reviews.
CREATE TABLE service_reviews (
  ticket_id uuid PRIMARY KEY REFERENCES service_sessions(ticket_id),
  cs_id text NOT NULL REFERENCES "user"(id),
  rating smallint CHECK (rating BETWEEN 1 AND 5),
  comment text CHECK (comment IS NULL OR (rating IS NOT NULL AND char_length(comment) BETWEEN 1 AND 500)),
  device_hash text NOT NULL CHECK (device_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX service_reviews_recent ON service_reviews (created_at DESC);
CREATE INDEX service_reviews_cs_recent ON service_reviews (cs_id, created_at DESC);
COMMIT;
