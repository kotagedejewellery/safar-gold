BEGIN;
-- Saved TV layouts (at most 10, enforced by the application): a template splits the landscape screen into 1–4 zones,
-- and each zone has its own playlist. Saving changes only the layout; publishing copies it to the screen.
CREATE TABLE tv_layouts (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 60),
  template text NOT NULL CHECK (template IN ('full', 'split', 'main-side', 'main-two', 'grid', 'main-ticker')),
  version integer NOT NULL CHECK (version > 0),
  created_by text NOT NULL REFERENCES "user"(id),
  updated_by text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE tv_layout_items (
  layout_id uuid NOT NULL REFERENCES tv_layouts(id) ON DELETE CASCADE,
  zone integer NOT NULL CHECK (zone BETWEEN 1 AND 4),
  position integer NOT NULL CHECK (position BETWEEN 1 AND 30),
  media_id uuid NOT NULL REFERENCES portrait_videos(id),
  duration_seconds integer CHECK (duration_seconds BETWEEN 5 AND 120),
  enabled boolean NOT NULL DEFAULT true,
  PRIMARY KEY (layout_id, zone, position)
);
CREATE INDEX tv_layout_items_media ON tv_layout_items (media_id);

-- The published screen keeps its own copy: the template, the zone of each item, and which saved layout (and version) it came from.
ALTER TABLE tv_playlist_publication ADD COLUMN template text NOT NULL DEFAULT 'full'
  CHECK (template IN ('full', 'split', 'main-side', 'main-two', 'grid', 'main-ticker'));
ALTER TABLE tv_playlist_publication ADD COLUMN layout_id uuid REFERENCES tv_layouts(id) ON DELETE SET NULL;
ALTER TABLE tv_playlist_publication ADD COLUMN layout_name text CHECK (layout_name IS NULL OR length(btrim(layout_name)) BETWEEN 1 AND 60);
ALTER TABLE tv_playlist_publication ADD COLUMN layout_version integer CHECK (layout_version IS NULL OR layout_version > 0);
ALTER TABLE tv_playlist_items ADD COLUMN zone integer NOT NULL DEFAULT 1 CHECK (zone BETWEEN 1 AND 4);
ALTER TABLE tv_playlist_items DROP CONSTRAINT tv_playlist_items_pkey;
ALTER TABLE tv_playlist_items ADD PRIMARY KEY (zone, position);

-- The list on air today becomes the saved full-screen layout "Daftar tayang utama", marked as the one on air.
DO $$
DECLARE saved uuid := gen_random_uuid();
BEGIN
  IF EXISTS (SELECT 1 FROM tv_playlist_publication WHERE singleton) THEN
    INSERT INTO tv_layouts (id, name, template, version, created_by, updated_by)
      SELECT saved, 'Daftar tayang utama', 'full', 1, published_by, published_by FROM tv_playlist_publication WHERE singleton;
    INSERT INTO tv_layout_items (layout_id, zone, position, media_id, duration_seconds, enabled)
      SELECT saved, 1, position, media_id, duration_seconds, enabled FROM tv_playlist_items;
    UPDATE tv_playlist_publication SET layout_id = saved, layout_name = 'Daftar tayang utama', layout_version = 1 WHERE singleton;
  END IF;
END $$;
COMMIT;
