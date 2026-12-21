BEGIN;
-- TV layouts with their own zones: an orientation (landscape or portrait) and up to six zones in percent of the screen,
-- stored as [{x, y, w, h}, ...]. A layout without stored zones keeps its template's zones, so existing layouts and the
-- screen on air are unchanged. "custom" marks a layout whose zones were set by hand; two more presets join the list.
ALTER TABLE tv_layouts ADD COLUMN orientation text NOT NULL DEFAULT 'landscape' CHECK (orientation IN ('landscape', 'portrait'));
ALTER TABLE tv_layouts ADD COLUMN areas jsonb CHECK (areas IS NULL OR (jsonb_typeof(areas) = 'array' AND jsonb_array_length(areas) BETWEEN 1 AND 6));
ALTER TABLE tv_layouts DROP CONSTRAINT tv_layouts_template_check;
ALTER TABLE tv_layouts ADD CONSTRAINT tv_layouts_template_check
  CHECK (template IN ('full', 'split', 'main-side', 'main-two', 'grid', 'main-ticker', 'stack', 'rows-three', 'custom'));
ALTER TABLE tv_layout_items DROP CONSTRAINT tv_layout_items_zone_check;
ALTER TABLE tv_layout_items ADD CONSTRAINT tv_layout_items_zone_check CHECK (zone BETWEEN 1 AND 6);

-- The published screen keeps its own copy of the orientation and zones, as it does of the template.
ALTER TABLE tv_playlist_publication ADD COLUMN orientation text NOT NULL DEFAULT 'landscape' CHECK (orientation IN ('landscape', 'portrait'));
ALTER TABLE tv_playlist_publication ADD COLUMN areas jsonb CHECK (areas IS NULL OR (jsonb_typeof(areas) = 'array' AND jsonb_array_length(areas) BETWEEN 1 AND 6));
ALTER TABLE tv_playlist_publication DROP CONSTRAINT tv_playlist_publication_template_check;
ALTER TABLE tv_playlist_publication ADD CONSTRAINT tv_playlist_publication_template_check
  CHECK (template IN ('full', 'split', 'main-side', 'main-two', 'grid', 'main-ticker', 'stack', 'rows-three', 'custom'));
ALTER TABLE tv_playlist_items DROP CONSTRAINT tv_playlist_items_zone_check;
ALTER TABLE tv_playlist_items ADD CONSTRAINT tv_playlist_items_zone_check CHECK (zone BETWEEN 1 AND 6);
COMMIT;
