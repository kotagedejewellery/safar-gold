BEGIN;
-- Links in the TV library: YouTube and Vimeo videos (embedded) and direct https links to images (.jpg, .png, .webp) and
-- videos (.mp4). Nothing is downloaded; the screen loads the link itself.
CREATE TABLE tv_links (
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('youtube', 'vimeo', 'image', 'video')),
  url text NOT NULL CHECK (length(url) BETWEEN 12 AND 2000 AND url LIKE 'https://%'),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  created_by text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- A layout or screen item now points at a file or at a link, never both.
ALTER TABLE tv_layout_items ALTER COLUMN media_id DROP NOT NULL;
ALTER TABLE tv_layout_items ADD COLUMN link_id uuid REFERENCES tv_links(id);
ALTER TABLE tv_layout_items ADD CONSTRAINT tv_layout_items_one_source CHECK ((media_id IS NULL) <> (link_id IS NULL));
CREATE INDEX tv_layout_items_link ON tv_layout_items (link_id);
ALTER TABLE tv_playlist_items ALTER COLUMN media_id DROP NOT NULL;
ALTER TABLE tv_playlist_items ADD COLUMN link_id uuid REFERENCES tv_links(id);
ALTER TABLE tv_playlist_items ADD CONSTRAINT tv_playlist_items_one_source CHECK ((media_id IS NULL) <> (link_id IS NULL));
CREATE INDEX tv_playlist_items_link ON tv_playlist_items (link_id);

-- YouTube and Vimeo show for a set time of up to an hour; images keep 5–120 seconds (checked by the application).
ALTER TABLE tv_layout_items DROP CONSTRAINT tv_layout_items_duration_seconds_check;
ALTER TABLE tv_layout_items ADD CONSTRAINT tv_layout_items_duration_range CHECK (duration_seconds BETWEEN 5 AND 3600);
ALTER TABLE tv_playlist_items DROP CONSTRAINT tv_playlist_items_duration_seconds_check;
ALTER TABLE tv_playlist_items ADD CONSTRAINT tv_playlist_items_duration_range CHECK (duration_seconds BETWEEN 5 AND 3600);
COMMIT;
