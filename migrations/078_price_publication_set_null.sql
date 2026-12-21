BEGIN;
-- Forward-only. Publications are never deleted by the application, but test and setup scripts remove the ones they
-- add; a session or version that took its prices from such a publication then simply loses the reference instead of
-- blocking the removal. Every existing value stays as it is.
ALTER TABLE service_sessions DROP CONSTRAINT service_sessions_price_publication_id_fkey,
  ADD CONSTRAINT service_sessions_price_publication_id_fkey FOREIGN KEY (price_publication_id) REFERENCES reference_price_publications(id) ON DELETE SET NULL;
ALTER TABLE transaction_versions DROP CONSTRAINT transaction_versions_price_publication_id_fkey,
  ADD CONSTRAINT transaction_versions_price_publication_id_fkey FOREIGN KEY (price_publication_id) REFERENCES reference_price_publications(id) ON DELETE SET NULL;
COMMIT;
