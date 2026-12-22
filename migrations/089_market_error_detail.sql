BEGIN;
-- Forward-only, additive. A failed attempt may also keep the provider's HTTP status and its short machine error code
-- (Firecrawl's "SCRAPE_TIMEOUT", "UNSUPPORTED_SITE" and the like), so an administrator can tell a refused key, an empty
-- quota and a page the provider could not load apart. Still never a provider message or a key (decision of 9 December
-- 2026): the code is a bare identifier, checked here.
ALTER TABLE market_price_snapshots
  ADD COLUMN error_http_status smallint CHECK (error_http_status BETWEEN 100 AND 599),
  ADD COLUMN error_code text CHECK (error_code ~ '^[A-Za-z0-9_]{1,60}$'),
  ADD CONSTRAINT market_price_snapshots_error_detail_failed CHECK (status = 'failed' OR (error_http_status IS NULL AND error_code IS NULL));
COMMIT;
