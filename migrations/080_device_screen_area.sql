BEGIN;
-- Forward-only, additive (specs/modul-cs-pelanggan.md, bagian 5): the part of a device camera's picture that shows the
-- device's display, as x, y, width and height in percent of the picture. The tablet enlarges that part and can show the
-- full picture; with no area the full picture is shown, as before.
ALTER TABLE inspection_devices ADD COLUMN screen_area smallint[];
ALTER TABLE inspection_devices ADD CONSTRAINT inspection_devices_screen_area CHECK (screen_area IS NULL OR (
  camera_stream IS NOT NULL AND array_length(screen_area, 1) = 4 AND array_position(screen_area, NULL) IS NULL
  AND screen_area[1] >= 0 AND screen_area[2] >= 0 AND screen_area[3] >= 5 AND screen_area[4] >= 5
  AND screen_area[1] + screen_area[3] <= 100 AND screen_area[2] + screen_area[4] <= 100));
COMMIT;
