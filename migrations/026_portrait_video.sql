BEGIN;
CREATE TABLE portrait_videos (
  id uuid PRIMARY KEY,
  filename text NOT NULL CHECK (length(filename) BETWEEN 1 AND 200),
  size_bytes bigint NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 52428800),
  uploaded_by text NOT NULL REFERENCES "user"(id),
  uploaded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE portrait_video_publication (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  video_id uuid NOT NULL REFERENCES portrait_videos(id),
  published_by text NOT NULL REFERENCES "user"(id),
  published_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL CHECK (version > 0)
);
COMMIT;
