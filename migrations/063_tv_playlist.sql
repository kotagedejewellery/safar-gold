BEGIN;
-- The TV library now holds images beside MP4 videos; existing rows stay videos.
ALTER TABLE portrait_videos ADD COLUMN kind text NOT NULL DEFAULT 'video' CHECK (kind IN ('video', 'image'));
ALTER TABLE portrait_videos ADD COLUMN content_type text NOT NULL DEFAULT 'video/mp4'
  CHECK (content_type IN ('video/mp4', 'image/jpeg', 'image/png', 'image/webp'));
ALTER TABLE portrait_videos ADD CONSTRAINT portrait_videos_kind_matches_type CHECK ((kind = 'video') = (content_type = 'video/mp4'));
ALTER TABLE portrait_videos ADD CONSTRAINT portrait_videos_image_size CHECK (kind = 'video' OR size_bytes <= 10485760);

-- One published playlist for /tv/video: its version changes on every publish, pause or resume.
CREATE TABLE tv_playlist_publication (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  paused boolean NOT NULL DEFAULT false,
  published_by text NOT NULL REFERENCES "user"(id),
  published_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL CHECK (version > 0)
);
-- Items in play order. A video plays to its end; an image shows for its duration. Media in the list cannot be deleted.
CREATE TABLE tv_playlist_items (
  position integer PRIMARY KEY CHECK (position BETWEEN 1 AND 30),
  media_id uuid NOT NULL REFERENCES portrait_videos(id),
  duration_seconds integer CHECK (duration_seconds BETWEEN 5 AND 120),
  enabled boolean NOT NULL DEFAULT true
);
CREATE INDEX tv_playlist_items_media ON tv_playlist_items (media_id);

-- The video on air today becomes the first item with the same version, so screens keep playing it unchanged.
INSERT INTO tv_playlist_publication (singleton, paused, published_by, published_at, version)
  SELECT true, false, published_by, published_at, version FROM portrait_video_publication WHERE singleton;
INSERT INTO tv_playlist_items (position, media_id, duration_seconds, enabled)
  SELECT 1, video_id, NULL, true FROM portrait_video_publication WHERE singleton;
COMMIT;
