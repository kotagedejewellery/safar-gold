BEGIN;
-- Forward-only: the TV library also accepts TikTok videos, shown through TikTok's embed player (muted, looping, without
-- controls) for a set time like YouTube and Vimeo. Existing links are unchanged.
ALTER TABLE tv_links DROP CONSTRAINT tv_links_kind_check;
ALTER TABLE tv_links ADD CONSTRAINT tv_links_kind_check CHECK (kind IN ('youtube', 'vimeo', 'tiktok', 'image', 'video'));
COMMIT;
