BEGIN;
ALTER TABLE portrait_videos ADD COLUMN request_id uuid UNIQUE;
ALTER TABLE portrait_videos ADD COLUMN content_sha256 text;
CREATE TABLE portrait_video_upload_cancellations (
  request_id uuid PRIMARY KEY,
  actor_id text NOT NULL REFERENCES "user"(id),
  cancelled_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
