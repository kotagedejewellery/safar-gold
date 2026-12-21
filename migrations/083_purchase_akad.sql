BEGIN;
-- Forward-only, additive. A separate akad for a customer buying from Safar ('akad_buy'), with its own drafts and
-- publication chain; the existing 'akad' stays the akad for a customer selling to Safar. Only widens the allowed kinds.
ALTER TABLE inspection_consent_drafts DROP CONSTRAINT inspection_consent_drafts_kind_check;
ALTER TABLE inspection_consent_drafts ADD CONSTRAINT inspection_consent_drafts_kind_check CHECK (kind IN ('inspection', 'akad', 'akad_buy', 'declaration'));
ALTER TABLE inspection_consent_publications DROP CONSTRAINT inspection_consent_publications_kind_check;
ALTER TABLE inspection_consent_publications ADD CONSTRAINT inspection_consent_publications_kind_check CHECK (kind IN ('inspection', 'akad', 'akad_buy', 'declaration'));
COMMIT;
