BEGIN;
-- Forward-only, additive (specs/modul-cs-pelanggan.md, bagian 5): a device camera's evidence photo keeps the full
-- picture and the display area of the device at the moment it was taken (x, y, width, height in percent), copied from
-- the device so a later change of the device's area leaves earlier evidence as it was. Uploaded photos have none.
ALTER TABLE item_photos ADD COLUMN screen_area smallint[];
ALTER TABLE item_photos ADD CONSTRAINT item_photos_screen_area CHECK (screen_area IS NULL OR (
  source = 'camera' AND array_length(screen_area, 1) = 4 AND array_position(screen_area, NULL) IS NULL
  AND screen_area[1] >= 0 AND screen_area[2] >= 0 AND screen_area[3] >= 5 AND screen_area[4] >= 5
  AND screen_area[1] + screen_area[3] <= 100 AND screen_area[2] + screen_area[4] <= 100));
COMMIT;
