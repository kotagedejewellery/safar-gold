BEGIN;
-- Forward-only, additive. From now on the customer signs on the desk tablet when agreeing to an inspection action
-- (such as cutting an item): strokes of [x, y] points on a 1000 x 400 pad. Earlier agreements keep no signature;
-- the application requires one for every new agreement.
ALTER TABLE inspection_consent_decisions ADD COLUMN signature jsonb
  CHECK (signature IS NULL OR (decision = 'agree' AND jsonb_typeof(signature) = 'array' AND octet_length(signature::text) <= 60000));
COMMIT;
